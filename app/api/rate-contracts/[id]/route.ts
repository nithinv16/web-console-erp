import { NextRequest, NextResponse } from 'next/server';
import { rateContractService } from '@/lib/services/rate-contract';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const contract = await rateContractService.getRateContract((await params).id);

    if (!contract) {
      return NextResponse.json(
        { error: 'Rate contract not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(contract);
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to fetch rate contract') },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();
    const contract = await rateContractService.updateRateContract((await params).id, body);

    return NextResponse.json(contract);
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to update rate contract') },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await rateContractService.deleteRateContract((await params).id);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to delete rate contract') },
      { status: 500 }
    );
  }
}
