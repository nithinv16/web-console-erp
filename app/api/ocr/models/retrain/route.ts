// @ts-nocheck
/**
 * OCR Model Retraining API
 * 
 * Endpoint for triggering model retraining.
 * 
 * Task: 21.4 - Implement feedback loop
 * Requirements: 22.3, 30.1, 30.2
 */

import { NextRequest, NextResponse } from 'next/server';
import { feedbackLoopService } from '@/lib/services/ocr/feedback-loop';
import { createClient } from '@/lib/supabase';

/**
 * POST /api/ocr/models/retrain
 * Trigger model retraining
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    
    // Check authentication and admin role
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Check if user is admin
    const { data: roles } = await supabase
      .from('user_roles')
      .select('role_name')
      .eq('user_id', user.id);

    const isAdmin = roles?.some(r => ['admin', 'system_admin'].includes(r.role_name));
    if (!isAdmin) {
      return NextResponse.json(
        { error: 'Forbidden: Admin access required' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { days = 30 } = body;

    // Get feedback data
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const feedbackData = await feedbackLoopService.getFeedbackData(startDate, endDate);

    // Check if we have enough corrections
    if (feedbackData.totalCorrections < 50) {
      return NextResponse.json({
        success: false,
        message: `Insufficient corrections for retraining. Need at least 50, have ${feedbackData.totalCorrections}`,
        corrections: feedbackData.totalCorrections,
      });
    }

    // Trigger retraining
    const result = await feedbackLoopService.retrainModels(feedbackData);

    if (!result.success) {
      return NextResponse.json({
        success: false,
        message: 'Retraining failed',
        errors: result.errors,
      }, { status: 500 });
    }

    // Validate improvements
    const validation = await feedbackLoopService.validateImprovements(null);

    if (!validation.passed) {
      return NextResponse.json({
        success: false,
        message: 'New model did not pass validation',
        validation,
      });
    }

    // Deploy if improved
    if (result.improvementMetrics.improvement > 0) {
      const deployment = await feedbackLoopService.deployUpdatedModels(result.modelVersion);

      return NextResponse.json({
        success: true,
        message: 'Model retrained and deployed successfully',
        result,
        validation,
        deployment,
      });
    } else {
      return NextResponse.json({
        success: false,
        message: 'New model did not show improvement',
        result,
        validation,
      });
    }
  } catch (error) {
    console.error('Error retraining model:', error);
    return NextResponse.json(
      { error: 'Failed to retrain model' },
      { status: 500 }
    );
  }
}
