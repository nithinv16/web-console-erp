// @ts-nocheck
/**
 * API Route: Analyze Invoice with AWS Comprehend
 * 
 * POST /api/aws/comprehend/analyze-invoice
 * Extracts structured data from invoice text
 */

import { NextRequest, NextResponse } from 'next/server';
import { ComprehendClientService } from '@/lib/services/aws/comprehend-client';
import { DocumentAnalyzerService } from '@/lib/services/aws/document-analyzer';
import { getAWSConfig } from '@/lib/config/aws-config';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { text } = body;

    if (!text) {
      return NextResponse.json(
        { error: 'Invoice text is required' },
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

    // Analyze invoice
    const result = await documentAnalyzer.analyzeInvoice(text);

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error analyzing invoice:', error);
    return NextResponse.json(
      {
        error: 'Failed to analyze invoice',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
