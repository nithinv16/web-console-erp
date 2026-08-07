// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { rateContractService } from '@/lib/services/rate-contract';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const contract = await rateContractService.activateContract(params.id);

    return NextResponse.json(contract);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to activate rate contract' },
      { status: 500 }
    );
  }
}
