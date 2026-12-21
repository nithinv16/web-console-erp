/**
 * Invoice Payment API
 *
 * POST /api/erp/invoices/[id]/payment - Record a payment via erp_record_payment
 * GET  /api/erp/invoices/[id]/payment - Payment history for the invoice
 *
 * POST requires an `Idempotency-Key` header (one key per user submission, reused for
 * automatic retries) so a retried request cannot record the same payment twice.
 *
 * The previous version numbered payments with a racy count(*), inserted a nonexistent
 * `company_id`, compared against `invoice.company_id` / `balance_due` (no such columns)
 * and then updated the invoice in a second statement. erp_record_payment does all of it
 * atomically, caps the amount at the open balance and is idempotent by p_request_id.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { UUID_PATTERN, readIdempotencyKey, rpcErrorResponse } from '../../_lib/command-errors';

interface RouteParams {
    params: Promise<{ id: string }>;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// payments.payment_method is VARCHAR(50) with no CHECK constraint (e.g. cash, upi, card, bank_transfer).
const PAYMENT_METHOD_PATTERN = /^[A-Za-z0-9 _-]{1,50}$/;

function badRequest(message: string) {
    return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

function optionalText(value: unknown, max: number): string | null | undefined {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || value.length > max) return undefined;
    return value;
}

// POST - Record Payment
export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) {
            return NextResponse.json({ error: 'Invoice not found', code: 'NOT_FOUND' }, { status: 404 });
        }

        const idempotency = readIdempotencyKey(request);
        if (!idempotency.ok) return idempotency.response;
        if (!idempotency.key) {
            return badRequest('Idempotency-Key header is required for recording a payment');
        }

        let body: Record<string, unknown>;
        try {
            const parsed = await request.json();
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                return badRequest('JSON object body required');
            }
            body = parsed as Record<string, unknown>;
        } catch {
            return badRequest('Invalid JSON body');
        }

        const amount = typeof body.amount === 'string' ? Number(body.amount) : body.amount;
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
            return badRequest('Valid payment amount is required');
        }

        const paymentDate = body.payment_date;
        if (paymentDate !== undefined && paymentDate !== null &&
            (typeof paymentDate !== 'string' || !DATE_PATTERN.test(paymentDate))) {
            return badRequest('payment_date must be a date in YYYY-MM-DD format');
        }

        const paymentMethod = body.payment_method;
        if (typeof paymentMethod !== 'string' || !PAYMENT_METHOD_PATTERN.test(paymentMethod)) {
            return badRequest('Payment method is required (up to 50 letters, digits, spaces, "_" or "-")');
        }

        const referenceNumber = optionalText(body.reference_number, 100);
        if (referenceNumber === undefined) return badRequest('reference_number must be text of at most 100 characters');
        const notes = optionalText(body.notes, 1000);
        if (notes === undefined) return badRequest('notes must be text of at most 1000 characters');

        const { data, error } = await supabase.rpc('erp_record_payment', {
            p_seller_id: userId,
            p_invoice_id: id,
            p_amount: amount,
            p_payment_method: paymentMethod,
            p_payment_date: (paymentDate as string | null | undefined) ?? null,
            p_reference_number: referenceNumber,
            p_notes: notes,
            p_created_by: userId,
            p_request_id: idempotency.key,
        });

        if (error) {
            return rpcErrorResponse(error, 'Failed to record payment', 'erp/invoices/[id]/payment POST');
        }

        const result = (data ?? {}) as {
            payment_id?: string;
            payment_number?: string;
            paid_amount?: number;
            balance_amount?: number;
            status?: string;
            idempotent_replay?: boolean;
        };
        const balance = Number(result.balance_amount ?? 0);

        return NextResponse.json({
            success: true,
            payment: { id: result.payment_id, payment_number: result.payment_number },
            invoice_status: result.status,
            paid_amount: result.paid_amount,
            new_balance: balance,
            idempotent_replay: result.idempotent_replay === true,
            message: balance <= 0
                ? 'Payment recorded. Invoice fully paid!'
                : `Payment recorded. Remaining balance: ₹${balance.toLocaleString('en-IN')}`,
        });
    } catch (error) {
        console.error('Error recording payment:', error);
        return NextResponse.json({ error: 'Failed to record payment' }, { status: 500 });
    }
}

// GET - Get payment history for invoice
export async function GET(_request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) {
            return NextResponse.json({ error: 'Invoice not found', code: 'NOT_FOUND' }, { status: 404 });
        }

        const { data: payments, error } = await supabase
            .from('payments')
            .select('*')
            .eq('invoice_id', id)
            .eq('seller_id', userId)
            .order('payment_date', { ascending: false });

        if (error) {
            console.error('[erp/invoices/[id]/payment GET] query failed:', error);
            return NextResponse.json({ error: 'Failed to fetch payments' }, { status: 500 });
        }

        const list: Array<{ amount?: number | null; status?: string | null }> = payments || [];
        return NextResponse.json({
            payments: list,
            total: list
                .filter(p => (p.status ?? 'completed') !== 'cancelled')
                .reduce((sum, p) => sum + Number(p.amount || 0), 0),
        });
    } catch (error) {
        console.error('Error fetching payments:', error);
        return NextResponse.json({ error: 'Failed to fetch payments' }, { status: 500 });
    }
}
