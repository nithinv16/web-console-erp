// @ts-nocheck
/**
 * GSTIN Validation API Route
 * 
 * Provides real-time GSTIN validation endpoint for OCR and manual entry.
 * 
 * Task: 21.7 - Add GSTIN validation
 * Requirements: 22.6
 */

import { NextRequest, NextResponse } from 'next/server';
import { gstinPortalValidator } from '@/lib/services/ocr/gstin-portal-validator';
import { validateGSTIN } from '@/lib/utils/gstin-validator';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { gstin, skipPortalValidation } = body;

    if (!gstin) {
      return NextResponse.json(
        { error: 'GSTIN is required' },
        { status: 400 }
      );
    }

    // Sanitize GSTIN
    const sanitizedGSTIN = gstin.replace(/[\s-]/g, '').toUpperCase().trim();

    // Perform validation
    let result;
    if (skipPortalValidation) {
      // Local validation only
      result = validateGSTIN(sanitizedGSTIN);
    } else {
      // Full validation with portal check
      result = await gstinPortalValidator.validateWithPortal(sanitizedGSTIN);
    }

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('GSTIN validation error:', error);
    return NextResponse.json(
      { error: 'Failed to validate GSTIN' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const gstin = searchParams.get('gstin');

    if (!gstin) {
      return NextResponse.json(
        { error: 'GSTIN parameter is required' },
        { status: 400 }
      );
    }

    // Sanitize GSTIN
    const sanitizedGSTIN = gstin.replace(/[\s-]/g, '').toUpperCase().trim();

    // Perform full validation with portal check
    const result = await gstinPortalValidator.validateWithPortal(sanitizedGSTIN);

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('GSTIN validation error:', error);
    return NextResponse.json(
      { error: 'Failed to validate GSTIN' },
      { status: 500 }
    );
  }
}

