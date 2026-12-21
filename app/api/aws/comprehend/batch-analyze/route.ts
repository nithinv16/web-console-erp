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
import { badRequest, batchError, guardAwsRequest, textError } from '../../_lib/request-limits';

export async function POST(request: NextRequest) {
  try {
    const guard = await guardAwsRequest(request, 'aws-comprehend');
    if (!guard.ok) return guard.response;
    const body = guard.body;
    const { documents, languageCode } = body;
    const batchErr = batchError<{ text?: unknown }>(documents, 'documents', doc => doc?.text);
    if (batchErr) return badRequest(batchErr);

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
    if (failed.length > 0) {
      console.error('[comprehend batch] item failures:', failed.map((r) => ({ id: r.id, error: r.error })));
    }

    return NextResponse.json({
      success: true,
      data: {
        total: results.length,
        successful: successful.length,
        failed: failed.length,
        results: successful,
        // Provider error text stays in the log; clients get the failed ids only.
        errors: failed.map((r) => ({ id: r.id, error: 'Analysis failed' })),
      },
    });
  } catch (error) {
    console.error('Error in batch analysis:', error);
    return NextResponse.json(
      {
        error: 'Failed to batch analyze documents',
        details: undefined,
      },
      { status: 500 }
    );
  }
}
