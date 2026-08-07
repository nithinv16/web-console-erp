// @ts-nocheck
/**
 * Product Matching API
 * 
 * Matches extracted product descriptions to catalog products.
 * 
 * Task: 21.8 - Implement product matching
 * Requirements: 22.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { productMatcher } from '@/lib/services/ocr/product-matcher';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { lineItems, vendorName } = body;

    if (!lineItems || !Array.isArray(lineItems)) {
      return NextResponse.json(
        { error: 'lineItems array is required' },
        { status: 400 }
      );
    }

    // Match products
    const results = await productMatcher.matchProducts(lineItems, vendorName);

    // Separate matched and unmatched items
    const matched = results.filter(r => r.productId !== null);
    const needsReview = results.filter(r => r.productId === null || r.matchConfidence < 0.75);
    const suggestNew = results.filter(r => r.suggestNewProduct);

    return NextResponse.json({
      success: true,
      results,
      summary: {
        total: results.length,
        matched: matched.length,
        needsReview: needsReview.length,
        suggestNew: suggestNew.length,
      },
      newProductSuggestions: suggestNew.map(r => productMatcher.suggestNewProduct(r)),
    });
  } catch (error) {
    console.error('Product matching error:', error);
    return NextResponse.json(
      { error: 'Failed to match products', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const description = searchParams.get('description');
    const hsnCode = searchParams.get('hsnCode') || undefined;

    if (!description) {
      return NextResponse.json(
        { error: 'description parameter is required' },
        { status: 400 }
      );
    }

    // Match single product
    const result = await productMatcher.matchProduct(description, hsnCode);

    return NextResponse.json({
      success: true,
      result,
      suggestion: result.suggestNewProduct ? productMatcher.suggestNewProduct(result) : null,
    });
  } catch (error) {
    console.error('Product matching error:', error);
    return NextResponse.json(
      { error: 'Failed to match product', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
