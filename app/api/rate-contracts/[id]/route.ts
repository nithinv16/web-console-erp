// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { rateContractService } from '@/lib/services/rate-contract';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const contract = await rateContractService.getRateContract(params.id);

    if (!contract) {
      return NextResponse.json(
        { error: 'Rate contract not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(contract);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to fetch rate contract' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const contract = await rateContractService.updateRateContract(params.id, body);

    return NextResponse.json(contract);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to update rate contract' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await rateContractService.deleteRateContract(params.id);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to delete rate contract' },
      { status: 500 }
    );
  }
}
