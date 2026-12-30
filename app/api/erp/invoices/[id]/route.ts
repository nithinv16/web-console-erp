/**
 * Individual Invoice API Routes
 *
 * GET    /api/erp/invoices/[id] - Invoice details, lines and payments
 * PUT    /api/erp/invoices/[id] - Update notes / due_date / payment_terms, or mark a draft 'sent'
 * DELETE /api/erp/invoices/[id] - Cancel via erp_cancel_invoice (reverses stock)
 *
 * Tenant = seller = auth user id. Every query is scoped with `.eq('seller_id', userId)`
 * in addition to RLS. The previous version compared `invoice.company_id` (no such
 * column) with `profiles.company_id` (no such column) and so answered 403 for everyone,
 * and wrote to an `audit_logs` table that does not exist.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { UUID_PATTERN, readIdempotencyKey, rpcErrorResponse } from '../_lib/command-errors';

interface RouteParams {
    params: Promise<{ id: string }>;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NOTES = 2000;
const MAX_PAYMENT_TERMS = 200;
const MAX_REASON = 500;

function notFound() {
    return NextResponse.json({ error: 'Invoice not found', code: 'NOT_FOUND' }, { status: 404 });
}

function badRequest(message: string) {
    return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

function isValidDate(value: string): boolean {
    if (!DATE_PATTERN.test(value)) return false;
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// GET - Get Invoice Details
export async function GET(_request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) return notFound();

        const { data: invoice, error } = await supabase
            .from('invoices')
            .select(`
        *,
        customers:customer_id(id, business_name, owner_name, email, phone_number, gst_number, state_code, address),
        suppliers:supplier_id(*),
        invoice_items(*)
      `)
            .eq('id', id)
            .eq('seller_id', userId)
            .maybeSingle();

        if (error) {
            console.error('[erp/invoices/[id] GET] invoice query failed:', error);
            return NextResponse.json({ error: 'Failed to fetch invoice' }, { status: 500 });
        }
        if (!invoice) return notFound();

        const { data: payments, error: paymentsError } = await supabase
            .from('payments')
            .select('*')
            .eq('invoice_id', id)
            .eq('seller_id', userId)
            .order('payment_date', { ascending: false });

        if (paymentsError) {
            console.error('[erp/invoices/[id] GET] payments query failed:', paymentsError);
        }

        return NextResponse.json({
            invoice: {
                ...invoice,
                items: invoice.invoice_items,
                customer: invoice.customers,
                supplier: invoice.suppliers,
            },
            payments: payments || [],
        });
    } catch (error) {
        console.error('Error fetching invoice:', error);
        return NextResponse.json({ error: 'Failed to fetch invoice' }, { status: 500 });
    }
}

// PUT - Update Invoice (non-financial fields only)
//
// Money columns and the paid/partial/cancelled statuses can only change through the erp_*
// commands (enforced by a DB trigger as well). This endpoint accepts exactly:
//   notes, due_date, payment_terms, and status: 'sent' when the invoice is a draft.
export async function PUT(request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) return notFound();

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

        const allowed = new Set(['notes', 'due_date', 'payment_terms', 'status']);
        const unknownFields = Object.keys(body).filter(k => !allowed.has(k));
        if (unknownFields.length > 0) {
            return badRequest(`Fields not updatable here: ${unknownFields.join(', ')}`);
        }

        const updateData: Record<string, unknown> = {};

        if (body.notes !== undefined) {
            if (body.notes !== null && (typeof body.notes !== 'string' || body.notes.length > MAX_NOTES)) {
                return badRequest(`notes must be text of at most ${MAX_NOTES} characters`);
            }
            updateData.notes = body.notes;
        }
        if (body.due_date !== undefined) {
            if (body.due_date !== null && (typeof body.due_date !== 'string' || !isValidDate(body.due_date))) {
                return badRequest('due_date must be a date in YYYY-MM-DD format');
            }
            updateData.due_date = body.due_date;
        }
        if (body.payment_terms !== undefined) {
            if (
                body.payment_terms !== null &&
                (typeof body.payment_terms !== 'string' || body.payment_terms.length > MAX_PAYMENT_TERMS)
            ) {
                return badRequest(`payment_terms must be text of at most ${MAX_PAYMENT_TERMS} characters`);
            }
            updateData.payment_terms = body.payment_terms;
        }
        if (body.status !== undefined && body.status !== 'sent') {
            return badRequest("status can only be set to 'sent' here; payments and cancellation have their own endpoints");
        }

        if (Object.keys(updateData).length === 0 && body.status === undefined) {
            return badRequest('No updatable fields provided');
        }

        const { data: existing, error: fetchError } = await supabase
            .from('invoices')
            .select('id, status')
            .eq('id', id)
            .eq('seller_id', userId)
            .maybeSingle();

        if (fetchError) {
            console.error('[erp/invoices/[id] PUT] lookup failed:', fetchError);
            return NextResponse.json({ error: 'Failed to update invoice' }, { status: 500 });
        }
        if (!existing) return notFound();

        if (['paid', 'cancelled'].includes(existing.status)) {
            return NextResponse.json(
                { error: `Cannot edit ${existing.status} invoices`, code: 'INVALID_STATE' },
                { status: 409 }
            );
        }

        if (body.status === 'sent') {
            if (existing.status !== 'draft') {
                return NextResponse.json(
                    { error: "Only draft invoices can be marked 'sent'", code: 'INVALID_STATE' },
                    { status: 409 }
                );
            }
            updateData.status = 'sent';
        }

        updateData.updated_at = new Date().toISOString();

        let update = supabase
            .from('invoices')
            .update(updateData)
            .eq('id', id)
            .eq('seller_id', userId);
        // Guard the draft -> sent transition against a concurrent change.
        if (updateData.status === 'sent') update = update.eq('status', 'draft');

        const { data: updated, error: updateError } = await update.select().maybeSingle();

        if (updateError) {
            // A business rule (e.g. GL_CLOSED: the bill's month is closed) keeps its message.
            return rpcErrorResponse(updateError, 'Failed to update invoice', 'erp/invoices/[id] PUT');
        }
        if (!updated) {
            return NextResponse.json(
                { error: 'Invoice changed concurrently; please reload and retry', code: 'CONFLICT' },
                { status: 409 }
            );
        }

        return NextResponse.json({ success: true, invoice: updated });
    } catch (error) {
        console.error('Error updating invoice:', error);
        return NextResponse.json({ error: 'Failed to update invoice' }, { status: 500 });
    }
}

// DELETE - Cancel Invoice
//
// erp_cancel_invoice cancels a sales/purchase invoice that has no payments and no credit
// notes, reverses the stock it moved and sets status 'cancelled', in one transaction.
// Body (optional): { reason?: string }. Optional `Idempotency-Key` header.
export async function DELETE(request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) return notFound();

        const idempotency = readIdempotencyKey(request);
        if (!idempotency.ok) return idempotency.response;

        let reason: string | null = null;
        const raw = await request.text().catch(() => '');
        if (raw.trim() !== '') {
            try {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object' && parsed.reason !== undefined && parsed.reason !== null) {
                    if (typeof parsed.reason !== 'string' || parsed.reason.length > MAX_REASON) {
                        return badRequest(`reason must be text of at most ${MAX_REASON} characters`);
                    }
                    reason = parsed.reason;
                }
            } catch {
                return badRequest('Invalid JSON body');
            }
        }

        const { data, error } = await supabase.rpc('erp_cancel_invoice', {
            p_seller_id: userId,
            p_invoice_id: id,
            p_reason: reason ?? 'Cancelled by user',
            p_created_by: userId,
            p_request_id: idempotency.key,
        });

        if (error) {
            return rpcErrorResponse(error, 'Failed to cancel invoice', 'erp/invoices/[id] DELETE');
        }

        return NextResponse.json({ success: true, message: 'Invoice cancelled successfully', command: data });
    } catch (error) {
        console.error('Error cancelling invoice:', error);
        return NextResponse.json({ error: 'Failed to cancel invoice' }, { status: 500 });
    }
}
