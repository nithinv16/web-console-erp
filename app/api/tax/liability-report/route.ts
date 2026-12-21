/**
 * State-wise Tax Liability Report API
 * 
 * GET /api/tax/liability-report - Generate state-wise tax liability report
 * 
 * Requirements: 3.9
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSessionClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';

const supabase = createSessionClient();

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');
    const stateCode = searchParams.get('state_code');

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'start_date and end_date are required' },
        { status: 400 }
      );
    }

    // Query invoices for the period
    let query = supabase
      .from('invoices')
      .select(`
        id,
        invoice_date,
        buyer_state_code,
        seller_state_code,
        cgst_amount,
        sgst_amount,
        igst_amount,
        cess_amount,
        total_amount,
        invoice_type
      `)
      .gte('invoice_date', startDate)
      .lte('invoice_date', endDate)
      .eq('status', 'posted');

    if (stateCode) {
      const safeStateCode = sanitizePostgRestFilterValue(stateCode);
      query = query.or(`buyer_state_code.eq.${safeStateCode},seller_state_code.eq.${safeStateCode}`);
    }

    const { data: invoices, error } = await query;

    if (error) {
      console.error('Invoice query error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch invoices for liability report' },
        { status: 500 }
      );
    }

    // Calculate state-wise liabilities
    const liabilityByState: Record<string, {
      state_code: string;
      state_name: string;
      cgst: number;
      sgst: number;
      igst: number;
      cess: number;
      total: number;
      invoice_count: number;
    }> = {};

    // Fetch state names
    const { data: states } = await supabase
      .from('state_tax_rules')
      .select('state_code, state_name');

    const stateMap = new Map(states?.map(s => [s.state_code, s.state_name]) || []);

    for (const invoice of invoices || []) {
      // Determine which state to attribute the tax to
      const isIntrastate = invoice.seller_state_code === invoice.buyer_state_code;
      const taxState = isIntrastate ? invoice.seller_state_code : invoice.buyer_state_code;

      if (!liabilityByState[taxState]) {
        liabilityByState[taxState] = {
          state_code: taxState,
          state_name: stateMap.get(taxState) || taxState,
          cgst: 0,
          sgst: 0,
          igst: 0,
          cess: 0,
          total: 0,
          invoice_count: 0
        };
      }

      const liability = liabilityByState[taxState];
      liability.cgst += parseFloat(invoice.cgst_amount || '0');
      liability.sgst += parseFloat(invoice.sgst_amount || '0');
      liability.igst += parseFloat(invoice.igst_amount || '0');
      liability.cess += parseFloat(invoice.cess_amount || '0');
      liability.total += parseFloat(invoice.cgst_amount || '0') + 
                        parseFloat(invoice.sgst_amount || '0') + 
                        parseFloat(invoice.igst_amount || '0') + 
                        parseFloat(invoice.cess_amount || '0');
      liability.invoice_count++;
    }

    // Convert to array and sort by total liability
    const liabilities = Object.values(liabilityByState)
      .sort((a, b) => b.total - a.total);

    // Calculate totals
    const totals = liabilities.reduce((acc, curr) => ({
      cgst: acc.cgst + curr.cgst,
      sgst: acc.sgst + curr.sgst,
      igst: acc.igst + curr.igst,
      cess: acc.cess + curr.cess,
      total: acc.total + curr.total,
      invoice_count: acc.invoice_count + curr.invoice_count
    }), { cgst: 0, sgst: 0, igst: 0, cess: 0, total: 0, invoice_count: 0 });

    return NextResponse.json({
      success: true,
      data: {
        period: {
          start_date: startDate,
          end_date: endDate
        },
        liabilities,
        totals,
        summary: {
          total_states: liabilities.length,
          total_invoices: totals.invoice_count,
          total_tax_liability: totals.total
        }
      }
    });
  } catch (error) {
    console.error('Tax liability report error:', error);
    return NextResponse.json(
      { error: 'Failed to generate tax liability report' },
      { status: 500 }
    );
  }
}
