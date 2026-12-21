import { NextRequest, NextResponse } from 'next/server';
import { SchemeManager } from '@/lib/services/scheme-engine';

/**
 * GET /api/schemes/[id]/utilization
 * Get utilization records for a specific scheme
 * 
 * Query parameters:
 * - customer_id (optional): Filter by customer
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const customerId = searchParams.get('customer_id');

    // Verify scheme exists
    const scheme = await SchemeManager.getSchemeById(id);
    if (!scheme) {
      return NextResponse.json(
        { error: 'Scheme not found' },
        { status: 404 }
      );
    }

    if (customerId) {
      // Get utilization for specific customer
      const utilization = await SchemeManager.getCustomerUtilization(id, customerId);
      return NextResponse.json({
        scheme_id: id,
        customer_id: customerId,
        utilization,
        count: utilization.length,
      });
    } else {
      // Get performance metrics (includes aggregated utilization data)
      const performance = await SchemeManager.getSchemePerformance(id);
      return NextResponse.json({
        scheme_id: id,
        performance,
      });
    }
  } catch (error) {
    console.error('Error fetching scheme utilization:', error);
    return NextResponse.json(
      { error: 'Failed to fetch scheme utilization' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/schemes/[id]/utilization
 * Record scheme utilization
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const {
      company_id,
      customer_id,
      discount_amount,
      invoice_id,
      sales_order_id,
      quantity_sold,
      revenue_impact,
      margin_impact,
    } = body;

    // Validate required fields
    if (!company_id || !customer_id || discount_amount === undefined) {
      return NextResponse.json(
        { error: 'company_id, customer_id, and discount_amount are required' },
        { status: 400 }
      );
    }

    // Verify scheme exists
    const scheme = await SchemeManager.getSchemeById(id);
    if (!scheme) {
      return NextResponse.json(
        { error: 'Scheme not found' },
        { status: 404 }
      );
    }

    // Verify scheme belongs to the company
    if (scheme.company_id !== company_id) {
      return NextResponse.json(
        { error: 'Scheme does not belong to this company' },
        { status: 403 }
      );
    }

    // Record utilization
    const utilization = await SchemeManager.recordUtilization({
      company_id,
      scheme_id: id,
      customer_id,
      discount_amount,
      invoice_id,
      sales_order_id,
      quantity_sold,
      revenue_impact,
      margin_impact,
    });

    return NextResponse.json(utilization, { status: 201 });
  } catch (error) {
    console.error('Error recording scheme utilization:', error);
    return NextResponse.json(
      { error: 'Failed to record scheme utilization' },
      { status: 500 }
    );
  }
}
