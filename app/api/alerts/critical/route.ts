/**
 * Critical Error Alert API
 * 
 * Receives critical error notifications and sends alerts
 * Requirements: 12.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { alertingService } from '@/lib/services/error-alerting';
import { ErrorSeverity } from '@/lib/services/error-categorizer';
import { requireUser } from '@/lib/api/route-guard';

export async function POST(request: NextRequest) {
  try {
    // Requires an authenticated user: an open alert endpoint can be used to spam
    // operators and to burn provider quota.
    const auth = await requireUser();
    if (!auth.ok) return auth.response;

    const body = await request.json();
    
    const {
      severity,
      message,
      errorMessage,
      stackTrace,
      pageUrl,
      timestamp,
      errorHash,
      occurrenceCount,
    } = body;

    // Validate required fields
    if (!severity || !message) {
      return NextResponse.json(
        { error: 'Missing required fields: severity, message' },
        { status: 400 }
      );
    }

    // Send alert. The report distinguishes real delivery from failure, so this
    // route no longer answers {success:true} when every channel failed.
    const report = await alertingService.sendAlert({
      severity: severity as ErrorSeverity,
      message,
      errorMessage,
      stackTrace,
      // Attribution comes from the session, not from caller-supplied input.
      userId: auth.context.userId,
      pageUrl,
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      errorHash,
      occurrenceCount,
    });

    if (report.suppressed) {
      return NextResponse.json({
        success: true,
        delivered: 0,
        suppressed: report.suppressed,
      });
    }

    const success = report.delivered > 0;

    return NextResponse.json(
      {
        success,
        delivered: report.delivered,
        failed: report.failed,
        skipped: report.skipped,
        channels: report.results.map(r => ({ channel: r.channel, status: r.status })),
      },
      { status: success ? 200 : 502 }
    );
  } catch (error) {
    console.error('Failed to send critical alert:', error);
    return NextResponse.json(
      { error: 'Failed to send alert' },
      { status: 500 }
    );
  }
}
