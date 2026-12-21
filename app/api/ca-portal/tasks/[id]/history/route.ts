import { NextRequest, NextResponse } from 'next/server';
import { caReturnReviewService } from '@/lib/services/ca-return-review';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const taskId = (await params).id;

    const result = await caReturnReviewService.getReviewHistory(taskId);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      history: result.history
    });
  } catch (error) {
    console.error('Error in history API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
