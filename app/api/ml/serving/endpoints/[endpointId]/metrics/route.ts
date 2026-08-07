// @ts-nocheck
/**
 * Model Serving Metrics API Route
 * Proxies metrics requests to the Python ML service
 */

import { NextRequest, NextResponse } from 'next/server';

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

export async function GET(
  request: NextRequest,
  { params }: { params: { endpointId: string } }
) {
  try {
    const { endpointId } = params;
    const response = await fetch(
      `${ML_SERVICE_URL}/api/v1/serving/endpoints/${endpointId}/metrics`,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
      return NextResponse.json(
        { error: error.detail || 'Failed to fetch metrics' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Failed to fetch metrics:', error);
    return NextResponse.json(
      { error: 'Failed to connect to ML service' },
      { status: 503 }
    );
  }
}
