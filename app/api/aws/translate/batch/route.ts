/**
 * AWS Translate Batch API Route
 * 
 * Provides batch translation endpoint
 */

import { NextRequest, NextResponse } from 'next/server';
import { AWSTranslateClient } from '@/lib/services/aws/translate-client';
import { TranslationCache } from '@/lib/services/aws/translation-cache';
import { CustomTerminology } from '@/lib/services/aws/custom-terminology';
import { badRequest, batchError, guardAwsRequest, textError } from '../../_lib/request-limits';

// Initialize clients
let translateClient: AWSTranslateClient | null = null;

function getTranslateClient(): AWSTranslateClient {
  if (!translateClient) {
    const cache = new TranslationCache();
    const terminology = new CustomTerminology();
    translateClient = new AWSTranslateClient(cache, terminology);
  }
  return translateClient;
}

/**
 * POST /api/aws/translate/batch
 * Translate multiple texts
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await guardAwsRequest(request, 'aws-translate');
    if (!guard.ok) return guard.response;
    const body = guard.body;
    const { texts, sourceLanguage, targetLanguage } = body;
    const batchErr = batchError<string>(texts, 'texts');
    if (batchErr) return badRequest(batchErr);

    if (!texts || !Array.isArray(texts) || texts.length === 0) {
      return NextResponse.json(
        { error: 'Missing or invalid texts array' },
        { status: 400 }
      );
    }

    if (!sourceLanguage || !targetLanguage) {
      return NextResponse.json(
        { error: 'Missing required fields: sourceLanguage, targetLanguage' },
        { status: 400 }
      );
    }

    const client = getTranslateClient();
    const result = await client.translateBatch({
      texts,
      sourceLanguage,
      targetLanguage,
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Batch translation error:', error);
    return NextResponse.json(
      { 
        error: 'Batch translation failed', 
        details: undefined 
      },
      { status: 500 }
    );
  }
}
