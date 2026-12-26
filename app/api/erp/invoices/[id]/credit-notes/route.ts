/**
 * Credit notes against an invoice
 *
 * POST /api/erp/invoices/[id]/credit-notes - Issue a credit note via erp_create_credit_note
 * GET  /api/erp/invoices/[id]/credit-notes - Credit notes already issued against the invoice,
 *                                            plus what is still creditable per line
 *
 * POST body:
 *   { lines: [{ invoice_item_id, quantity }], reason, restock?: boolean (default true),
 *     credit_date?: 'YYYY-MM-DD', warehouse_id?: uuid }
 * and a REQUIRED `Idempotency-Key` header (one key per user submission, reused for automatic
 * retries) passed to the command as p_request_id, so a retried request cannot issue a second
 * note for the same return.
 *
 * Prices, tax and discount come from the ORIGINAL invoice line; the command prorates them
 * and caps quantity at invoiced minus already credited.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { UUID_PATTERN, readIdempotencyKey, rpcErrorResponse } from '../../_lib/command-errors';

interface RouteParams {
    params: Promise<{ id: string }>;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LINES = 500;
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

/** invoice_items.quantity is NUMERIC(14,3): positive, at most three decimals. */
function parseQuantity(value: unknown): number | null {
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n >= 1e11) return null;
    if (Math.abs(Math.round(n * 1000) - n * 1000) > 1e-6) return null;
    return n;
}

// POST - Issue a credit note
export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) return notFound();

        const idempotency = readIdempotencyKey(request);
        if (!idempotency.ok) return idempotency.response;
        if (!idempotency.key) {
            return badRequest('Idempotency-Key header is required for issuing a credit note');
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

        if (!Array.isArray(body.lines) || body.lines.length === 0) {
            return badRequest('lines must be a non-empty array of { invoice_item_id, quantity }');
        }
        if (body.lines.length > MAX_LINES) {
            return badRequest(`A credit note can have at most ${MAX_LINES} lines`);
        }

        const lines: Array<{ invoice_item_id: string; quantity: number; batch_number?: string }> = [];
        const seen = new Set<string>();
        for (let i = 0; i < body.lines.length; i += 1) {
            const raw = body.lines[i] as Record<string, unknown> | null;
            if (!raw || typeof raw !== 'object') return badRequest(`Line ${i + 1}: object expected`);
            const itemId = raw.invoice_item_id;
            if (typeof itemId !== 'string' || !UUID_PATTERN.test(itemId)) {
                return badRequest(`Line ${i + 1}: invoice_item_id must be a UUID`);
            }
            if (seen.has(itemId)) {
                return badRequest(`Line ${i + 1}: invoice line ${itemId} is listed twice`);
            }
            seen.add(itemId);
            const quantity = parseQuantity(raw.quantity);
            if (quantity === null) {
                return badRequest(`Line ${i + 1}: quantity must be a number greater than 0 with at most 3 decimals`);
            }
            // Optional: the batch the units go back to (products that track batches). The
            // database refuses a batch this bill did not sell.
            const batch = raw.batch_number;
            if (batch !== undefined && batch !== null && (typeof batch !== 'string' || batch.trim().length > 60)) {
                return badRequest(`Line ${i + 1}: batch_number must be text of at most 60 characters`);
            }
            lines.push(typeof batch === 'string' && batch.trim()
                ? { invoice_item_id: itemId, quantity, batch_number: batch.trim() }
                : { invoice_item_id: itemId, quantity });
        }

        const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
        if (!reason) return badRequest('reason is required');
        if (reason.length > MAX_REASON) return badRequest(`reason must be at most ${MAX_REASON} characters`);

        if (body.restock !== undefined && body.restock !== null && typeof body.restock !== 'boolean') {
            return badRequest('restock must be true or false');
        }
        const restock = body.restock === undefined || body.restock === null ? true : body.restock;

        const creditDate = body.credit_date;
        if (creditDate !== undefined && creditDate !== null &&
            (typeof creditDate !== 'string' || !isValidDate(creditDate))) {
            return badRequest('credit_date must be a date in YYYY-MM-DD format');
        }

        const warehouseId = body.warehouse_id;
        if (warehouseId !== undefined && warehouseId !== null &&
            (typeof warehouseId !== 'string' || !UUID_PATTERN.test(warehouseId))) {
            return badRequest('warehouse_id must be a UUID');
        }

        const { data, error } = await supabase.rpc('erp_create_credit_note', {
            p_seller_id: userId,
            p_invoice_id: id,
            p_lines: lines,
            p_reason: reason,
            p_credit_date: (creditDate as string | null | undefined) ?? null,
            p_restock: restock,
            p_warehouse_id: (warehouseId as string | null | undefined) ?? null,
            p_created_by: userId,
            p_request_id: idempotency.key,
        });

        if (error) {
            return rpcErrorResponse(error, 'Failed to create credit note', 'erp/invoices/[id]/credit-notes POST');
        }

        const result = (data ?? {}) as Record<string, unknown>;
        return NextResponse.json(
            {
                success: true,
                credit_note: {
                    id: result.credit_note_id,
                    credit_note_number: result.credit_note_number,
                    reverses_invoice_id: result.reverses_invoice ?? id,
                    taxable_amount: result.taxable_amount,
                    tax_amount: result.tax_amount,
                    total_amount: result.total_amount,
                    applied_to_invoice: result.applied_to_invoice,
                    refund_due: result.refund_due,
                    restocked: result.restocked,
                },
                idempotent_replay: result.idempotent_replay === true,
                message: `Credit note ${String(result.credit_note_number ?? '')} issued`.trim(),
            },
            { status: result.idempotent_replay === true ? 200 : 201 }
        );
    } catch (error) {
        console.error('Error creating credit note:', error);
        return NextResponse.json({ error: 'Failed to create credit note' }, { status: 500 });
    }
}

interface ItemRow {
    id: string;
    product_id?: string | null;
    description?: string | null;
    unit?: string | null;
    quantity?: number | string | null;
    unit_price?: number | string | null;
    tax_rate?: number | string | null;
    total_amount?: number | string | null;
    reverses_item_id?: string | null;
    sort_order?: number | null;
    scheme_id?: string | null;
    scheme_role?: 'qualifying' | 'reward' | null;
}

interface CreditNoteRow {
    id: string;
    invoice_number: string;
    status: string;
    invoice_items?: ItemRow[] | null;
    [key: string]: unknown;
}

// GET - Credit notes issued against the invoice, and what remains creditable per line
export async function GET(_request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) return notFound();

        const { data: invoice, error: invoiceError } = await supabase
            .from('invoices')
            .select('id, invoice_number, status, reverses_invoice_id, total_amount, credited_amount, invoice_items(*)')
            .eq('id', id)
            .eq('seller_id', userId)
            .maybeSingle();

        if (invoiceError) {
            console.error('[erp/invoices/[id]/credit-notes GET] invoice query failed:', invoiceError);
            return NextResponse.json({ error: 'Failed to fetch credit notes' }, { status: 500 });
        }
        if (!invoice) return notFound();

        const { data: notes, error } = await supabase
            .from('invoices')
            .select('*, invoice_items(*)')
            .eq('reverses_invoice_id', id)
            .eq('seller_id', userId)
            .order('created_at', { ascending: false });

        if (error) {
            console.error('[erp/invoices/[id]/credit-notes GET] query failed:', error);
            return NextResponse.json({ error: 'Failed to fetch credit notes' }, { status: 500 });
        }

        const creditNotes: CreditNoteRow[] = notes || [];

        // Mirrors erp_create_credit_note: credited = -SUM(cn item quantity / total) over
        // non-cancelled notes, keyed by the original line (reverses_item_id).
        const credited = new Map<string, { quantity: number; total: number }>();
        for (const note of creditNotes) {
            if (note.status === 'cancelled') continue;
            for (const item of note.invoice_items || []) {
                if (!item.reverses_item_id) continue;
                const entry = credited.get(item.reverses_item_id) ?? { quantity: 0, total: 0 };
                entry.quantity += -Number(item.quantity || 0);
                entry.total += -Number(item.total_amount || 0);
                credited.set(item.reverses_item_id, entry);
            }
        }

        const items: ItemRow[] = [...(invoice.invoice_items || [])].sort(
            (a: ItemRow, b: ItemRow) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0)
        );
        const round3 = (n: number) => Math.round(n * 1000) / 1000;
        const round2 = (n: number) => Math.round(n * 100) / 100;

        return NextResponse.json({
            invoice: {
                id: invoice.id,
                invoice_number: invoice.invoice_number,
                status: invoice.status,
                is_credit_note: invoice.reverses_invoice_id !== null && invoice.reverses_invoice_id !== undefined,
                total_amount: Number(invoice.total_amount ?? 0),
                credited_amount: Number(invoice.credited_amount ?? 0),
            },
            lines: items.map((item) => {
                const done = credited.get(item.id) ?? { quantity: 0, total: 0 };
                const quantity = Number(item.quantity || 0);
                return {
                    invoice_item_id: item.id,
                    product_id: item.product_id ?? null,
                    description: item.description ?? null,
                    unit: item.unit ?? null,
                    quantity,
                    unit_price: Number(item.unit_price ?? 0),
                    tax_rate: Number(item.tax_rate ?? 0),
                    total_amount: Number(item.total_amount ?? 0),
                    credited_quantity: round3(done.quantity),
                    credited_amount: round2(done.total),
                    remaining_quantity: Math.max(0, round3(quantity - done.quantity)),
                    scheme_id: item.scheme_id ?? null,
                    scheme_role: item.scheme_role ?? null,
                };
            }),
            credit_notes: creditNotes.map((note) => ({
                ...note,
                items: note.invoice_items || [],
            })),
        });
    } catch (error) {
        console.error('Error fetching credit notes:', error);
        return NextResponse.json({ error: 'Failed to fetch credit notes' }, { status: 500 });
    }
}
