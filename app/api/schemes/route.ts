import { NextRequest, NextResponse } from 'next/server';
import { SchemeManager } from '@/lib/services/scheme-engine';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/schemes
 * Get all schemes for a company
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const activeOnly = searchParams.get('active_only') === 'true';
    const currentDate = searchParams.get('current_date') || undefined;

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    const schemes = await SchemeManager.getSchemes(companyId, {
      activeOnly,
      currentDate,
    });

    return NextResponse.json(schemes);
  } catch (error) {
    console.error('Error fetching schemes:', error);
    return NextResponse.json(
      { error: 'Failed to fetch schemes' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/schemes
 * Create a new scheme
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      company_id,
      code,
      name,
      description,
      scheme_type,
      start_date,
      end_date,
      priority,
      can_stack,
      rules,
      applicable_products,
      applicable_customers,
      applicable_customer_types,
      budget_limit,
    } = body;

    // Validate required fields
    if (!company_id || !code || !name || !scheme_type || !start_date || !end_date) {
      return NextResponse.json(
        {
          error: 'company_id, code, name, scheme_type, start_date, and end_date are required',
        },
        { status: 400 }
      );
    }

    // Validate scheme type
    const validSchemeTypes = ['flat_discount', 'percentage', 'buy_x_get_y', 'volume_slab', 'value_slab'];
    if (!validSchemeTypes.includes(scheme_type)) {
      return NextResponse.json(
        { error: `Invalid scheme_type. Must be one of: ${validSchemeTypes.join(', ')}` },
        { status: 400 }
      );
    }

    // Validate dates
    if (new Date(end_date) < new Date(start_date)) {
      return NextResponse.json(
        { error: 'end_date must be after start_date' },
        { status: 400 }
      );
    }

    // Validate rules based on scheme type
    if (!rules || typeof rules !== 'object') {
      return NextResponse.json(
        { error: 'rules object is required' },
        { status: 400 }
      );
    }

    const scheme = await SchemeManager.createScheme({
      company_id,
      code,
      name,
      description,
      scheme_type,
      start_date,
      end_date,
      priority,
      can_stack,
      rules,
      applicable_products,
      applicable_customers,
      applicable_customer_types,
      budget_limit,
    });

    return NextResponse.json(scheme, { status: 201 });
  } catch (error: any) {
    console.error('Error creating scheme:', error);
    
    // Handle duplicate code error
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Scheme code already exists' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to create scheme') },
      { status: 500 }
    );
  }
}
