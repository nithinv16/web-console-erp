// @ts-nocheck
/**
 * OCR Corrections API
 * 
 * Endpoints for collecting and managing OCR corrections.
 * 
 * Task: 21.4 - Implement feedback loop
 * Requirements: 22.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { feedbackLoopService } from '@/lib/services/ocr/feedback-loop';
import { createClient } from '@/lib/supabase';

/**
 * POST /api/ocr/corrections
 * Submit a correction for OCR extraction
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      documentId,
      correctionType,
      fieldName,
      originalValue,
      correctedValue,
      confidence,
      metadata,
    } = body;

    // Validate required fields
    if (!documentId || !correctionType || !fieldName || correctedValue === undefined) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Validate correction type
    const validTypes = ['OCR', 'CLASSIFICATION', 'MATCHING', 'FIELD_VALUE'];
    if (!validTypes.includes(correctionType)) {
      return NextResponse.json(
        { error: 'Invalid correction type' },
        { status: 400 }
      );
    }

    // Collect the correction
    await feedbackLoopService.collectCorrection({
      documentId,
      userId: user.id,
      correctionType,
      fieldName,
      originalValue,
      correctedValue,
      confidence: confidence || 0.5,
      metadata,
    });

    return NextResponse.json({
      success: true,
      message: 'Correction recorded successfully',
    });
  } catch (error) {
    console.error('Error recording correction:', error);
    return NextResponse.json(
      { error: 'Failed to record correction' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/ocr/corrections
 * Get correction statistics
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get query parameters
    const searchParams = request.nextUrl.searchParams;
    const days = parseInt(searchParams.get('days') || '30');

    // Get correction statistics
    const stats = await feedbackLoopService.getCorrectionStats(days);

    return NextResponse.json(stats);
  } catch (error) {
    console.error('Error getting correction stats:', error);
    return NextResponse.json(
      { error: 'Failed to get correction statistics' },
      { status: 500 }
    );
  }
}
