/**
 * Invoice Send API
 *
 * POST /api/erp/invoices/[id]/send  body: { method: 'whatsapp' | 'email' | 'sms', recipient?: string }
 *
 *  - whatsapp: returns a wa.me share link with the invoice summary (the user sends it from
 *    their own WhatsApp). A draft invoice is marked 'sent'.
 *  - email / sms: no provider is integrated, so these return 501 instead of the previous
 *    fake "queued for delivery" success.
 *
 * Scoped to the caller's own invoices (`seller_id = userId`). The previous version
 * compared `invoice.company_id` (no such column) and wrote to nonexistent
 * `invoice_send_logs` / `audit_logs` tables.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { UUID_PATTERN } from '../../_lib/command-errors';

interface RouteParams {
    params: Promise<{ id: string }>;
}

function badRequest(message: string) {
    return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

/** Digits only, Indian 10-digit numbers get the 91 country code. */
function normalisePhone(raw: string): string | null {
    let digits = raw.replace(/[^0-9]/g, '');
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    if (digits.length === 10) digits = `91${digits}`;
    return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { id } = await params;
        if (!UUID_PATTERN.test(id)) {
            return NextResponse.json({ error: 'Invoice not found', code: 'NOT_FOUND' }, { status: 404 });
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

        const method = body.method;
        const recipient = body.recipient;
        if (method !== 'email' && method !== 'whatsapp' && method !== 'sms') {
            return badRequest('Invalid send method. Use email, whatsapp, or sms');
        }
        if (recipient !== undefined && recipient !== null && (typeof recipient !== 'string' || recipient.length > 100)) {
            return badRequest('recipient must be text of at most 100 characters');
        }

        if (method === 'email' || method === 'sms') {
            return NextResponse.json(
                {
                    error: `Sending invoices by ${method} is not available yet: no ${method} provider is integrated. Use WhatsApp or download the PDF.`,
                    code: 'NOT_IMPLEMENTED',
                },
                { status: 501 }
            );
        }

        const { data: invoice, error } = await supabase
            .from('invoices')
            .select(`
        id, invoice_number, total_amount, due_date, status,
        customers:customer_id(id, business_name, phone_number, email)
      `)
            .eq('id', id)
            .eq('seller_id', userId)
            .maybeSingle();

        if (error) {
            console.error('[erp/invoices/[id]/send] lookup failed:', error);
            return NextResponse.json({ error: 'Failed to send invoice' }, { status: 500 });
        }
        if (!invoice) {
            return NextResponse.json({ error: 'Invoice not found', code: 'NOT_FOUND' }, { status: 404 });
        }

        const customer = (Array.isArray(invoice.customers) ? invoice.customers[0] : invoice.customers) as
            | { business_name?: string | null; phone_number?: string | null }
            | null;

        const rawPhone = (typeof recipient === 'string' && recipient.trim()) || customer?.phone_number || '';
        if (!rawPhone) {
            return badRequest('No phone number found for customer');
        }
        const phone = normalisePhone(rawPhone);
        if (!phone) {
            return badRequest('Recipient phone number is not valid');
        }

        const total = Number(invoice.total_amount ?? 0);
        const text =
            `Hello${customer?.business_name ? ` ${customer.business_name}` : ''}! Here's your invoice ${invoice.invoice_number}\n\n` +
            `Amount: ₹${total.toLocaleString('en-IN')}\n` +
            `Due Date: ${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-IN') : 'N/A'}\n\n` +
            `Thank you for your business!`;

        // Marking a draft 'sent' is allowed for direct writes (notes/status 'sent').
        let status = invoice.status;
        if (invoice.status === 'draft') {
            const { error: updateError } = await supabase
                .from('invoices')
                .update({ status: 'sent', updated_at: new Date().toISOString() })
                .eq('id', id)
                .eq('seller_id', userId)
                .eq('status', 'draft');
            if (updateError) {
                console.error('[erp/invoices/[id]/send] status update failed:', updateError);
            } else {
                status = 'sent';
            }
        }

        return NextResponse.json({
            success: true,
            message: 'WhatsApp share link generated',
            invoice_status: status,
            details: {
                whatsapp_url: `https://wa.me/${phone}?text=${encodeURIComponent(text)}`,
                phone,
            },
        });
    } catch (error) {
        console.error('Error sending invoice:', error);
        return NextResponse.json({ error: 'Failed to send invoice' }, { status: 500 });
    }
}
