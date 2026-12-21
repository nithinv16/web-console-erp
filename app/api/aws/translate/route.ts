/**
 * AWS Translate API Route
 * 
 * Provides endpoints for testing and using AWS Translate functionality
 */

import { NextRequest, NextResponse } from 'next/server';
import { AWSTranslateClient } from '@/lib/services/aws/translate-client';
import { TranslationCache } from '@/lib/services/aws/translation-cache';
import { CustomTerminology } from '@/lib/services/aws/custom-terminology';
import { badRequest, batchError, guardAwsRequest, textError } from '../_lib/request-limits';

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
 * POST /api/aws/translate
 * Translate text
 */
export async function POST(request: NextRequest) {
  try {
    const guard = await guardAwsRequest(request, 'aws-translate');
    if (!guard.ok) return guard.response;
    const body = guard.body;
    const { text, sourceLanguage, targetLanguage, useCache = true } = body;
    const textErr = textError(text, 'text');
    if (textErr) return badRequest(textErr);

    if (!text || !sourceLanguage || !targetLanguage) {
      return NextResponse.json(
        { error: 'Missing required fields: text, sourceLanguage, targetLanguage' },
        { status: 400 }
      );
    }

    const client = getTranslateClient();
    const result = await client.translate({
      text,
      sourceLanguage,
      targetLanguage,
      useCache,
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Translation error:', error);
    return NextResponse.json(
      { 
        error: 'Translation failed', 
        details: undefined 
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/aws/translate/stats
 * Get translation statistics
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action');

    if (action === 'stats') {
      const client = getTranslateClient();
      const stats = await client.getStatistics();

      return NextResponse.json({
        success: true,
        data: stats,
      });
    }

    if (action === 'languages') {
      const client = getTranslateClient();
      const languages = client.getSupportedLanguages();

      return NextResponse.json({
        success: true,
        data: {
          languages,
          count: languages.length,
        },
      });
    }

    return NextResponse.json({
      success: true,
      message: 'AWS Translate API',
      endpoints: {
        translate: 'POST /api/aws/translate',
        batch: 'POST /api/aws/translate/batch',
        stats: 'GET /api/aws/translate?action=stats',
        languages: 'GET /api/aws/translate?action=languages',
      },
    });
  } catch (error) {
    console.error('Error:', error);
    return NextResponse.json(
      { 
        error: 'Request failed', 
        details: undefined 
      },
      { status: 500 }
    );
  }
}
