// @ts-nocheck
/**
 * OCR Batch Corrections API
 * 
 * Endpoint for submitting multiple corrections at once.
 * 
 * Task: 21.4 - Implement feedback loop
 * Requirements: 22.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { feedbackLoopService } from '@/lib/services/ocr/feedback-loop';
import { createClient } from '@/lib/supabase';

/**
 * POST /api/ocr/corrections/batch
 * Submit multiple corrections at once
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
    const { corrections } = body;

    // Validate corrections array
    if (!Array.isArray(corrections) || corrections.length === 0) {
      return NextResponse.json(
        { error: 'Corrections must be a non-empty array' },
        { status: 400 }
      );
    }

    // Validate each correction
    const validTypes = ['OCR', 'CLASSIFICATION', 'MATCHING', 'FIELD_VALUE'];
    for (const correction of corrections) {
      if (!correction.documentId || !correction.correctionType || 
          !correction.fieldName || correction.correctedValue === undefined) {
        return NextResponse.json(
          { error: 'Each correction must have documentId, correctionType, fieldName, and correctedValue' },
          { status: 400 }
        );
      }

      if (!validTypes.includes(correction.correctionType)) {
        return NextResponse.json(
          { error: `Invalid correction type: ${correction.correctionType}` },
          { status: 400 }
        );
      }
    }

    // Add userId to each correction
    const correctionsWithUser = corrections.map(c => ({
      ...c,
      userId: user.id,
      confidence: c.confidence || 0.5,
    }));

    // Collect all corrections
    await feedbackLoopService.collectCorrections(correctionsWithUser);

    return NextResponse.json({
      success: true,
      message: `${corrections.length} corrections recorded successfully`,
      count: corrections.length,
    });
  } catch (error) {
    console.error('Error recording batch corrections:', error);
    return NextResponse.json(
      { error: 'Failed to record corrections' },
      { status: 500 }
    );
  }
}
