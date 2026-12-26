/**
 * ERP Invoices API Routes
 * 
 * Unified API for invoice management integrating:
 * - B2B and B2C invoice workflows
 * - AI-powered suggestions
 * - E-Invoice generation
 * - Payment reminders
 * 
 * POST /api/erp/invoices - Create invoice
 * GET /api/erp/invoices - List invoices with filters
 */

import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
// invoiceService and the b2b/b2c workflow services were imported but never called here.
// Creation now goes straight to erp_create_invoice, so this route no longer needs a
// service layer at all — one fewer place for invoice logic to diverge.
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import type { Database } from '@/types/database';
import { readIdempotencyKey, rpcErrorResponse } from './_lib/command-errors';

// Types
interface CreateInvoiceRequest {
    invoice_type: 'sales' | 'purchase';
    customer_id?: string;
    supplier_id?: string;
    customer_name?: string;
    customer_gst?: string;
    customer_address?: string;
    customer_phone?: string;
    customer_email?: string;
    billing_address?: string;
    shipping_address?: string;
    place_of_supply?: string;
    invoice_date: string;
    due_date?: string;
    payment_terms?: string;
    items: Array<{
        product_id?: string;
        description: string;
        hsn_code?: string;
        quantity: number;
        unit?: string;
        unit_price: number;
        discount_percent?: number;
        tax_rate: number;
        /** TRUE when unit_price already contains GST. Omit to inherit products.tax_inclusive. */
        tax_inclusive?: boolean | null;
    }>;
    notes?: string;
    terms_conditions?: string;
    generate_einvoice?: boolean;
    generate_ewaybill?: boolean;
}

// POST - Create Invoice
//
// Delegates to `erp_create_invoice`, which writes the header, the lines, the stock
// movement and any payment in a single transaction.
//
// WHAT THIS REPLACED
//
// The previous handler could not succeed against the deployed schema and, where it could,
// stored data in the wrong place:
//
//   * it inserted `company_id`, a column `invoices` does not have — the table is keyed on
//     `seller_id`. Every request failed with 42703.
//   * it numbered invoices from `SELECT count(*) ... WHERE company_id = ...` and then
//     wrote `INV{YY}{MM}{seq}`. A read-then-write with no lock, so two concurrent bills
//     collide on invoices_seller_number_unique; and because the count filtered on a
//     non-existent column it was always 0, so every invoice tried to be number 1.
//   * it hardcoded `cgst = tax/2, sgst = tax/2, igst = 0` with a `TODO` about place of
//     supply, so IGST was never produced for an interstate supply.
//   * it JSON.stringify'd cgst/sgst/igst/round_off/place_of_supply and both addresses into
//     `invoices.notes`, and appended HSN into the line description as `[HSN: ...]`, because
//     no real columns existed. Migration 20260916000000 added them.
//   * the per-line CGST/SGST it computed were assembled into `additionalItemData` and then
//     never inserted.
//   * it wrote header then lines as two statements, with a manual compensating DELETE of
//     the invoice if the lines failed — the closest thing to a transaction anywhere.
//
// All of that now lives in one plpgsql command: atomic numbering via
// erp_next_document_number, a real CGST/SGST vs IGST split derived from the seller's GSTIN
// state versus place of supply, and per-line HSN and tax columns.
export async function POST(request: NextRequest) {
    try {
        const cookieStore = await cookies();
        const supabase = createRouteHandlerClient<Database>({ cookies: () => cookieStore } as any);

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const idempotency = readIdempotencyKey(request);
        if (!idempotency.ok) return idempotency.response;

        const body: CreateInvoiceRequest = await request.json();

        if (!body.items || body.items.length === 0) {
            return NextResponse.json(
                { error: 'At least one item is required' },
                { status: 400 }
            );
        }

        // The tenant is the seller, which IS the auth user id: `seller_id = auth.uid()` per
        // migration 20260831000000. Taken from the verified session rather than the request
        // body so a caller cannot bill under another seller. erp_assert_seller_owner
        // enforces the same thing server-side.
        const sellerId = user.id;

        const lines = body.items.map((item) => ({
            // Null for a service or ad-hoc charge line: it carries its own description and
            // tax_rate and moves no stock.
            product_id: item.product_id ?? null,
            description: item.description ?? null,
            hsn_code: item.hsn_code ?? null,
            unit: item.unit ?? null,
            quantity: item.quantity,
            unit_price: item.unit_price,
            discount_percentage: item.discount_percent ?? 0,
            tax_rate: item.tax_rate ?? null,
            tax_inclusive: typeof item.tax_inclusive === 'boolean' ? item.tax_inclusive : null,
            // Trade offer tag (20261225000001); erp_create_invoice and its guard check it.
            ...(typeof (item as any).scheme_id === 'string'
                && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test((item as any).scheme_id)
                ? { scheme_id: (item as any).scheme_id, scheme_role: (item as any).scheme_role === 'reward' ? 'reward' : 'qualifying' }
                : {}),
            // Batch to sell from (20261227000001); the database checks it can be sold.
            ...(typeof (item as any).batch_number === 'string' && (item as any).batch_number.trim()
                && (item as any).batch_number.trim().length <= 60
                ? { batch_number: (item as any).batch_number.trim() }
                : {}),
        }));

        const { data, error } = await supabase.rpc('erp_create_invoice', {
            p_seller_id: sellerId,
            p_lines: lines,
            p_customer_id: body.customer_id ?? null,
            p_supplier_id: body.supplier_id ?? null,
            p_invoice_type: body.invoice_type,
            p_place_of_supply: body.place_of_supply ?? null,
            p_invoice_date: body.invoice_date,
            p_due_date: body.due_date ?? null,
            p_payment_terms: body.payment_terms ?? null,
            p_notes: body.notes ?? null,
            p_created_by: user.id,
            // Idempotency key: a retried request with the same `Idempotency-Key` returns the
            // original invoice instead of creating a second one. Without a client key we fall
            // back to a fresh UUID, which makes THIS request unique but gives no protection
            // against the client re-submitting after a lost response. Clients should send one
            // key per user submission and reuse it for automatic retries.
            p_request_id: idempotency.key ?? crypto.randomUUID(),
        });

        if (error) {
            // SQLSTATEs raised by the command carry meaning, so they map to real statuses
            // instead of a blanket 500. 5xx details stay in the server log.
            return rpcErrorResponse(error, 'Failed to create invoice', 'erp/invoices POST');
        }

        // Read the stored row back so the response carries the persisted values, including
        // the generated balance_amount, rather than an echo of the request.
        const { data: invoice } = await supabase
            .from('invoices')
            .select('*, invoice_items(*)')
            .eq('id', (data as any).invoice_id)
            .single();

        return NextResponse.json({ success: true, invoice, command: data }, { status: 201 });
    } catch (error) {
        console.error('Error creating invoice:', error);

        if (error instanceof ApiError && error.code === ErrorCode.VALIDATION_ERROR) {
            return NextResponse.json({ error: error.message, code: 'VALIDATION_ERROR' }, { status: 400 });
        }

        return NextResponse.json({ error: 'Failed to create invoice' }, { status: 500 });
    }
}


// GET - List Invoices
export async function GET(request: NextRequest) {
    try {
        const cookieStore = await cookies();
        const supabase = createRouteHandlerClient<Database>({ cookies: () => cookieStore } as any);

        // Get authenticated user
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        // The tenant is the seller, and seller_id = auth.uid() (migration 20260831000000).
        //
        // The previous `profiles.company_id || user.id` lookup was pointless: `profiles`
        // has no company_id column, so the query always returned undefined and the
        // fallback to user.id always won. It cost a round trip to reach the same value.
        const sellerId = user.id;

        // Parse query params
        const searchParams = request.nextUrl.searchParams;
        const status = searchParams.get('status');
        const type = searchParams.get('type');
        const fromDate = searchParams.get('from_date');
        const toDate = searchParams.get('to_date');
        const customerId = searchParams.get('customer_id');
        const search = searchParams.get('search');
        const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1);
        const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '50') || 50));
        const offset = (page - 1) * limit;

        // Build query
        let query = supabase
            .from('invoices')
            // Column list corrected against the deployed schema. Previously this asked for
            // `balance_due` (the real column is `balance_amount`, and it is GENERATED) plus
            // e_invoice_status, e_invoice_irn and e_waybill_number, none of which exist on
            // `invoices` — so the whole SELECT failed with 42703 and this endpoint returned
            // 500 for every caller. The GST columns below were added by 20260916000000.
            //
            // The customers join asked for `name` and `phone`; the deployed columns are
            // `business_name` and `phone_number`.
            .select(`
        id,
        invoice_number,
        invoice_type,
        customer_id,
        supplier_id,
        source_order_id,
        invoice_date,
        due_date,
        subtotal,
        taxable_amount,
        discount_amount,
        cgst_amount,
        sgst_amount,
        igst_amount,
        tax_amount,
        round_off,
        total_amount,
        paid_amount,
        balance_amount,
        status,
        payment_terms,
        payment_method,
        payment_status,
        supply_segment,
        place_of_supply,
        device_id,
        created_offline_at,
        created_at,
        updated_at,
        customers:customer_id(id, business_name, phone_number, email, gst_number, state_code),
        suppliers:supplier_id(id, name)
      `, { count: 'exact' })
            .eq('seller_id', sellerId)
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1);

        // Apply filters
        if (status && status !== 'all') {
            query = query.eq('status', status);
        }

        if (type && type !== 'all') {
            query = query.eq('invoice_type', type);
        }

        if (fromDate) {
            query = query.gte('invoice_date', fromDate);
        }

        if (toDate) {
            query = query.lte('invoice_date', toDate);
        }

        if (customerId) {
            query = query.eq('customer_id', customerId);
        }

        if (search) {
            query = query.ilike('invoice_number', `%${search}%`);
        }

        const { data: invoices, error, count } = await query;

        if (error) throw error;

        // Calculate summary stats
        // balance_amount, not balance_due: the deployed column is
        // `balance_amount NUMERIC GENERATED ALWAYS AS (total_amount - paid_amount) STORED`.
        const { data: statsData } = await supabase
            .from('invoices')
            .select('status, total_amount, balance_amount, due_date')
            .eq('seller_id', sellerId);

        const today = new Date();
        const stats = {
            total_invoices: statsData?.length || 0,
            total_amount: statsData?.reduce((sum, inv) => sum + (inv.total_amount || 0), 0) || 0,
            paid_amount: statsData?.filter(inv => inv.status === 'paid')
                .reduce((sum, inv) => sum + (inv.total_amount || 0), 0) || 0,
            pending_amount: statsData?.filter(inv => ['draft', 'sent', 'partial'].includes(inv.status))
                .reduce((sum, inv) => sum + (inv.balance_amount || 0), 0) || 0,
            overdue_amount: statsData?.filter(inv =>
                inv.due_date && new Date(inv.due_date) < today && inv.status !== 'paid' && inv.status !== 'cancelled'
            ).reduce((sum, inv) => sum + (inv.balance_amount || 0), 0) || 0,
            overdue_count: statsData?.filter(inv =>
                inv.due_date && new Date(inv.due_date) < today && inv.status !== 'paid' && inv.status !== 'cancelled'
            ).length || 0,
        };

        return NextResponse.json({
            invoices: invoices || [],
            pagination: {
                page,
                limit,
                total: count || 0,
                total_pages: Math.ceil((count || 0) / limit),
            },
            stats,
        });

    } catch (error) {
        console.error('Error fetching invoices:', error);

        return NextResponse.json(
            { error: 'Failed to fetch invoices', details: undefined },
            { status: 500 }
        );
    }
}

// calculateDueDate() was removed: its only caller was the old POST handler, and
// erp_create_invoice now applies the default due date itself.
