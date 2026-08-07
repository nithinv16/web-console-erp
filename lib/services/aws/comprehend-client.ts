// @ts-nocheck
/**
 * AWS Comprehend Client
 * 
 * Provides entity extraction, sentiment analysis, and key phrase extraction
 * for document analysis and customer feedback processing.
 */

import {
  ComprehendClient,
  DetectEntitiesCommand,
  DetectSentimentCommand,
  DetectKeyPhrasesCommand,
  DetectDominantLanguageCommand,
  BatchDetectEntitiesCommand,
  BatchDetectSentimentCommand,
  BatchDetectKeyPhrasesCommand,
  Entity,
  SentimentScore,
  KeyPhrase,
  DominantLanguage,
  LanguageCode,
} from '@aws-sdk/client-comprehend';

interface ComprehendConfig {
  region: string;
  maxRetries?: number;
}

interface EntityExtractionRequest {
  text: string;
  languageCode?: string;
}

interface EntityExtractionResponse {
  entities: ExtractedEntity[];
  languageCode: string;
}

interface ExtractedEntity {
  text: string;
  type: string;
  score: number;
  beginOffset: number;
  endOffset: number;
}

interface SentimentAnalysisRequest {
  text: string;
  languageCode?: string;
}

interface SentimentAnalysisResponse {
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'MIXED';
  sentimentScore: {
    positive: number;
    negative: number;
    neutral: number;
    mixed: number;
  };
  languageCode: string;
}

interface KeyPhraseExtractionRequest {
  text: string;
  languageCode?: string;
}

interface KeyPhraseExtractionResponse {
  keyPhrases: ExtractedKeyPhrase[];
  languageCode: string;
}

interface ExtractedKeyPhrase {
  text: string;
  score: number;
  beginOffset: number;
  endOffset: number;
}

interface BatchEntityRequest {
  texts: string[];
  languageCode: string;
}

interface BatchSentimentRequest {
  texts: string[];
  languageCode: string;
}

interface BatchKeyPhraseRequest {
  texts: string[];
  languageCode: string;
}

export class ComprehendClientService {
  private client: ComprehendClient;
  private config: ComprehendConfig;

  constructor(config: ComprehendConfig) {
    this.config = config;
    this.client = new ComprehendClient({
      region: config.region,
      maxAttempts: config.maxRetries || 3,
    });
  }

  /**
   * Detect language of the text automatically
   */
  async detectLanguage(text: string): Promise<string> {
    try {
      const command = new DetectDominantLanguageCommand({
        Text: text,
      });

      const response = await this.client.send(command);
      const languages = response.Languages || [];

      if (languages.length === 0) {
        return 'en'; // Default to English
      }

      // Return the most dominant language
      const dominantLanguage = languages.reduce((prev, current) =>
        (current.Score || 0) > (prev.Score || 0) ? current : prev
      );

      return dominantLanguage.LanguageCode || 'en';
    } catch (error) {
      console.error('Error detecting language:', error);
      return 'en'; // Fallback to English
    }
  }

  /**
   * Extract entities from text (names, dates, amounts, organizations, etc.)
   */
  async extractEntities(
    request: EntityExtractionRequest
  ): Promise<EntityExtractionResponse> {
    try {
      // Auto-detect language if not provided
      const languageCode = request.languageCode || (await this.detectLanguage(request.text));

      const command = new DetectEntitiesCommand({
        Text: request.text,
        LanguageCode: languageCode as LanguageCode,
      });

      const response = await this.client.send(command);
      const entities = response.Entities || [];

      return {
        entities: entities.map((entity: Entity) => ({
          text: entity.Text || '',
          type: entity.Type || 'UNKNOWN',
          score: entity.Score || 0,
          beginOffset: entity.BeginOffset || 0,
          endOffset: entity.EndOffset || 0,
        })),
        languageCode,
      };
    } catch (error) {
      console.error('Error extracting entities:', error);
      throw new Error(`Failed to extract entities: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Analyze sentiment of text (positive, negative, neutral, mixed)
   */
  async analyzeSentiment(
    request: SentimentAnalysisRequest
  ): Promise<SentimentAnalysisResponse> {
    try {
      // Auto-detect language if not provided
      const languageCode = request.languageCode || (await this.detectLanguage(request.text));

      const command = new DetectSentimentCommand({
        Text: request.text,
        LanguageCode: languageCode as LanguageCode,
      });

      const response = await this.client.send(command);

      return {
        sentiment: response.Sentiment as 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'MIXED',
        sentimentScore: {
          positive: response.SentimentScore?.Positive || 0,
          negative: response.SentimentScore?.Negative || 0,
          neutral: response.SentimentScore?.Neutral || 0,
          mixed: response.SentimentScore?.Mixed || 0,
        },
        languageCode,
      };
    } catch (error) {
      console.error('Error analyzing sentiment:', error);
      throw new Error(`Failed to analyze sentiment: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Extract key phrases from text
   */
  async extractKeyPhrases(
    request: KeyPhraseExtractionRequest
  ): Promise<KeyPhraseExtractionResponse> {
    try {
      // Auto-detect language if not provided
      const languageCode = request.languageCode || (await this.detectLanguage(request.text));

      const command = new DetectKeyPhrasesCommand({
        Text: request.text,
        LanguageCode: languageCode as LanguageCode,
      });

      const response = await this.client.send(command);
      const keyPhrases = response.KeyPhrases || [];

      return {
        keyPhrases: keyPhrases.map((phrase: KeyPhrase) => ({
          text: phrase.Text || '',
          score: phrase.Score || 0,
          beginOffset: phrase.BeginOffset || 0,
          endOffset: phrase.EndOffset || 0,
        })),
        languageCode,
      };
    } catch (error) {
      console.error('Error extracting key phrases:', error);
      throw new Error(`Failed to extract key phrases: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Batch entity extraction for efficiency
   */
  async batchExtractEntities(
    request: BatchEntityRequest
  ): Promise<EntityExtractionResponse[]> {
    try {
      const command = new BatchDetectEntitiesCommand({
        TextList: request.texts,
        LanguageCode: request.languageCode as LanguageCode,
      });

      const response = await this.client.send(command);
      const results = response.ResultList || [];

      return results.map((result) => ({
        entities: (result.Entities || []).map((entity: Entity) => ({
          text: entity.Text || '',
          type: entity.Type || 'UNKNOWN',
          score: entity.Score || 0,
          beginOffset: entity.BeginOffset || 0,
          endOffset: entity.EndOffset || 0,
        })),
        languageCode: request.languageCode,
      }));
    } catch (error) {
      console.error('Error in batch entity extraction:', error);
      throw new Error(`Failed to batch extract entities: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Batch sentiment analysis for efficiency
   */
  async batchAnalyzeSentiment(
    request: BatchSentimentRequest
  ): Promise<SentimentAnalysisResponse[]> {
    try {
      const command = new BatchDetectSentimentCommand({
        TextList: request.texts,
        LanguageCode: request.languageCode as LanguageCode,
      });

      const response = await this.client.send(command);
      const results = response.ResultList || [];

      return results.map((result) => ({
        sentiment: result.Sentiment as 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'MIXED',
        sentimentScore: {
          positive: result.SentimentScore?.Positive || 0,
          negative: result.SentimentScore?.Negative || 0,
          neutral: result.SentimentScore?.Neutral || 0,
          mixed: result.SentimentScore?.Mixed || 0,
        },
        languageCode: request.languageCode,
      }));
    } catch (error) {
      console.error('Error in batch sentiment analysis:', error);
      throw new Error(`Failed to batch analyze sentiment: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Batch key phrase extraction for efficiency
   */
  async batchExtractKeyPhrases(
    request: BatchKeyPhraseRequest
  ): Promise<KeyPhraseExtractionResponse[]> {
    try {
      const command = new BatchDetectKeyPhrasesCommand({
        TextList: request.texts,
        LanguageCode: request.languageCode as LanguageCode,
      });

      const response = await this.client.send(command);
      const results = response.ResultList || [];

      return results.map((result) => ({
        keyPhrases: (result.KeyPhrases || []).map((phrase: KeyPhrase) => ({
          text: phrase.Text || '',
          score: phrase.Score || 0,
          beginOffset: phrase.BeginOffset || 0,
          endOffset: phrase.EndOffset || 0,
        })),
        languageCode: request.languageCode,
      }));
    } catch (error) {
      console.error('Error in batch key phrase extraction:', error);
      throw new Error(`Failed to batch extract key phrases: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Extract business-specific entities (GSTIN, amounts, dates, product names)
   */
  async extractBusinessEntities(text: string): Promise<{
    gstins: string[];
    amounts: string[];
    dates: string[];
    organizations: string[];
    products: string[];
  }> {
    const result = await this.extractEntities({ text });

    const gstins: string[] = [];
    const amounts: string[] = [];
    const dates: string[] = [];
    const organizations: string[] = [];
    const products: string[] = [];

    // Extract GSTIN using regex (AWS Comprehend doesn't recognize Indian GSTIN)
    const gstinRegex = /\b\d{2}[A-Z]{5}\d{4}[A-Z]\d[Z][A-Z\d]\b/g;
    const gstinMatches = text.match(gstinRegex);
    if (gstinMatches) {
      gstins.push(...gstinMatches);
    }

    // Categorize entities
    result.entities.forEach((entity) => {
      switch (entity.type) {
        case 'QUANTITY':
          amounts.push(entity.text);
          break;
        case 'DATE':
          dates.push(entity.text);
          break;
        case 'ORGANIZATION':
          organizations.push(entity.text);
          break;
        case 'COMMERCIAL_ITEM':
        case 'TITLE':
          products.push(entity.text);
          break;
      }
    });

    return {
      gstins,
      amounts,
      dates,
      organizations,
      products,
    };
  }
}

export type {
  ComprehendConfig,
  EntityExtractionRequest,
  EntityExtractionResponse,
  ExtractedEntity,
  SentimentAnalysisRequest,
  SentimentAnalysisResponse,
  KeyPhraseExtractionRequest,
  KeyPhraseExtractionResponse,
  ExtractedKeyPhrase,
  BatchEntityRequest,
  BatchSentimentRequest,
  BatchKeyPhraseRequest,
};
