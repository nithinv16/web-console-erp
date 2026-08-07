// @ts-nocheck
/**
 * API Route: Test AWS Connection
 * 
 * This endpoint tests AWS connectivity and returns configuration status.
 * Useful for verifying AWS setup during development.
 */

import { NextRequest, NextResponse } from 'next/server';
import { testAWSConfiguration } from '@/lib/config/test-aws-connection';

export async function GET(request: NextRequest) {
  try {
    // Run AWS configuration tests
    const result = await testAWSConfiguration();

    return NextResponse.json({
      success: result.success,
      results: result.results,
      messages: result.messages,
      timestamp: new Date().toISOString(),
    }, {
      status: result.success ? 200 : 500,
    });
  } catch (error) {
    console.error('AWS connection test failed:', error);
    
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString(),
    }, {
      status: 500,
    });
  }
}
