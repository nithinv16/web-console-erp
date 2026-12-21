import { NextRequest, NextResponse } from 'next/server';
import { rateContractService } from '@/lib/services/rate-contract';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const customer_id = searchParams.get('customer_id') || undefined;
    const status = searchParams.get('status') || undefined;
    const valid_on = searchParams.get('valid_on') || undefined;
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');

    const result = await rateContractService.getRateContracts({
      customer_id,
      status,
      valid_on,
      page,
      limit,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to fetch rate contracts') },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const contract = await rateContractService.createRateContract(body);

    return NextResponse.json(contract, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to create rate contract') },
      { status: 500 }
    );
  }
}
