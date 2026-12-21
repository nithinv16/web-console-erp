import { NextRequest, NextResponse } from 'next/server';
import { rateContractService } from '@/lib/services/rate-contract';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();
    const items = await rateContractService.addContractItems((await params).id, body.items);

    return NextResponse.json(items, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to add contract items') },
      { status: 500 }
    );
  }
}
