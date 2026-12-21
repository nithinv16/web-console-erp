import { NextRequest, NextResponse } from 'next/server';
import { SchemeManager, SchemeEngine, LineItem } from '@/lib/services/scheme-engine';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/schemes/[id]/validate
 * Validate if a scheme can be applied to given line items
 * 
 * Request body:
 * {
 *   line_items: Array<{
 *     product_id: string;
 *     quantity: number;
 *     unit_price: number;
 *     total_amount: number;
 *   }>;
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { line_items } = body;

    // Validate line items
    if (!line_items || !Array.isArray(line_items) || line_items.length === 0) {
      return NextResponse.json(
        { error: 'line_items array is required and must not be empty' },
        { status: 400 }
      );
    }

    // Validate line items structure
    for (const item of line_items) {
      if (!item.product_id || item.quantity === undefined || item.unit_price === undefined || item.total_amount === undefined) {
        return NextResponse.json(
          { error: 'Each line item must have product_id, quantity, unit_price, and total_amount' },
          { status: 400 }
        );
      }
    }

    // Get scheme
    const scheme = await SchemeManager.getSchemeById(id);
    if (!scheme) {
      return NextResponse.json(
        { error: 'Scheme not found' },
        { status: 404 }
      );
    }

    // Validate scheme
    const validation = await SchemeEngine.validateScheme(scheme, line_items as LineItem[]);

    return NextResponse.json({
      scheme_id: id,
      scheme_code: scheme.code,
      scheme_name: scheme.name,
      valid: validation.valid,
      errors: validation.errors,
    });
  } catch (error: any) {
    console.error('Error validating scheme:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to validate scheme') },
      { status: 500 }
    );
  }
}
