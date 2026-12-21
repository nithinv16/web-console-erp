import { NextRequest, NextResponse } from 'next/server';
import { SchemeManager } from '@/lib/services/scheme-engine';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/schemes/[id]
 * Get a specific scheme by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const scheme = await SchemeManager.getSchemeById(id);

    if (!scheme) {
      return NextResponse.json(
        { error: 'Scheme not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(scheme);
  } catch (error) {
    console.error('Error fetching scheme:', error);
    return NextResponse.json(
      { error: 'Failed to fetch scheme' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/schemes/[id]
 * Update a scheme
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Validate dates if both are provided
    if (body.start_date && body.end_date) {
      if (new Date(body.end_date) < new Date(body.start_date)) {
        return NextResponse.json(
          { error: 'end_date must be after start_date' },
          { status: 400 }
        );
      }
    }

    // Validate scheme type if provided
    if (body.scheme_type) {
      const validSchemeTypes = ['flat_discount', 'percentage', 'buy_x_get_y', 'volume_slab', 'value_slab'];
      if (!validSchemeTypes.includes(body.scheme_type)) {
        return NextResponse.json(
          { error: `Invalid scheme_type. Must be one of: ${validSchemeTypes.join(', ')}` },
          { status: 400 }
        );
      }
    }

    const scheme = await SchemeManager.updateScheme(id, body);

    return NextResponse.json(scheme);
  } catch (error: any) {
    console.error('Error updating scheme:', error);

    // Handle duplicate code error
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Scheme code already exists' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to update scheme') },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/schemes/[id]
 * Deactivate a scheme (soft delete)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    await SchemeManager.deactivateScheme(id);

    return NextResponse.json(
      { message: 'Scheme deactivated successfully' },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error deactivating scheme:', error);
    return NextResponse.json(
      { error: 'Failed to deactivate scheme' },
      { status: 500 }
    );
  }
}
