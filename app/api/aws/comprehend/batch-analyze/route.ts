// @ts-nocheck
/**
 * API Route: Batch Analyze Documents with AWS Comprehend
 * 
 * POST /api/aws/comprehend/batch-analyze
 * Analyzes multiple documents in batch for efficiency
 */

import { NextRequest, NextResponse } from 'next/server';
import { ComprehendClientService } from '@/lib/services/aws/comprehend-client';
import { DocumentAnalyzerService } from '@/lib/services/aws/document-analyzer';
import { getAWSConfig } from '@/lib/config/aws-config';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { documents, languageCode } = body;

    if (!documents || !Array.isArray(documents) || documents.length === 0) {
      return NextResponse.json(
        { error: 'Documents array is required and must not be empty' },
        { status: 400 }
      );
    }

    // Validate document structure
    for (const doc of documents) {
      if (!doc.id || !doc.text || !doc.documentType) {
        return NextResponse.json(
          { error: 'Each document must have id, text, and documentType' },
          { status: 400 }
        );
      }
    }

    // Get AWS configuration
    const awsConfig = getAWSConfig();

    // Initialize Comprehend client
    const comprehendClient = new ComprehendClientService({
      region: awsConfig.region,
    });

    // Initialize document analyzer
    const documentAnalyzer = new DocumentAnalyzerService(comprehendClient);

    // Batch analyze documents
    const results = await documentAnalyzer.batchAnalyzeDocuments({
      documents,
      languageCode,
    });

    // Separate successful and failed results
    const successful = results.filter((r) => !r.error);
    const failed = results.filter((r) => r.error);

    return NextResponse.json({
      success: true,
      data: {
        total: results.length,
        successful: successful.length,
        failed: failed.length,
        results: successful,
        errors: failed,
      },
    });
  } catch (error) {
    console.error('Error in batch analysis:', error);
    return NextResponse.json(
      {
        error: 'Failed to batch analyze documents',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
