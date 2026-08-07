// @ts-nocheck
/**
 * Model Serving Prediction API Route
 * Proxies prediction requests to the Python ML service
 */

import { NextRequest, NextResponse } from 'next/server';

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

export async function POST(
  request: NextRequest,
  { params }: { params: { endpointId: string } }
) {
  try {
    const { endpointId } = params;
    const body = await request.json();

    const response = await fetch(
      `${ML_SERVICE_URL}/api/v1/serving/endpoints/${endpointId}/predict`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
      return NextResponse.json(
        { error: error.detail || 'Prediction failed' },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Prediction failed:', error);
    return NextResponse.json(
      { error: 'Failed to connect to ML service' },
      { status: 503 }
    );
  }
}
