// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { rateContractService } from '@/lib/services/rate-contract';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const items = await rateContractService.addContractItems(params.id, body.items);

    return NextResponse.json(items, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to add contract items' },
      { status: 500 }
    );
  }
}
