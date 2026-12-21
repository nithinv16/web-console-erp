import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase-server';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerClient();

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get CA partner ID for current user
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

    // Call the database function to get dashboard summary
    const { data: summary, error: summaryError } = await supabase
      .rpc('get_ca_dashboard_summary', { p_ca_id: caPartner.id });

    if (summaryError) {
      console.error('Error fetching dashboard summary:', summaryError);
      return NextResponse.json(
        { error: 'Failed to fetch dashboard summary' },
        { status: 500 }
      );
    }

    return NextResponse.json(summary);
  } catch (error) {
    console.error('Error in dashboard summary API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
