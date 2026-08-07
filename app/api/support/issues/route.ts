// @ts-nocheck
/**
 * User Issue Reporting API
 * 
 * Handles user-reported issues with attachments
 * Requirements: 12.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    
    // Get current user
    const { data: { user } } = await supabase.auth.getUser();

    // Parse form data
    const formData = await request.formData();
    const title = formData.get('title') as string;
    const description = formData.get('description') as string;
    const errorContextStr = formData.get('errorContext') as string;
    const screenshot = formData.get('screenshot') as File | null;

    // Validate required fields
    if (!title || !description) {
      return NextResponse.json(
        { error: 'Missing required fields: title, description' },
        { status: 400 }
      );
    }

    // Parse error context
    let errorContext = null;
    if (errorContextStr) {
      try {
        errorContext = JSON.parse(errorContextStr);
      } catch {
        // Ignore parse errors
      }
    }

    // Upload screenshot if provided
    let screenshotUrl = null;
    if (screenshot) {
      const fileName = `issues/${user?.id}/${Date.now()}-${screenshot.name}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('support-attachments')
        .upload(fileName, screenshot);

      if (uploadError) {
        console.error('Failed to upload screenshot:', uploadError);
      } else {
        const { data: { publicUrl } } = supabase.storage
          .from('support-attachments')
          .getPublicUrl(fileName);
        screenshotUrl = publicUrl;
      }
    }

    // Upload other attachments
    const attachmentUrls: string[] = [];
    for (const [key, value] of formData.entries()) {
      if (key.startsWith('attachment_') && value instanceof File) {
        const fileName = `issues/${user?.id}/${Date.now()}-${value.name}`;
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('support-attachments')
          .upload(fileName, value);

        if (!uploadError) {
          const { data: { publicUrl } } = supabase.storage
            .from('support-attachments')
            .getPublicUrl(fileName);
          attachmentUrls.push(publicUrl);
        }
      }
    }

    // Create issue record
    const { data: issue, error: issueError } = await supabase
      .from('user_issues')
      .insert({
        user_id: user?.id,
        title,
        description,
        error_context: errorContext,
        screenshot_url: screenshotUrl,
        attachment_urls: attachmentUrls,
        status: 'OPEN',
        priority: errorContext ? 'HIGH' : 'MEDIUM',
      })
      .select()
      .single();

    if (issueError) {
      console.error('Failed to create issue:', issueError);
      return NextResponse.json(
        { error: 'Failed to create issue' },
        { status: 500 }
      );
    }

    // Send notification to support team
    await fetch('/api/alerts/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: [process.env.SUPPORT_EMAIL || 'support@example.com'],
        subject: `New Issue Reported: ${title}`,
        body: `
          <h2>New Issue Reported</h2>
          <p><strong>Title:</strong> ${title}</p>
          <p><strong>Description:</strong> ${description}</p>
          <p><strong>User:</strong> ${user?.email || 'Unknown'}</p>
          ${errorContext ? `<p><strong>Error Context:</strong> ${JSON.stringify(errorContext, null, 2)}</p>` : ''}
          ${screenshotUrl ? `<p><strong>Screenshot:</strong> <a href="${screenshotUrl}">View</a></p>` : ''}
          <p><a href="${process.env.NEXT_PUBLIC_APP_URL}/admin/support/issues/${issue.id}">View Issue</a></p>
        `,
      }),
    });

    return NextResponse.json({ success: true, issueId: issue.id });
  } catch (error) {
    console.error('Error in issue reporting API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    
    // Get current user
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Fetch user's issues
    const { data: issues, error } = await supabase
      .from('user_issues')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Failed to fetch issues:', error);
      return NextResponse.json(
        { error: 'Failed to fetch issues' },
        { status: 500 }
      );
    }

    return NextResponse.json({ issues: issues || [] });
  } catch (error) {
    console.error('Error in issue listing API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
