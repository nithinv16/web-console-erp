import { NextRequest, NextResponse } from 'next/server';
import { caReturnReviewService } from '@/lib/services/ca-return-review';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const taskId = (await params).id;

    const result = await caReturnReviewService.getTaskForReview(taskId);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json(result.task);
  } catch (error) {
    console.error('Error in review GET API:', error);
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

    const { action, ca_comments, corrections, rejection_reason } = body;

    // Validate required fields
    if (!action) {
      return NextResponse.json(
        { error: 'Action is required' },
        { status: 400 }
      );
    }

    const result = await caReturnReviewService.submitReview({
      task_id: taskId,
      action,
      ca_comments,
      corrections,
      rejection_reason
    });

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
    console.error('Error in review POST API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
