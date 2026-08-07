// @ts-nocheck
/**
 * Individual Invoice API Routes
 * 
 * GET /api/erp/invoices/[id] - Get invoice details
 * PUT /api/erp/invoices/[id] - Update invoice
 * DELETE /api/erp/invoices/[id] - Delete/Cancel invoice
 */

import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

interface RouteParams {
    params: { id: string };
}

// GET - Get Invoice Details
export async function GET(request: NextRequest, { params }: RouteParams) {
    try {
        const supabase = createRouteHandlerClient<Database>({ cookies });

        // Get authenticated user
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = params;

        // Fetch invoice with items and related data
        const { data: invoice, error } = await supabase
            .from('invoices')
            .select(`
        *,
        customers:customer_id(*),
        suppliers:supplier_id(*),
        invoice_items(*)
      `)
            .eq('id', id)
            .single();

        if (error) {
            return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
        }

        // Verify access - must belong to user's company
        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;
        if (invoice.company_id !== companyId) {
            return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }

        // Get payment history
        const { data: payments } = await supabase
            .from('payments')
            .select('*')
            .eq('invoice_id', id)
            .order('payment_date', { ascending: false });

        // Get audit trail
        const { data: auditLog } = await supabase
            .from('audit_logs')
            .select('*')
            .eq('entity_type', 'invoice')
            .eq('entity_id', id)
            .order('created_at', { ascending: false })
            .limit(10);

        return NextResponse.json({
            invoice: {
                ...invoice,
                items: invoice.invoice_items,
                customer: invoice.customers,
                supplier: invoice.suppliers,
            },
            payments: payments || [],
            audit_log: auditLog || [],
        });

    } catch (error) {
        console.error('Error fetching invoice:', error);
        return NextResponse.json(
            { error: 'Failed to fetch invoice' },
            { status: 500 }
        );
    }
}

// PUT - Update Invoice
export async function PUT(request: NextRequest, { params }: RouteParams) {
    try {
        const supabase = createRouteHandlerClient<Database>({ cookies });

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = params;
        const body = await request.json();

        // Verify invoice exists and belongs to user's company
        const { data: existing, error: fetchError } = await supabase
            .from('invoices')
            .select('*, company_id')
            .eq('id', id)
            .single();

        if (fetchError || !existing) {
            return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
        }

        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;
        if (existing.company_id !== companyId) {
            return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }

        // Cannot edit paid or cancelled invoices
        if (['paid', 'cancelled'].includes(existing.status)) {
            return NextResponse.json(
                { error: `Cannot edit ${existing.status} invoices` },
                { status: 400 }
            );
        }

        // Update invoice
        const updateData: any = {};

        if (body.status) updateData.status = body.status;
        if (body.due_date) updateData.due_date = body.due_date;
        if (body.notes !== undefined) updateData.notes = body.notes;
        if (body.terms_conditions !== undefined) updateData.terms_conditions = body.terms_conditions;
        if (body.payment_terms) updateData.payment_terms = body.payment_terms;

        updateData.updated_at = new Date().toISOString();

        const { data: updated, error: updateError } = await supabase
            .from('invoices')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (updateError) throw updateError;

        // Log audit trail
        await supabase.from('audit_logs').insert({
            company_id: companyId,
            user_id: user.id,
            entity_type: 'invoice',
            entity_id: id,
            action: 'update',
            old_values: existing,
            new_values: updateData,
        });

        return NextResponse.json({ success: true, invoice: updated });

    } catch (error) {
        console.error('Error updating invoice:', error);
        return NextResponse.json(
            { error: 'Failed to update invoice' },
            { status: 500 }
        );
    }
}

// DELETE - Cancel Invoice
export async function DELETE(request: NextRequest, { params }: RouteParams) {
    try {
        const supabase = createRouteHandlerClient<Database>({ cookies });

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = params;
        const { reason } = await request.json().catch(() => ({ reason: 'Cancelled by user' }));

        // Verify invoice exists
        const { data: existing, error: fetchError } = await supabase
            .from('invoices')
            .select('*, company_id')
            .eq('id', id)
            .single();

        if (fetchError || !existing) {
            return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
        }

        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;
        if (existing.company_id !== companyId) {
            return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }

        // Check if already cancelled
        if (existing.status === 'cancelled') {
            return NextResponse.json({ error: 'Invoice already cancelled' }, { status: 400 });
        }

        // Cancel invoice (soft delete)
        const { error: updateError } = await supabase
            .from('invoices')
            .update({
                status: 'cancelled',
                notes: existing.notes ? `${existing.notes}\n\nCancellation reason: ${reason}` : `Cancellation reason: ${reason}`,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id);

        if (updateError) throw updateError;

        // Log audit trail
        await supabase.from('audit_logs').insert({
            company_id: companyId,
            user_id: user.id,
            entity_type: 'invoice',
            entity_id: id,
            action: 'cancel',
            old_values: { status: existing.status },
            new_values: { status: 'cancelled', reason },
        });

        return NextResponse.json({ success: true, message: 'Invoice cancelled successfully' });

    } catch (error) {
        console.error('Error cancelling invoice:', error);
        return NextResponse.json(
            { error: 'Failed to cancel invoice' },
            { status: 500 }
        );
    }
}
