// @ts-nocheck
/**
 * Document Analyzer Service
 * 
 * Analyzes documents (invoices, receipts, feedback) using AWS Comprehend
 * to extract entities, sentiment, and key insights.
 */

import { ComprehendClientService } from './comprehend-client';
import type {
  EntityExtractionResponse,
  SentimentAnalysisResponse,
  KeyPhraseExtractionResponse,
} from './comprehend-client';

interface DocumentAnalysisRequest {
  text: string;
  documentType: 'invoice' | 'receipt' | 'feedback' | 'general';
  languageCode?: string;
}

interface DocumentAnalysisResult {
  documentType: string;
  entities: EntityExtractionResponse;
  sentiment?: SentimentAnalysisResponse;
  keyPhrases: KeyPhraseExtractionResponse;
  businessData?: BusinessDataExtraction;
  insights: string[];
}

interface BusinessDataExtraction {
  gstins: string[];
  amounts: string[];
  dates: string[];
  organizations: string[];
  products: string[];
  invoiceNumber?: string;
  customerName?: string;
  totalAmount?: number;
}

interface InvoiceAnalysisResult extends DocumentAnalysisResult {
  invoiceData: {
    invoiceNumber?: string;
    date?: string;
    customerName?: string;
    gstin?: string;
    totalAmount?: number;
    items: Array<{
      name: string;
      quantity?: number;
      price?: number;
    }>;
  };
}

interface FeedbackAnalysisResult extends DocumentAnalysisResult {
  feedbackData: {
    sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'MIXED';
    sentimentScore: number;
    mainConcerns: string[];
    actionableItems: string[];
    customerSatisfaction: 'high' | 'medium' | 'low';
  };
}

interface BatchDocumentRequest {
  documents: Array<{
    id: string;
    text: string;
    documentType: 'invoice' | 'receipt' | 'feedback' | 'general';
  }>;
  languageCode?: string;
}

interface BatchDocumentResult {
  documentId: string;
  analysis: DocumentAnalysisResult;
  error?: string;
}

export class DocumentAnalyzerService {
  private comprehend: ComprehendClientService;

  constructor(comprehend: ComprehendClientService) {
    this.comprehend = comprehend;
  }

  /**
   * Analyze a document and extract relevant information
   */
  async analyzeDocument(
    request: DocumentAnalysisRequest
  ): Promise<DocumentAnalysisResult> {
    try {
      // Detect language if not provided
      const languageCode =
        request.languageCode || (await this.comprehend.detectLanguage(request.text));

      // Extract entities, sentiment, and key phrases in parallel
      const [entities, sentiment, keyPhrases, businessData] = await Promise.all([
        this.comprehend.extractEntities({ text: request.text, languageCode }),
        request.documentType === 'feedback'
          ? this.comprehend.analyzeSentiment({ text: request.text, languageCode })
          : Promise.resolve(undefined),
        this.comprehend.extractKeyPhrases({ text: request.text, languageCode }),
        this.comprehend.extractBusinessEntities(request.text),
      ]);

      // Generate insights based on document type
      const insights = this.generateInsights(
        request.documentType,
        entities,
        sentiment,
        keyPhrases,
        businessData
      );

      return {
        documentType: request.documentType,
        entities,
        sentiment,
        keyPhrases,
        businessData,
        insights,
      };
    } catch (error) {
      console.error('Error analyzing document:', error);
      throw new Error(
        `Failed to analyze document: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Analyze an invoice document
   */
  async analyzeInvoice(text: string): Promise<InvoiceAnalysisResult> {
    const analysis = await this.analyzeDocument({
      text,
      documentType: 'invoice',
    });

    // Extract invoice-specific data
    const invoiceData = this.extractInvoiceData(text, analysis);

    return {
      ...analysis,
      invoiceData,
    };
  }

  /**
   * Analyze customer feedback
   */
  async analyzeFeedback(text: string): Promise<FeedbackAnalysisResult> {
    const analysis = await this.analyzeDocument({
      text,
      documentType: 'feedback',
    });

    if (!analysis.sentiment) {
      throw new Error('Sentiment analysis failed for feedback');
    }

    // Extract feedback-specific data
    const feedbackData = this.extractFeedbackData(analysis);

    return {
      ...analysis,
      feedbackData,
    };
  }

  /**
   * Batch analyze multiple documents for efficiency
   */
  async batchAnalyzeDocuments(
    request: BatchDocumentRequest
  ): Promise<BatchDocumentResult[]> {
    const results: BatchDocumentResult[] = [];

    // Process in batches of 25 (AWS Comprehend limit)
    const batchSize = 25;
    for (let i = 0; i < request.documents.length; i += batchSize) {
      const batch = request.documents.slice(i, i + batchSize);

      const batchResults = await Promise.allSettled(
        batch.map(async (doc) => {
          const analysis = await this.analyzeDocument({
            text: doc.text,
            documentType: doc.documentType,
            languageCode: request.languageCode,
          });

          return {
            documentId: doc.id,
            analysis,
          };
        })
      );

      batchResults.forEach((result) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({
            documentId: 'unknown',
            analysis: {} as DocumentAnalysisResult,
            error: result.reason?.message || 'Unknown error',
          });
        }
      });
    }

    return results;
  }

  /**
   * Extract structured invoice data from analysis
   */
  private extractInvoiceData(
    text: string,
    analysis: DocumentAnalysisResult
  ): InvoiceAnalysisResult['invoiceData'] {
    const businessData = analysis.businessData;

    // Extract invoice number using regex
    const invoiceNumberRegex = /(?:invoice|bill|inv)[\s#:]*([A-Z0-9\-\/]+)/i;
    const invoiceMatch = text.match(invoiceNumberRegex);

    // Extract total amount
    const amountRegex = /(?:total|amount|grand total)[\s:]*₹?\s*([\d,]+\.?\d*)/i;
    const amountMatch = text.match(amountRegex);

    // Extract items from key phrases
    const items = analysis.keyPhrases.keyPhrases
      .filter((phrase) => phrase.score > 0.8)
      .map((phrase) => ({
        name: phrase.text,
        quantity: undefined,
        price: undefined,
      }));

    return {
      invoiceNumber: invoiceMatch?.[1],
      date: businessData?.dates[0],
      customerName: businessData?.organizations[0],
      gstin: businessData?.gstins[0],
      totalAmount: amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : undefined,
      items,
    };
  }

  /**
   * Extract structured feedback data from analysis
   */
  private extractFeedbackData(
    analysis: DocumentAnalysisResult
  ): FeedbackAnalysisResult['feedbackData'] {
    if (!analysis.sentiment) {
      throw new Error('Sentiment data is required for feedback analysis');
    }

    const sentiment = analysis.sentiment.sentiment;
    const sentimentScore = analysis.sentiment.sentimentScore;

    // Calculate overall sentiment score
    const overallScore =
      sentimentScore.positive * 1 +
      sentimentScore.neutral * 0.5 +
      sentimentScore.negative * 0 +
      sentimentScore.mixed * 0.5;

    // Extract main concerns from key phrases with negative context
    const mainConcerns = analysis.keyPhrases.keyPhrases
      .filter((phrase) => phrase.score > 0.7)
      .map((phrase) => phrase.text)
      .slice(0, 5);

    // Extract actionable items (phrases that suggest action)
    const actionableItems = analysis.keyPhrases.keyPhrases
      .filter(
        (phrase) =>
          phrase.text.toLowerCase().includes('should') ||
          phrase.text.toLowerCase().includes('need') ||
          phrase.text.toLowerCase().includes('improve') ||
          phrase.text.toLowerCase().includes('fix')
      )
      .map((phrase) => phrase.text);

    // Determine customer satisfaction level
    let customerSatisfaction: 'high' | 'medium' | 'low';
    if (overallScore >= 0.7) {
      customerSatisfaction = 'high';
    } else if (overallScore >= 0.4) {
      customerSatisfaction = 'medium';
    } else {
      customerSatisfaction = 'low';
    }

    return {
      sentiment,
      sentimentScore: overallScore,
      mainConcerns,
      actionableItems,
      customerSatisfaction,
    };
  }

  /**
   * Generate insights based on document analysis
   */
  private generateInsights(
    documentType: string,
    entities: EntityExtractionResponse,
    sentiment: SentimentAnalysisResponse | undefined,
    keyPhrases: KeyPhraseExtractionResponse,
    businessData?: BusinessDataExtraction
  ): string[] {
    const insights: string[] = [];

    // Entity-based insights
    if (entities.entities.length > 0) {
      const entityTypes = new Set(entities.entities.map((e) => e.type));
      insights.push(
        `Document contains ${entities.entities.length} entities of ${entityTypes.size} different types`
      );
    }

    // Business data insights
    if (businessData) {
      if (businessData.gstins.length > 0) {
        insights.push(`Found ${businessData.gstins.length} GSTIN(s): ${businessData.gstins.join(', ')}`);
      }
      if (businessData.organizations.length > 0) {
        insights.push(
          `Identified organizations: ${businessData.organizations.slice(0, 3).join(', ')}`
        );
      }
      if (businessData.dates.length > 0) {
        insights.push(`Document references ${businessData.dates.length} date(s)`);
      }
    }

    // Sentiment insights (for feedback)
    if (sentiment && documentType === 'feedback') {
      insights.push(`Overall sentiment: ${sentiment.sentiment}`);
      const dominantEmotion = Object.entries(sentiment.sentimentScore).reduce((a, b) =>
        a[1] > b[1] ? a : b
      );
      insights.push(
        `Dominant emotion: ${dominantEmotion[0]} (${(dominantEmotion[1] * 100).toFixed(1)}%)`
      );
    }

    // Key phrase insights
    if (keyPhrases.keyPhrases.length > 0) {
      const topPhrases = keyPhrases.keyPhrases
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((p) => p.text);
      insights.push(`Key topics: ${topPhrases.join(', ')}`);
    }

    return insights;
  }

  /**
   * Analyze multiple customer feedbacks and generate summary
   */
  async analyzeFeedbackBatch(feedbacks: string[]): Promise<{
    overallSentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'MIXED';
    averageSentimentScore: number;
    commonThemes: string[];
    topConcerns: string[];
    satisfactionRate: number;
  }> {
    // Batch analyze all feedbacks
    const results = await Promise.all(
      feedbacks.map((feedback) => this.analyzeFeedback(feedback))
    );

    // Calculate overall sentiment
    const sentimentCounts = {
      POSITIVE: 0,
      NEGATIVE: 0,
      NEUTRAL: 0,
      MIXED: 0,
    };

    let totalScore = 0;
    const allConcerns: string[] = [];
    const allKeyPhrases: string[] = [];

    results.forEach((result) => {
      sentimentCounts[result.feedbackData.sentiment]++;
      totalScore += result.feedbackData.sentimentScore;
      allConcerns.push(...result.feedbackData.mainConcerns);
      allKeyPhrases.push(...result.keyPhrases.keyPhrases.map((p) => p.text));
    });

    // Determine overall sentiment
    const overallSentiment = Object.entries(sentimentCounts).reduce((a, b) =>
      a[1] > b[1] ? a : b
    )[0] as 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'MIXED';

    // Calculate average sentiment score
    const averageSentimentScore = totalScore / results.length;

    // Find common themes (most frequent key phrases)
    const phraseFrequency = new Map<string, number>();
    allKeyPhrases.forEach((phrase) => {
      phraseFrequency.set(phrase, (phraseFrequency.get(phrase) || 0) + 1);
    });

    const commonThemes = Array.from(phraseFrequency.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map((entry) => entry[0]);

    // Find top concerns (most frequent concerns)
    const concernFrequency = new Map<string, number>();
    allConcerns.forEach((concern) => {
      concernFrequency.set(concern, (concernFrequency.get(concern) || 0) + 1);
    });

    const topConcerns = Array.from(concernFrequency.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map((entry) => entry[0]);

    // Calculate satisfaction rate (percentage of positive/neutral feedback)
    const satisfactionRate =
      ((sentimentCounts.POSITIVE + sentimentCounts.NEUTRAL) / results.length) * 100;

    return {
      overallSentiment,
      averageSentimentScore,
      commonThemes,
      topConcerns,
      satisfactionRate,
    };
  }
}

export type {
  DocumentAnalysisRequest,
  DocumentAnalysisResult,
  BusinessDataExtraction,
  InvoiceAnalysisResult,
  FeedbackAnalysisResult,
  BatchDocumentRequest,
  BatchDocumentResult,
};
