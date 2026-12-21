import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase-server';
import { caFeeManagementService } from '@/lib/services/ca-fee-management';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerClient();
    const { searchParams } = new URL(request.url);

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get CA partner ID
    const { data: caPartner, error: caError } = await supabase
      .from('ca_partners')
      .select('id')
      .eq('created_by', user.id)
      .eq('status', 'active')
      .single();

    if (caError || !caPartner) {
      return NextResponse.json(
        { error: 'CA partner not found' },
        { status: 404 }
      );
    }

    // Get filters from query params
    const filters = {
      status: searchParams.get('status') || undefined,
      client_id: searchParams.get('client_id') || undefined,
      from_date: searchParams.get('from_date') || undefined,
      to_date: searchParams.get('to_date') || undefined
    };

    const result = await caFeeManagementService.getInvoices(caPartner.id, filters);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json({ invoices: result.invoices });
  } catch (error) {
    console.error('Error in invoices GET API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerClient();
    const body = await request.json();

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get CA partner ID
    const { data: caPartner, error: caError } = await supabase
      .from('ca_partners')
      .select('id')
      .eq('created_by', user.id)
      .eq('status', 'active')
      .single();

    if (caError || !caPartner) {
      return NextResponse.json(
        { error: 'CA partner not found' },
        { status: 404 }
      );
    }

    const { client_id, filing_task_id, line_items, notes, due_days } = body;

    if (!client_id || !line_items || line_items.length === 0) {
      return NextResponse.json(
        { error: 'Client ID and line items are required' },
        { status: 400 }
      );
    }

    const result = await caFeeManagementService.generateInvoice({
      ca_id: caPartner.id,
      client_id,
      filing_task_id,
      line_items,
      notes,
      due_days
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      invoice: result.invoice
    });
  } catch (error) {
    console.error('Error in invoices POST API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
