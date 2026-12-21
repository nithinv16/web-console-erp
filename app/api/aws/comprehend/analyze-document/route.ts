/**
 * API Route: Analyze Document with AWS Comprehend
 * 
 * POST /api/aws/comprehend/analyze-document
 * Analyzes documents using AWS Comprehend for entity extraction and sentiment analysis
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
    const { text, documentType, languageCode } = body;
    const textErr = textError(text, 'text');
    if (textErr) return badRequest(textErr);

    if (!text) {
      return NextResponse.json(
        { error: 'Text is required' },
        { status: 400 }
      );
    }

    if (!documentType || !['invoice', 'receipt', 'feedback', 'general'].includes(documentType)) {
      return NextResponse.json(
        { error: 'Valid documentType is required (invoice, receipt, feedback, general)' },
        { status: 400 }
      );
    }

    // Get AWS configuration
    const awsConfig = getAWSConfig();

    // Initialize Comprehend client
    const comprehendClient = new ComprehendClientService({
      region: awsConfig.region,
    });

    // Initialize document analyzer
    const documentAnalyzer = new DocumentAnalyzerService(comprehendClient);

    // Analyze document
    const result = await documentAnalyzer.analyzeDocument({
      text,
      documentType,
      languageCode,
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error analyzing document:', error);
    return NextResponse.json(
      {
        error: 'Failed to analyze document',
        details: undefined,
      },
      { status: 500 }
    );
  }
}
