// @ts-nocheck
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
import { invoiceService } from '@/lib/services/invoice';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import type { Database } from '@/types/database';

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
    }>;
    notes?: string;
    terms_conditions?: string;
    generate_einvoice?: boolean;
    generate_ewaybill?: boolean;
}

// POST - Create Invoice
export async function POST(request: NextRequest) {
    try {
        const cookieStore = await cookies();
        const supabase = createRouteHandlerClient<Database>({ cookies: () => cookieStore });

        // Get authenticated user
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        // Get user's company
        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;

        const body: CreateInvoiceRequest = await request.json();

        // Validate required fields
        if (!body.items || body.items.length === 0) {
            return NextResponse.json(
                { error: 'At least one item is required' },
                { status: 400 }
            );
        }

        // Calculate totals
        let subtotal = 0;
        let totalDiscount = 0;
        let cgstTotal = 0;
        let sgstTotal = 0;
        let igstTotal = 0;

        const processedItems = body.items.map((item, index) => {
            const grossAmount = item.quantity * item.unit_price;
            const discountAmount = (grossAmount * (item.discount_percent || 0)) / 100;
            const taxableAmount = grossAmount - discountAmount;
            const taxAmount = (taxableAmount * item.tax_rate) / 100;

            // For now, assume intra-state (CGST+SGST)
            // TODO: Check place of supply vs company state for IGST
            const cgst = taxAmount / 2;
            const sgst = taxAmount / 2;
            const igst = 0;

            subtotal += taxableAmount;
            totalDiscount += discountAmount;
            cgstTotal += cgst;
            sgstTotal += sgst;
            igstTotal += igst;

            // Store additional data that's not in the schema
            const additionalItemData = {
                hsn_code: item.hsn_code || '',
                unit: item.unit || 'Nos',
                discount_percent: item.discount_percent || 0,
                discount_amount: discountAmount,
                taxable_amount: taxableAmount,
                cgst_amount: cgst,
                sgst_amount: sgst,
                igst_amount: igst,
                sort_order: index,
            };

            return {
                product_id: item.product_id,
                description: item.description + (item.hsn_code ? ` [HSN: ${item.hsn_code}]` : ''),
                quantity: item.quantity,
                unit_price: item.unit_price,
                tax_rate: item.tax_rate,
                tax_amount: taxAmount,
                total_amount: taxableAmount + taxAmount,
            };
        });

        const totalTax = cgstTotal + sgstTotal + igstTotal;
        const grandTotal = subtotal + totalTax;
        const roundOff = Math.round(grandTotal) - grandTotal;

        // Generate invoice number
        const now = new Date();
        const year = now.getFullYear().toString().slice(-2);
        const month = (now.getMonth() + 1).toString().padStart(2, '0');

        const { count } = await supabase
            .from('invoices')
            .select('*', { count: 'exact', head: true })
            .eq('company_id', companyId)
            .gte('created_at', new Date(now.getFullYear(), now.getMonth(), 1).toISOString());

        const sequence = ((count || 0) + 1).toString().padStart(4, '0');
        const invoiceNumber = `INV${year}${month}${sequence}`;

        // Create invoice
        // Note: The database schema has limited columns - some fields are stored in notes as JSON
        const additionalData = {
            billing_address: body.billing_address,
            shipping_address: body.shipping_address,
            place_of_supply: body.place_of_supply,
            terms_conditions: body.terms_conditions,
            discount_amount: totalDiscount,
            cgst_amount: cgstTotal,
            sgst_amount: sgstTotal,
            igst_amount: igstTotal,
            round_off: roundOff,
        };

        const { data: invoice, error: invoiceError } = await supabase
            .from('invoices')
            .insert({
                company_id: companyId,
                invoice_number: invoiceNumber,
                invoice_type: body.invoice_type,
                customer_id: body.customer_id,
                supplier_id: body.supplier_id,
                invoice_date: body.invoice_date,
                due_date: body.due_date || calculateDueDate(body.invoice_date, 30),
                subtotal: subtotal,
                tax_amount: totalTax,
                total_amount: Math.round(grandTotal),
                paid_amount: 0,
                status: 'draft',
                payment_terms: body.payment_terms || 'Net 30',
                notes: body.notes ? `${body.notes}\n\n---\nAdditional Data: ${JSON.stringify(additionalData)}` : JSON.stringify(additionalData),
            })
            .select()
            .single();

        if (invoiceError) throw invoiceError;

        // Insert invoice items
        const itemsToInsert = processedItems.map(item => ({
            invoice_id: invoice.id,
            ...item,
        }));

        const { error: itemsError } = await supabase
            .from('invoice_items')
            .insert(itemsToInsert);

        if (itemsError) {
            // Rollback invoice if items failed
            await supabase.from('invoices').delete().eq('id', invoice.id);
            throw itemsError;
        }

        // Update customer details if provided
        if (body.customer_id && (body.customer_address || body.customer_phone)) {
            await supabase
                .from('customers')
                .update({
                    address: body.customer_address,
                    phone: body.customer_phone,
                    email: body.customer_email,
                    gst_number: body.customer_gst,
                })
                .eq('id', body.customer_id);
        }

        // Log audit trail (non-blocking - don't fail if audit_logs table doesn't exist)
        try {
            await supabase.from('audit_logs').insert({
                company_id: companyId,
                user_id: user.id,
                entity_type: 'invoice',
                entity_id: invoice.id,
                action: 'create',
                new_values: { invoice_number: invoiceNumber, total_amount: Math.round(grandTotal) },
            });
        } catch (auditError) {
            console.warn('Audit log insert failed (table may not exist):', auditError);
        }

        return NextResponse.json({
            success: true,
            invoice: {
                ...invoice,
                items: processedItems,
            },
        }, { status: 201 });

    } catch (error) {
        console.error('Error creating invoice:', error);

        if (error instanceof ApiError) {
            return NextResponse.json(
                { error: error.message, details: error.details },
                { status: error.code === ErrorCode.VALIDATION_ERROR ? 400 : 500 }
            );
        }

        return NextResponse.json(
            { error: 'Failed to create invoice', details: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}

// GET - List Invoices
export async function GET(request: NextRequest) {
    try {
        const supabase = createRouteHandlerClient<Database>({ cookies });

        // Get authenticated user
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        // Get user's company
        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;

        // Parse query params
        const searchParams = request.nextUrl.searchParams;
        const status = searchParams.get('status');
        const type = searchParams.get('type');
        const fromDate = searchParams.get('from_date');
        const toDate = searchParams.get('to_date');
        const customerId = searchParams.get('customer_id');
        const search = searchParams.get('search');
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '50');
        const offset = (page - 1) * limit;

        // Build query
        let query = supabase
            .from('invoices')
            .select(`
        id,
        invoice_number,
        invoice_type,
        customer_id,
        supplier_id,
        invoice_date,
        due_date,
        subtotal,
        tax_amount,
        total_amount,
        paid_amount,
        balance_due,
        status,
        payment_terms,
        e_invoice_status,
        e_invoice_irn,
        e_waybill_number,
        created_at,
        updated_at,
        customers:customer_id(id, name, phone, email, gst_number),
        suppliers:supplier_id(id, name)
      `, { count: 'exact' })
            .eq('company_id', companyId)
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
        const { data: statsData } = await supabase
            .from('invoices')
            .select('status, total_amount, balance_due, due_date')
            .eq('company_id', companyId);

        const today = new Date();
        const stats = {
            total_invoices: statsData?.length || 0,
            total_amount: statsData?.reduce((sum, inv) => sum + (inv.total_amount || 0), 0) || 0,
            paid_amount: statsData?.filter(inv => inv.status === 'paid')
                .reduce((sum, inv) => sum + (inv.total_amount || 0), 0) || 0,
            pending_amount: statsData?.filter(inv => ['draft', 'sent', 'partial'].includes(inv.status))
                .reduce((sum, inv) => sum + (inv.balance_due || 0), 0) || 0,
            overdue_amount: statsData?.filter(inv =>
                inv.due_date && new Date(inv.due_date) < today && inv.status !== 'paid' && inv.status !== 'cancelled'
            ).reduce((sum, inv) => sum + (inv.balance_due || 0), 0) || 0,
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
            { error: 'Failed to fetch invoices', details: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}

// Helper function
function calculateDueDate(invoiceDate: string, days: number): string {
    const date = new Date(invoiceDate);
    date.setDate(date.getDate() + days);
    return date.toISOString().split('T')[0];
}
