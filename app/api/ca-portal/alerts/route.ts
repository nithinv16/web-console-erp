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

    const limit = parseInt(searchParams.get('limit') || '10');
    const alerts: any[] = [];

    // Get upcoming deadlines (within 3 days)
    const threeDaysFromNow = new Date();
    threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);

    const { data: urgentTasks, error: urgentError } = await supabase
      .from('filing_tasks')
      .select(`
        id,
        return_type,
        period,
        due_date,
        status,
        profiles!client_id (full_name)
      `)
      .eq('ca_id', caPartner.id)
      .gte('due_date', new Date().toISOString().split('T')[0])
      .lte('due_date', threeDaysFromNow.toISOString().split('T')[0])
      .neq('status', 'filed')
      .order('due_date', { ascending: true })
      .limit(5);

    if (urgentTasks) {
      urgentTasks.forEach(task => {
        const profile = task.profiles as any;
        const dueDate = new Date(task.due_date);
        const daysUntil = Math.ceil((dueDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        
        alerts.push({
          id: `deadline-${task.id}`,
          type: 'deadline',
          message: `${task.return_type} for ${profile?.full_name} due in ${daysUntil} day${daysUntil !== 1 ? 's' : ''}`,
          priority: daysUntil <= 1 ? 'urgent' : 'high',
          created_at: new Date().toISOString(),
          task_id: task.id
        });
      });
    }

    // Get tasks with correction requests
    const { data: correctionTasks, error: correctionError } = await supabase
      .from('filing_tasks')
      .select(`
        id,
        return_type,
        period,
        ca_requested_corrections,
        profiles!client_id (full_name)
      `)
      .eq('ca_id', caPartner.id)
      .eq('status', 'draft')
      .not('ca_requested_corrections', 'is', null)
      .limit(5);

    if (correctionTasks) {
      correctionTasks.forEach(task => {
        const profile = task.profiles as any;
        const corrections = task.ca_requested_corrections as any[];
        if (corrections && corrections.length > 0) {
          alerts.push({
            id: `correction-${task.id}`,
            type: 'correction',
            message: `${profile?.full_name} has not addressed corrections for ${task.return_type} - ${task.period}`,
            priority: 'normal',
            created_at: new Date().toISOString(),
            task_id: task.id
          });
        }
      });
    }

    // Get unread messages
    const { data: unreadMessages, error: messagesError } = await supabase
      .from('ca_communications')
      .select(`
        id,
        subject,
        message,
        created_at,
        profiles!client_id (full_name)
      `)
      .eq('ca_id', caPartner.id)
      .eq('is_read', false)
      .eq('sender_type', 'client')
      .order('created_at', { ascending: false })
      .limit(3);

    if (unreadMessages) {
      unreadMessages.forEach(msg => {
        const profile = msg.profiles as any;
        alerts.push({
          id: `message-${msg.id}`,
          type: 'message',
          message: `New message from ${profile?.full_name}: ${msg.subject || msg.message.substring(0, 50)}...`,
          priority: 'normal',
          created_at: msg.created_at,
          message_id: msg.id
        });
      });
    }

    // Sort by priority and date, then limit
    const priorityOrder = { urgent: 0, high: 1, normal: 2, low: 3 };
    alerts.sort((a, b) => {
      const priorityDiff = priorityOrder[a.priority as keyof typeof priorityOrder] - 
                          priorityOrder[b.priority as keyof typeof priorityOrder];
      if (priorityDiff !== 0) return priorityDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return NextResponse.json({ alerts: alerts.slice(0, limit) });
  } catch (error) {
    console.error('Error in alerts API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
