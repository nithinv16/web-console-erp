// @ts-nocheck
/**
 * Invoice Payment API
 * 
 * POST /api/erp/invoices/[id]/payment - Record a payment against invoice
 */

import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

interface RouteParams {
    params: { id: string };
}

// POST - Record Payment
export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const supabase = createRouteHandlerClient<Database>({ cookies });

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = params;
        const body = await request.json();

        const {
            amount,
            payment_date,
            payment_method,
            reference_number,
            notes,
        } = body;

        // Validate required fields
        if (!amount || amount <= 0) {
            return NextResponse.json(
                { error: 'Valid payment amount is required' },
                { status: 400 }
            );
        }

        if (!payment_date) {
            return NextResponse.json(
                { error: 'Payment date is required' },
                { status: 400 }
            );
        }

        if (!payment_method) {
            return NextResponse.json(
                { error: 'Payment method is required' },
                { status: 400 }
            );
        }

        // Fetch invoice
        const { data: invoice, error } = await supabase
            .from('invoices')
            .select('*')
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

        // Validate amount doesn't exceed balance
        if (amount > invoice.balance_due) {
            return NextResponse.json(
                { error: `Payment amount exceeds balance due (₹${invoice.balance_due})` },
                { status: 400 }
            );
        }

        // Generate payment number
        const now = new Date();
        const year = now.getFullYear().toString().slice(-2);
        const month = (now.getMonth() + 1).toString().padStart(2, '0');

        const { count } = await supabase
            .from('payments')
            .select('*', { count: 'exact', head: true })
            .eq('company_id', companyId)
            .gte('created_at', new Date(now.getFullYear(), now.getMonth(), 1).toISOString());

        const sequence = ((count || 0) + 1).toString().padStart(4, '0');
        const paymentNumber = `PMT${year}${month}${sequence}`;

        // Create payment record
        const { data: payment, error: paymentError } = await supabase
            .from('payments')
            .insert({
                company_id: companyId,
                payment_number: paymentNumber,
                payment_type: invoice.invoice_type === 'sales' ? 'received' : 'made',
                invoice_id: id,
                customer_id: invoice.customer_id,
                supplier_id: invoice.supplier_id,
                amount: amount,
                payment_method: payment_method,
                payment_date: payment_date,
                reference_number: reference_number,
                notes: notes,
                status: 'completed',
                created_by: user.id,
            })
            .select()
            .single();

        if (paymentError) throw paymentError;

        // Update invoice
        const newPaidAmount = (invoice.paid_amount || 0) + amount;
        const newBalanceDue = (invoice.total_amount || 0) - newPaidAmount;
        const newStatus = newBalanceDue <= 0 ? 'paid' : newPaidAmount > 0 ? 'partial' : invoice.status;

        const { error: updateError } = await supabase
            .from('invoices')
            .update({
                paid_amount: newPaidAmount,
                balance_due: newBalanceDue,
                status: newStatus,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id);

        if (updateError) throw updateError;

        // Log audit trail
        try {
            await supabase.from('audit_logs').insert({
                company_id: companyId,
                user_id: user.id,
                entity_type: 'payment',
                entity_id: payment.id,
                action: 'create',
                new_values: {
                    payment_number: paymentNumber,
                    invoice_number: invoice.invoice_number,
                    amount: amount,
                },
            });
        } catch {
            // Ignore audit log error
        }

        return NextResponse.json({
            success: true,
            payment: payment,
            invoice_status: newStatus,
            new_balance: newBalanceDue,
            message: newBalanceDue <= 0
                ? 'Payment recorded. Invoice fully paid!'
                : `Payment recorded. Remaining balance: ₹${newBalanceDue.toLocaleString()}`,
        });

    } catch (error) {
        console.error('Error recording payment:', error);
        return NextResponse.json(
            { error: 'Failed to record payment' },
            { status: 500 }
        );
    }
}

// GET - Get payment history for invoice
export async function GET(request: NextRequest, { params }: RouteParams) {
    try {
        const supabase = createRouteHandlerClient<Database>({ cookies });

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = params;

        // Fetch payments for invoice
        const { data: payments, error } = await supabase
            .from('payments')
            .select('*')
            .eq('invoice_id', id)
            .order('payment_date', { ascending: false });

        if (error) throw error;

        return NextResponse.json({
            payments: payments || [],
            total: payments?.reduce((sum, p) => sum + (p.amount || 0), 0) || 0,
        });

    } catch (error) {
        console.error('Error fetching payments:', error);
        return NextResponse.json(
            { error: 'Failed to fetch payments' },
            { status: 500 }
        );
    }
}
