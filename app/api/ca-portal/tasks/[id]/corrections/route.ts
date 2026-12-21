import { NextRequest, NextResponse } from 'next/server';
import { caReturnReviewService } from '@/lib/services/ca-return-review';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const taskId = (await params).id;

    const result = await caReturnReviewService.getCorrectionRequests(taskId);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      corrections: result.corrections,
      status: result.status
    });
  } catch (error) {
    console.error('Error in corrections GET API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const taskId = (await params).id;
    const body = await request.json();

    const { client_response } = body;

    if (!client_response) {
      return NextResponse.json(
        { error: 'Client response is required' },
        { status: 400 }
      );
    }

    const result = await caReturnReviewService.markCorrectionsResolved(
      taskId,
      client_response
    );

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: result.message
    });
  } catch (error) {
    console.error('Error in corrections POST API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
