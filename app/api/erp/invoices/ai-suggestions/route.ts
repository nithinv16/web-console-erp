/**
 * Invoice AI Suggestions API
 * 
 * GET /api/erp/invoices/ai-suggestions - Get AI-powered suggestions for invoices
 * POST /api/erp/invoices/ai-suggestions - Process AI actions
 */

import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

interface AISuggestion {
    id: string;
    type: 'warning' | 'insight' | 'action' | 'info';
    priority: 'high' | 'medium' | 'low';
    title: string;
    description: string;
    action?: string;
    actionLabel?: string;
    data?: Record<string, any>;
}

// GET - Get AI Suggestions
export async function GET(request: NextRequest) {
    try {
        const cookieStore = await cookies();
        const supabase = createRouteHandlerClient<Database>({ cookies: () => cookieStore } as any);

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;
        const today = new Date();
        const suggestions: AISuggestion[] = [];

        // 1. Check for overdue invoices
        const { data: overdueInvoices, count: overdueCount } = await supabase
            .from('invoices')
            .select('id, invoice_number, customer_id, total_amount, balance_due, due_date', { count: 'exact' })
            .eq('company_id', companyId)
            .lt('due_date', today.toISOString())
            .neq('status', 'paid')
            .neq('status', 'cancelled');

        if (overdueCount && overdueCount > 0) {
            const overdueTotal = overdueInvoices?.reduce((sum, inv) => sum + (inv.balance_due || 0), 0) || 0;
            suggestions.push({
                id: 'overdue_invoices',
                type: 'warning',
                priority: 'high',
                title: `${overdueCount} Overdue Invoices`,
                description: `₹${overdueTotal.toLocaleString()} is overdue. Send payment reminders to recover payments faster.`,
                action: 'send_reminders',
                actionLabel: 'Send Reminders',
                data: { count: overdueCount, amount: overdueTotal, invoices: overdueInvoices?.slice(0, 5) },
            });
        }

        // 2. Invoices due in next 3 days
        const threeDaysFromNow = new Date();
        threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);

        const { data: dueSoonInvoices, count: dueSoonCount } = await supabase
            .from('invoices')
            .select('id, invoice_number, total_amount, due_date', { count: 'exact' })
            .eq('company_id', companyId)
            .gte('due_date', today.toISOString())
            .lte('due_date', threeDaysFromNow.toISOString())
            .neq('status', 'paid')
            .neq('status', 'cancelled');

        if (dueSoonCount && dueSoonCount > 0) {
            suggestions.push({
                id: 'due_soon',
                type: 'info',
                priority: 'medium',
                title: `${dueSoonCount} Invoices Due Soon`,
                description: `${dueSoonCount} invoices are due in the next 3 days. Consider sending gentle reminders.`,
                action: 'view_due_soon',
                actionLabel: 'View Invoices',
            });
        }

        // 3. E-Invoice pending
        const { count: pendingEInvoiceCount } = await supabase
            .from('invoices')
            .select('id', { count: 'exact', head: true })
            .eq('company_id', companyId)
            .eq('invoice_type', 'sales')
            .is('e_invoice_irn', null)
            .neq('status', 'draft')
            .neq('status', 'cancelled');

        if (pendingEInvoiceCount && pendingEInvoiceCount > 0) {
            suggestions.push({
                id: 'pending_einvoice',
                type: 'action',
                priority: 'medium',
                title: 'E-Invoice Generation Pending',
                description: `${pendingEInvoiceCount} invoices need E-Invoice generation for GST compliance.`,
                action: 'generate_einvoices',
                actionLabel: 'Generate E-Invoices',
            });
        }

        // 4. Low collection rate
        const { data: allInvoices } = await supabase
            .from('invoices')
            .select('status, total_amount')
            .eq('company_id', companyId)
            .gte('invoice_date', new Date(today.getFullYear(), today.getMonth(), 1).toISOString());

        if (allInvoices && allInvoices.length > 0) {
            const totalAmount = allInvoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
            const paidAmount = allInvoices.filter(inv => inv.status === 'paid')
                .reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
            const collectionRate = totalAmount > 0 ? (paidAmount / totalAmount) * 100 : 100;

            if (collectionRate < 70) {
                suggestions.push({
                    id: 'low_collection',
                    type: 'insight',
                    priority: 'medium',
                    title: 'Low Collection Rate',
                    description: `Your collection rate this month is ${collectionRate.toFixed(1)}%. Consider offering early payment discounts.`,
                    data: { collectionRate, totalAmount, paidAmount },
                });
            }
        }

        // 5. Draft invoices pending
        const { count: draftCount } = await supabase
            .from('invoices')
            .select('id', { count: 'exact', head: true })
            .eq('company_id', companyId)
            .eq('status', 'draft');

        if (draftCount && draftCount > 0) {
            suggestions.push({
                id: 'pending_drafts',
                type: 'action',
                priority: 'low',
                title: `${draftCount} Draft Invoices`,
                description: 'You have draft invoices that haven\'t been sent. Review and send them to start the payment cycle.',
                action: 'view_drafts',
                actionLabel: 'View Drafts',
            });
        }

        // 6. Top customer with highest outstanding
        const { data: topOutstanding } = await supabase
            .from('invoices')
            .select('customer_id, balance_due, customers:customer_id(name)')
            .eq('company_id', companyId)
            .gt('balance_due', 0)
            .neq('status', 'cancelled')
            .order('balance_due', { ascending: false })
            .limit(1);

        if (topOutstanding && topOutstanding.length > 0 && topOutstanding[0].balance_due > 10000) {
            const customerName = (topOutstanding[0] as any).customers?.name || 'Unknown Customer';
            suggestions.push({
                id: 'top_outstanding',
                type: 'insight',
                priority: 'low',
                title: `Follow up with ${customerName}`,
                description: `Highest outstanding of ₹${topOutstanding[0].balance_due.toLocaleString()}. Personal follow-up may help.`,
                action: 'view_customer',
                actionLabel: 'View Details',
                data: { customerId: topOutstanding[0].customer_id },
            });
        }

        // Sort by priority
        const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
        suggestions.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

        return NextResponse.json({
            suggestions,
            generated_at: new Date().toISOString(),
        });

    } catch (error) {
        console.error('Error generating AI suggestions:', error);
        return NextResponse.json(
            { error: 'Failed to generate suggestions' },
            { status: 500 }
        );
    }
}

// POST - Execute AI Action
export async function POST(request: NextRequest) {
    try {
        const cookieStore = await cookies();
        const supabase = createRouteHandlerClient<Database>({ cookies: () => cookieStore } as any);

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { action, params } = await request.json();

        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;

        switch (action) {
            case 'send_reminders': {
                // Get overdue invoices
                const { data: overdueInvoices } = await supabase
                    .from('invoices')
                    .select('id, invoice_number, customer_id, balance_due, due_date')
                    .eq('company_id', companyId)
                    .lt('due_date', new Date().toISOString())
                    .neq('status', 'paid')
                    .neq('status', 'cancelled')
                    .limit(params?.limit || 10);

                // TODO: Actually send reminders via email/SMS/WhatsApp
                // For now, log the action
                for (const invoice of overdueInvoices || []) {
                    await supabase.from('invoice_reminders').insert({
                        invoice_id: invoice.id,
                        company_id: companyId,
                        reminder_type: 'overdue',
                        sent_via: 'email',
                        sent_by: user.id,
                        status: 'pending',
                    });
                }

                return NextResponse.json({
                    success: true,
                    message: `Payment reminders queued for ${overdueInvoices?.length || 0} invoices`,
                    count: overdueInvoices?.length || 0,
                });
            }

            case 'generate_einvoices': {
                // Get invoices pending E-Invoice
                const { data: pendingInvoices } = await supabase
                    .from('invoices')
                    .select('id, invoice_number')
                    .eq('company_id', companyId)
                    .is('e_invoice_irn', null)
                    .neq('status', 'draft')
                    .neq('status', 'cancelled')
                    .limit(params?.limit || 10);

                // TODO: Actually generate E-Invoices via GST portal
                // For now, return the list

                return NextResponse.json({
                    success: true,
                    message: `${pendingInvoices?.length || 0} invoices queued for E-Invoice generation`,
                    invoices: pendingInvoices,
                });
            }

            default:
                return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
        }

    } catch (error) {
        console.error('Error executing AI action:', error);
        return NextResponse.json(
            { error: 'Failed to execute action' },
            { status: 500 }
        );
    }
}
