// @ts-nocheck
/**
 * Batch GSTIN Validation API Route
 * 
 * Validates multiple GSTINs in a single request.
 * 
 * Task: 21.7 - Add GSTIN validation
 * Requirements: 22.6
 */

import { NextRequest, NextResponse } from 'next/server';
import { gstinPortalValidator } from '@/lib/services/ocr/gstin-portal-validator';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { gstins } = body;

    if (!gstins || !Array.isArray(gstins)) {
      return NextResponse.json(
        { error: 'gstins array is required' },
        { status: 400 }
      );
    }

    if (gstins.length === 0) {
      return NextResponse.json(
        { error: 'gstins array cannot be empty' },
        { status: 400 }
      );
    }

    if (gstins.length > 100) {
      return NextResponse.json(
        { error: 'Maximum 100 GSTINs can be validated at once' },
        { status: 400 }
      );
    }

    // Sanitize GSTINs
    const sanitizedGSTINs = gstins.map(gstin => 
      gstin.replace(/[\s-]/g, '').toUpperCase().trim()
    );

    // Validate batch
    const results = await gstinPortalValidator.validateBatch(sanitizedGSTINs);

    // Calculate summary statistics
    const summary = {
      total: results.length,
      valid: results.filter(r => r.valid).length,
      invalid: results.filter(r => !r.valid).length,
      active: results.filter(r => r.portalStatus === 'active').length,
      cancelled: results.filter(r => r.portalStatus === 'cancelled').length,
      suspended: results.filter(r => r.portalStatus === 'suspended').length,
      notFound: results.filter(r => r.portalStatus === 'not_found').length,
      cacheHits: results.filter(r => r.cacheHit).length,
    };

    return NextResponse.json({
      success: true,
      data: {
        results,
        summary,
      },
    });
  } catch (error) {
    console.error('Batch GSTIN validation error:', error);
    return NextResponse.json(
      { error: 'Failed to validate GSTINs' },
      { status: 500 }
    );
  }
}

