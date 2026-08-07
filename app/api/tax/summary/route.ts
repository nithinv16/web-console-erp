// @ts-nocheck
/**
 * Tax Management Summary API
 * 
 * GET /api/tax/summary - Get comprehensive tax management summary
 * 
 * Requirements: 3.1-3.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function GET(request: NextRequest) {
  try {
    // Get counts and statistics
    const [
      { count: stateCount },
      { count: hsnCount },
      { count: activeRatesCount },
      { data: recentRateChanges }
    ] = await Promise.all([
      supabase.from('state_tax_rules').select('*', { count: 'exact', head: true }),
      supabase.from('hsn_tax_rates').select('*', { count: 'exact', head: true }),
      supabase.from('hsn_tax_rates').select('*', { count: 'exact', head: true }).eq('is_active', true),
      supabase
        .from('hsn_tax_rates')
        .select('hsn_code, description, cgst_rate, sgst_rate, igst_rate, effective_from')
        .order('effective_from', { ascending: false })
        .limit(10)
    ]);

    // Get state-wise cess information
    const { data: cessStates } = await supabase
      .from('state_tax_rules')
      .select('state_code, state_name, cess_applicable, cess_rate')
      .eq('cess_applicable', true);

    // Get upcoming rate changes
    const today = new Date().toISOString().split('T')[0];
    const { data: upcomingChanges } = await supabase
      .from('hsn_tax_rates')
      .select('hsn_code, description, cgst_rate, sgst_rate, igst_rate, effective_from')
      .gt('effective_from', today)
      .order('effective_from', { ascending: true })
      .limit(10);

    return NextResponse.json({
      success: true,
      data: {
        overview: {
          total_states: stateCount || 0,
          total_hsn_codes: hsnCount || 0,
          active_tax_rates: activeRatesCount || 0,
          states_with_cess: cessStates?.length || 0
        },
        cess_states: cessStates?.map(s => ({
          state_code: s.state_code,
          state_name: s.state_name,
          cess_rate: s.cess_rate
        })) || [],
        recent_rate_changes: recentRateChanges?.map(r => ({
          hsn_code: r.hsn_code,
          description: r.description,
          cgst_rate: r.cgst_rate,
          sgst_rate: r.sgst_rate,
          igst_rate: r.igst_rate,
          effective_from: r.effective_from
        })) || [],
        upcoming_changes: upcomingChanges?.map(r => ({
          hsn_code: r.hsn_code,
          description: r.description,
          cgst_rate: r.cgst_rate,
          sgst_rate: r.sgst_rate,
          igst_rate: r.igst_rate,
          effective_from: r.effective_from
        })) || [],
        features: {
          intrastate_interstate_detection: true,
          reverse_charge_support: true,
          sez_support: true,
          place_of_supply_tracking: true,
          pincode_validation: true,
          bulk_rate_updates: true,
          state_wise_liability_reports: true
        }
      }
    });
  } catch (error) {
    console.error('Tax summary error:', error);
    return NextResponse.json(
      { error: 'Failed to generate tax management summary' },
      { status: 500 }
    );
  }
}
