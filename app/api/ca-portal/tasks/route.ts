import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase-server';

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

    // Build query
    let query = supabase
      .from('filing_tasks')
      .select(`
        id,
        client_id,
        return_type,
        period,
        financial_year,
        status,
        due_date,
        submitted_to_ca_date,
        ca_review_date,
        approval_date,
        filed_date,
        ca_requested_corrections,
        profiles!client_id (
          full_name
        )
      `)
      .eq('ca_id', caPartner.id);

    // Apply filters from query params
    const status = searchParams.get('status');
    if (status === 'pending') {
      query = query.in('status', ['draft', 'under_review']);
    } else if (status) {
      query = query.eq('status', status);
    }

    const returnType = searchParams.get('return_type');
    if (returnType) {
      query = query.eq('return_type', returnType);
    }

    const upcoming = searchParams.get('upcoming');
    if (upcoming) {
      const days = parseInt(upcoming);
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + days);
      query = query
        .gte('due_date', new Date().toISOString().split('T')[0])
        .lte('due_date', futureDate.toISOString().split('T')[0])
        .neq('status', 'filed');
    }

    const limit = searchParams.get('limit');
    if (limit) {
      query = query.limit(parseInt(limit));
    }

    // Execute query
    query = query.order('due_date', { ascending: true });
    const { data: tasks, error: tasksError } = await query;

    if (tasksError) {
      console.error('Error fetching tasks:', tasksError);
      return NextResponse.json(
        { error: 'Failed to fetch tasks' },
        { status: 500 }
      );
    }

    // Calculate days until due and format response
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const formattedTasks = tasks?.map(task => {
      const dueDate = new Date(task.due_date);
      dueDate.setHours(0, 0, 0, 0);
      const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      const profile = task.profiles as any;

      return {
        id: task.id,
        client_id: task.client_id,
        client_name: profile?.full_name || 'Unknown',
        return_type: task.return_type,
        period: task.period,
        financial_year: task.financial_year,
        status: task.status,
        due_date: task.due_date,
        submitted_to_ca_date: task.submitted_to_ca_date,
        ca_review_date: task.ca_review_date,
        approval_date: task.approval_date,
        filed_date: task.filed_date,
        days_until_due: daysUntilDue,
        has_corrections: task.ca_requested_corrections && 
          Array.isArray(task.ca_requested_corrections) && 
          task.ca_requested_corrections.length > 0
      };
    }) || [];

    return NextResponse.json({ tasks: formattedTasks });
  } catch (error) {
    console.error('Error in tasks API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
