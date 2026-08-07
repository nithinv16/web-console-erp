// @ts-nocheck
/**
 * AWS Translate Batch API Route
 * 
 * Provides batch translation endpoint
 */

import { NextRequest, NextResponse } from 'next/server';
import { AWSTranslateClient } from '@/lib/services/aws/translate-client';
import { TranslationCache } from '@/lib/services/aws/translation-cache';
import { CustomTerminology } from '@/lib/services/aws/custom-terminology';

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
    const body = await request.json();
    const { texts, sourceLanguage, targetLanguage } = body;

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

    if (texts.length > 100) {
      return NextResponse.json(
        { error: 'Maximum 100 texts per batch request' },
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
        details: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    );
  }
}
