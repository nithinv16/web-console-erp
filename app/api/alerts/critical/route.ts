// @ts-nocheck
/**
 * Critical Error Alert API
 * 
 * Receives critical error notifications and sends alerts
 * Requirements: 12.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { alertingService } from '@/lib/services/error-alerting';
import { ErrorSeverity } from '@/lib/services/error-categorizer';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const {
      severity,
      message,
      errorMessage,
      stackTrace,
      userId,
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

    // Send alert
    await alertingService.sendAlert({
      severity: severity as ErrorSeverity,
      message,
      errorMessage,
      stackTrace,
      userId,
      pageUrl,
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      errorHash,
      occurrenceCount,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to send critical alert:', error);
    return NextResponse.json(
      { error: 'Failed to send alert' },
      { status: 500 }
    );
  }
}
