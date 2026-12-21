import { NextRequest, NextResponse } from 'next/server';
import { SchemeEngine, SchemeApplicationContext } from '@/lib/services/scheme-engine';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/schemes/apply
 * Calculate and apply schemes to line items
 * 
 * Request body:
 * {
 *   company_id: string;
 *   customer_id?: string;
 *   customer_type?: string;
 *   line_items: Array<{
 *     product_id: string;
 *     quantity: number;
 *     unit_price: number;
 *     total_amount: number;
 *   }>;
 *   date?: string; // YYYY-MM-DD format
 *   invoice_id?: string;
 *   sales_order_id?: string;
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      company_id,
      customer_id,
      customer_type,
      line_items,
      date,
      invoice_id,
      sales_order_id,
    } = body;

    // Validate required fields
    if (!company_id) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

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

      if (item.quantity <= 0 || item.unit_price < 0 || item.total_amount < 0) {
        return NextResponse.json(
          { error: 'Quantity must be positive, and prices must be non-negative' },
          { status: 400 }
        );
      }
    }

    // Validate date format if provided
    if (date) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(date)) {
        return NextResponse.json(
          { error: 'Date must be in YYYY-MM-DD format' },
          { status: 400 }
        );
      }
    }

    // Create application context
    const context: SchemeApplicationContext = {
      company_id,
      customer_id,
      customer_type,
      line_items,
      date,
      invoice_id,
      sales_order_id,
    };

    // Apply schemes
    const results = await SchemeEngine.applySchemes(context);

    // Calculate totals
    const subtotal = line_items.reduce((sum, item) => sum + item.total_amount, 0);
    const totalDiscount = results.reduce((sum, result) => sum + result.discount_amount, 0);
    const total = subtotal - totalDiscount;

    return NextResponse.json({
      subtotal,
      total_discount: totalDiscount,
      total,
      schemes_applied: results,
      line_items,
    });
  } catch (error: any) {
    console.error('Error applying schemes:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to apply schemes') },
      { status: 500 }
    );
  }
}
