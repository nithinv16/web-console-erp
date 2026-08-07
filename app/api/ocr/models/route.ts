// @ts-nocheck
/**
 * OCR Models API
 * 
 * Endpoints for managing OCR model versions and performance.
 * 
 * Task: 21.4 - Implement feedback loop
 * Requirements: 22.3, 30.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { feedbackLoopService } from '@/lib/services/ocr/feedback-loop';
import { createClient } from '@/lib/supabase';

/**
 * GET /api/ocr/models
 * Get model performance history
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

    // Get model performance history
    const history = await feedbackLoopService.getModelPerformanceHistory();

    return NextResponse.json({
      models: history,
      count: history.length,
    });
  } catch (error) {
    console.error('Error getting model history:', error);
    return NextResponse.json(
      { error: 'Failed to get model history' },
      { status: 500 }
    );
  }
}
