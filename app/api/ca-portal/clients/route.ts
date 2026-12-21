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

    // Get all active client assignments for this CA
    const { data: assignments, error: assignmentsError } = await supabase
      .from('client_ca_assignments')
      .select(`
        id,
        client_id,
        service_type,
        assigned_date,
        profiles!client_id (
          id,
          full_name,
          email,
          phone,
          company_name,
          gstin
        )
      `)
      .eq('ca_id', caPartner.id)
      .eq('assignment_status', 'active')
      .order('assigned_date', { ascending: false });

    if (assignmentsError) {
      console.error('Error fetching client assignments:', assignmentsError);
      return NextResponse.json(
        { error: 'Failed to fetch clients' },
        { status: 500 }
      );
    }

    // Get pending tasks count for each client
    const clientIds = assignments?.map(a => a.client_id) || [];
    const { data: taskCounts, error: tasksError } = await supabase
      .from('filing_tasks')
      .select('client_id')
      .eq('ca_id', caPartner.id)
      .in('client_id', clientIds)
      .in('status', ['draft', 'under_review']);

    // Get last filing date for each client
    const { data: lastFilings, error: filingsError } = await supabase
      .from('filing_tasks')
      .select('client_id, filed_date')
      .eq('ca_id', caPartner.id)
      .in('client_id', clientIds)
      .eq('status', 'filed')
      .order('filed_date', { ascending: false });

    // Build client list with aggregated data
    const clients = assignments?.map(assignment => {
      const profile = assignment.profiles as any;
      const pendingTasks = taskCounts?.filter(t => t.client_id === assignment.client_id).length || 0;
      const lastFiling = lastFilings?.find(f => f.client_id === assignment.client_id);

      return {
        id: assignment.client_id,
        name: profile?.full_name || 'Unknown',
        email: profile?.email || '',
        phone: profile?.phone || '',
        company_name: profile?.company_name || '',
        gstin: profile?.gstin || '',
        service_types: assignment.service_type || [],
        assigned_date: assignment.assigned_date,
        pending_tasks: pendingTasks,
        last_filing_date: lastFiling?.filed_date || null
      };
    }) || [];

    return NextResponse.json({ clients });
  } catch (error) {
    console.error('Error in clients API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
