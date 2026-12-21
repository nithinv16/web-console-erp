import { NextRequest, NextResponse } from 'next/server';
import { wholesalerDistributorService } from '@/lib/services/wholesaler-distributor';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const distributor_id = searchParams.get('distributor_id');
    const from_date = searchParams.get('from_date') || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const to_date = searchParams.get('to_date') || new Date().toISOString().split('T')[0];

    if (!distributor_id) {
      return NextResponse.json(
        { error: 'distributor_id is required' },
        { status: 400 }
      );
    }

    const dashboard = await wholesalerDistributorService.getDistributorDashboard(
      distributor_id,
      from_date,
      to_date
    );

    return NextResponse.json(dashboard);
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to fetch distributor dashboard') },
      { status: 500 }
    );
  }
}
