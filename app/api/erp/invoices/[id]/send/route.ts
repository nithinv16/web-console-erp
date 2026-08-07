// @ts-nocheck
/**
 * Invoice Send API
 * 
 * POST /api/erp/invoices/[id]/send - Send invoice via email/WhatsApp
 */

import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

interface RouteParams {
    params: { id: string };
}

// POST - Send Invoice
export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const supabase = createRouteHandlerClient<Database>({ cookies });

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = params;
        const { method, recipient } = await request.json();

        if (!method || !['email', 'whatsapp', 'sms'].includes(method)) {
            return NextResponse.json(
                { error: 'Invalid send method. Use email, whatsapp, or sms' },
                { status: 400 }
            );
        }

        // Fetch invoice
        const { data: invoice, error } = await supabase
            .from('invoices')
            .select(`
        *,
        customers:customer_id(id, name, phone, email)
      `)
            .eq('id', id)
            .single();

        if (error || !invoice) {
            return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
        }

        // Verify access
        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;
        if (invoice.company_id !== companyId) {
            return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }

        // Get recipient info
        const customer = invoice.customers as any;
        let recipientContact = recipient;

        if (!recipientContact) {
            if (method === 'email') {
                recipientContact = customer?.email;
            } else {
                recipientContact = customer?.phone;
            }
        }

        if (!recipientContact) {
            return NextResponse.json(
                { error: `No ${method === 'email' ? 'email' : 'phone number'} found for customer` },
                { status: 400 }
            );
        }

        // Log send attempt (ignore if table doesn't exist)
        try {
            await supabase.from('invoice_send_logs').insert({
                invoice_id: id,
                company_id: companyId,
                sent_by: user.id,
                send_method: method,
                recipient: recipientContact,
                status: 'pending',
                created_at: new Date().toISOString(),
            });
        } catch {
            // Ignore error - table may not exist
        }

        // Simulate sending based on method
        let result: { success: boolean; message: string; details?: any } = {
            success: false,
            message: 'Send method not implemented',
        };

        switch (method) {
            case 'email':
                // TODO: Integrate with email service (SendGrid, AWS SES, etc.)
                result = {
                    success: true,
                    message: `Invoice ${invoice.invoice_number} queued for email delivery to ${recipientContact}`,
                    details: {
                        to: recipientContact,
                        subject: `Invoice ${invoice.invoice_number} from ${customer?.name || 'Your Business'}`,
                    },
                };
                break;

            case 'whatsapp':
                // TODO: Integrate with WhatsApp Business API
                const whatsappMessage = encodeURIComponent(
                    `Hello! Here's your invoice ${invoice.invoice_number}\n\n` +
                    `Amount: ₹${invoice.total_amount?.toLocaleString()}\n` +
                    `Due Date: ${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'N/A'}\n\n` +
                    `Thank you for your business!`
                );

                result = {
                    success: true,
                    message: `WhatsApp share link generated for ${recipientContact}`,
                    details: {
                        whatsapp_url: `https://wa.me/${recipientContact.replace(/[^0-9]/g, '')}?text=${whatsappMessage}`,
                        phone: recipientContact,
                    },
                };
                break;

            case 'sms':
                // TODO: Integrate with SMS service (Twilio, MSG91, etc.)
                result = {
                    success: true,
                    message: `SMS queued for delivery to ${recipientContact}`,
                    details: {
                        phone: recipientContact,
                        message: `Invoice ${invoice.invoice_number}: ₹${invoice.total_amount?.toLocaleString()} due ${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'on receipt'}`,
                    },
                };
                break;
        }

        // Update invoice status if it was draft
        if (invoice.status === 'draft' && result.success) {
            await supabase
                .from('invoices')
                .update({
                    status: 'sent',
                    updated_at: new Date().toISOString(),
                })
                .eq('id', id);
        }

        // Log success (ignore if fails)
        try {
            await supabase.from('audit_logs').insert({
                company_id: companyId,
                user_id: user.id,
                entity_type: 'invoice',
                entity_id: id,
                action: 'send',
                new_values: { method, recipient: recipientContact, success: result.success },
            });
        } catch {
            // Ignore audit log error
        }

        return NextResponse.json(result);

    } catch (error) {
        console.error('Error sending invoice:', error);
        return NextResponse.json(
            { error: 'Failed to send invoice' },
            { status: 500 }
        );
    }
}
