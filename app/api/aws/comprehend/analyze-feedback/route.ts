/**
 * API Route: Analyze Customer Feedback with AWS Comprehend
 * 
 * POST /api/aws/comprehend/analyze-feedback
 * Analyzes customer feedback for sentiment and actionable insights
 */

import { NextRequest, NextResponse } from 'next/server';
import { ComprehendClientService } from '@/lib/services/aws/comprehend-client';
import { DocumentAnalyzerService } from '@/lib/services/aws/document-analyzer';
import { getAWSConfig } from '@/lib/config/aws-config';
import { badRequest, batchError, guardAwsRequest, textError } from '../../_lib/request-limits';

export async function POST(request: NextRequest) {
  try {
    const guard = await guardAwsRequest(request, 'aws-comprehend');
    if (!guard.ok) return guard.response;
    const body = guard.body;
    const { text, feedbacks } = body;
    if (feedbacks !== undefined && feedbacks !== null) {
      const batchErr = batchError<string>(feedbacks, 'feedbacks');
      if (batchErr) return badRequest(batchErr);
    } else {
      const textErr = textError(text, 'text');
      if (textErr) return badRequest('Either text or feedbacks array is required' + (text ? ` (${textErr})` : ''));
    }

    // Get AWS configuration
    const awsConfig = getAWSConfig();

    // Initialize Comprehend client
    const comprehendClient = new ComprehendClientService({
      region: awsConfig.region,
    });

    // Initialize document analyzer
    const documentAnalyzer = new DocumentAnalyzerService(comprehendClient);

    // Handle single feedback or batch
    if (feedbacks && Array.isArray(feedbacks)) {
      // Batch analysis
      const result = await documentAnalyzer.analyzeFeedbackBatch(feedbacks);
      return NextResponse.json({
        success: true,
        data: result,
      });
    } else if (text) {
      // Single feedback analysis
      const result = await documentAnalyzer.analyzeFeedback(text);
      return NextResponse.json({
        success: true,
        data: result,
      });
    } else {
      return NextResponse.json(
        { error: 'Either text or feedbacks array is required' },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error('Error analyzing feedback:', error);
    return NextResponse.json(
      {
        error: 'Failed to analyze feedback',
        details: undefined,
      },
      { status: 500 }
    );
  }
}
