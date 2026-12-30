/**
 * Invoice a sales order
 *
 * POST /api/erp/sales-orders/[id]/invoice
 *   body (optional): { invoice_date?: 'YYYY-MM-DD', due_date?: 'YYYY-MM-DD', warehouse_id?: uuid,
 *                      offers?: { lines: [{ item_id, scheme_id, discount_percentage }], rewards: [{ product_id, quantity, scheme_id, description }] } }
 *   (offers: the customer's trade offers worked out on the dialog; the database checks them)
 *   header: Idempotency-Key (required; one per user intent, reused for automatic retries)
 *
 * Calls erp_convert_sales_order_to_invoice with the authenticated seller id. The command
 * raises the invoice from the order's lines (moving stock) and links the two in one
 * transaction. One order produces at most one invoice: a second attempt with a different
 * key answers 409 naming the existing invoice; the same key replays the original result.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import {
    UUID_PATTERN,
    readIdempotencyKey,
    rpcErrorResponse,
} from '../../../invoices/_lib/command-errors';

interface RouteParams {
    params: Promise<{ id: string }>;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function badRequest(message: string) {
    return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

function isValidDate(value: string): boolean {
    if (!DATE_PATTERN.test(value)) return false;
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function optionalDate(body: Record<string, unknown>, field: string): string | null | undefined {
    const value = body[field];
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || !isValidDate(value)) return undefined;
    return value;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) {
            return NextResponse.json({ error: 'Sales order not found', code: 'NOT_FOUND' }, { status: 404 });
        }

        const idempotency = readIdempotencyKey(request);
        if (!idempotency.ok) return idempotency.response;
        if (!idempotency.key) {
            return badRequest('Idempotency-Key header is required for invoicing a sales order');
        }

        let body: Record<string, unknown> = {};
        const raw = await request.text().catch(() => '');
        if (raw.trim() !== '') {
            try {
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                    return badRequest('JSON object body required');
                }
                body = parsed as Record<string, unknown>;
            } catch {
                return badRequest('Invalid JSON body');
            }
        }

        const invoiceDate = optionalDate(body, 'invoice_date');
        if (invoiceDate === undefined) return badRequest('invoice_date must be a date in YYYY-MM-DD format');
        const dueDate = optionalDate(body, 'due_date');
        if (dueDate === undefined) return badRequest('due_date must be a date in YYYY-MM-DD format');
        if (invoiceDate && dueDate && dueDate < invoiceDate) {
            return badRequest('due_date cannot be before invoice_date');
        }

        const warehouseId = body.warehouse_id;
        if (warehouseId !== undefined && warehouseId !== null &&
            (typeof warehouseId !== 'string' || !UUID_PATTERN.test(warehouseId))) {
            return badRequest('warehouse_id must be a UUID');
        }

        const offers = body.offers;
        if (offers !== undefined && offers !== null) {
            const o = offers as Record<string, unknown>;
            if (typeof offers !== 'object' || Array.isArray(offers) || !Array.isArray(o.lines ?? []) || !Array.isArray(o.rewards ?? [])
                || ((o.lines as unknown[] | undefined)?.length ?? 0) > 500 || ((o.rewards as unknown[] | undefined)?.length ?? 0) > 200) {
                return badRequest('offers must be { lines: [...], rewards: [...] }');
            }
        }
        const { data, error } = await supabase.rpc('erp_convert_sales_order_to_invoice', {
            p_seller_id: userId,
            p_sales_order_id: id,
            p_invoice_date: invoiceDate,
            p_due_date: dueDate,
            p_warehouse_id: (warehouseId as string | null | undefined) ?? null,
            p_created_by: userId,
            p_request_id: idempotency.key,
            p_offers: offers ?? null,
        });

        if (error) {
            if (error.code === '23505') {
                // "Sales order SO/... is already invoiced (INV/2627/000123)": the command's
                // own message names the existing invoice. Look it up so the client can link it.
                const { data: order } = await supabase
                    .from('sales_orders')
                    .select('invoice_id')
                    .eq('id', id)
                    .eq('seller_id', userId)
                    .maybeSingle();
                let invoice: { id?: string; invoice_number?: string } | null = null;
                if (order?.invoice_id) {
                    const { data: linked } = await supabase
                        .from('invoices')
                        .select('id, invoice_number')
                        .eq('id', order.invoice_id)
                        .eq('seller_id', userId)
                        .maybeSingle();
                    invoice = linked ?? null;
                }
                const message = String(error.message || 'Sales order is already invoiced')
                    .split('\nCONTEXT:')[0].trim().slice(0, 300);
                return NextResponse.json(
                    {
                        error: invoice?.invoice_number && !message.includes(invoice.invoice_number)
                            ? `${message} (${invoice.invoice_number})`
                            : message,
                        code: 'ALREADY_INVOICED',
                        invoice_id: invoice?.id ?? order?.invoice_id ?? null,
                        invoice_number: invoice?.invoice_number ?? null,
                    },
                    { status: 409 }
                );
            }
            return rpcErrorResponse(error, 'Failed to invoice sales order', 'erp/sales-orders/[id]/invoice POST');
        }

        const result = (data ?? {}) as Record<string, unknown>;
        const replay = result.idempotent_replay === true;
        return NextResponse.json(
            {
                success: true,
                invoice: {
                    id: result.invoice_id,
                    invoice_number: result.invoice_number,
                    status: result.status,
                    total_amount: result.total_amount,
                    taxable_amount: result.taxable_amount,
                    cgst_amount: result.cgst_amount,
                    sgst_amount: result.sgst_amount,
                    igst_amount: result.igst_amount,
                },
                sales_order: { id: result.sales_order_id ?? id, so_number: result.so_number },
                stock_adjustments: result.stock_adjustments ?? [],
                idempotent_replay: replay,
                message: `Invoice ${String(result.invoice_number ?? '')} created from ${String(result.so_number ?? 'the sales order')}`,
            },
            { status: replay ? 200 : 201 }
        );
    } catch (error) {
        console.error('Error invoicing sales order:', error);
        return NextResponse.json({ error: 'Failed to invoice sales order' }, { status: 500 });
    }
}
