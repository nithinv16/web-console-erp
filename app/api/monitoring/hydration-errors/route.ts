// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';

/**
 * API endpoint for logging hydration errors from the client
 * This is used in production to collect hydration error data
 */
export async function POST(request: NextRequest) {
  try {
    const error = await request.json();

    // In production, you would log this to your monitoring service
    // Examples: Sentry, DataDog, CloudWatch, etc.
    
    if (process.env.NODE_ENV === 'production') {
      // Log to console in production (will be captured by logging service)
      console.error('[Hydration Error]', {
        message: error.message,
        url: error.url,
        timestamp: new Date(error.timestamp).toISOString(),
        userAgent: error.userAgent,
        componentStack: error.componentStack,
      });

      // TODO: Integrate with your monitoring service
      // Example with Sentry:
      // Sentry.captureException(new Error(error.message), {
      //   tags: { type: 'hydration-error' },
      //   extra: error,
      // });
    } else {
      // In development, just acknowledge receipt
      console.log('[Dev] Hydration error logged:', error.message);
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    console.error('Failed to log hydration error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to log error' },
      { status: 500 }
    );
  }
}
