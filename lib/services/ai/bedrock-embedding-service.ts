// @ts-nocheck
/**
 * AWS Bedrock Embedding Service
 * 
 * Generate embeddings using Amazon Titan Embeddings
 * Part of AWS Bedrock - uses AWS credits
 */

import {
    BedrockRuntimeClient,
    InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';

export interface EmbeddingResult {
    embedding: number[];
    tokens: number;
}

export class BedrockEmbeddingService {
    private client: BedrockRuntimeClient;
    private modelId = 'amazon.titan-embed-text-v2:0'; // 1024 dimensions, cost-effective

    constructor() {
        this.client = new BedrockRuntimeClient({
            region: process.env.AWS_REGION || 'us-east-1',
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
            },
        });
    }

    /**
     * Generate embedding for a single text
     */
    async generateEmbedding(text: string): Promise<EmbeddingResult> {
        // Titan embeddings have max input of 8K tokens (~6K words)
        const truncatedText = text.slice(0, 25000); // ~6K words safety limit

        const payload = {
            inputText: truncatedText,
        };

        try {
            const command = new InvokeModelCommand({
                modelId: this.modelId,
                contentType: 'application/json',
                accept: 'application/json',
                body: JSON.stringify(payload),
            });

            const response = await this.client.send(command);
            const responseBody = JSON.parse(new TextDecoder().decode(response.body));

            return {
                embedding: responseBody.embedding,
                tokens: responseBody.inputTextTokenCount || 0,
            };
        } catch (error: any) {
            console.error('Bedrock embedding error:', error);
            throw new Error(`Failed to generate embedding: ${error.message}`);
        }
    }

    /**
     * Generate embeddings in batch (more efficient)
     */
    async generateBatchEmbeddings(texts: string[]): Promise<EmbeddingResult[]> {
        // Process in parallel batches of 10
        const BATCH_SIZE = 10;
        const results: EmbeddingResult[] = [];

        for (let i = 0; i < texts.length; i += BATCH_SIZE) {
            const batch = texts.slice(i, i + BATCH_SIZE);
            const batchResults = await Promise.all(
                batch.map(text => this.generateEmbedding(text))
            );
            results.push(...batchResults);

            // Small delay to avoid rate limiting
            if (i + BATCH_SIZE < texts.length) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }

        return results;
    }

    /**
     * Chunk text into smaller pieces for embedding
     */
    chunkText(params: {
        text: string;
        maxTokens?: number;
        overlap?: number;
    }): string[] {
        const { text, maxTokens = 500, overlap = 50 } = params;

        // Rough estimate: 1 token ≈ 4 characters
        const maxChars = maxTokens * 4;
        const overlapChars = overlap * 4;

        const chunks: string[] = [];
        let start = 0;

        while (start < text.length) {
            const end = Math.min(start + maxChars, text.length);
            const chunk = text.slice(start, end);

            // Try to break at sentence boundary
            if (end < text.length) {
                const lastPeriod = chunk.lastIndexOf('.');
                const lastNewline = chunk.lastIndexOf('\n');
                const breakPoint = Math.max(lastPeriod, lastNewline);

                if (breakPoint > maxChars / 2) {
                    chunks.push(chunk.slice(0, breakPoint + 1).trim());
                    start += breakPoint + 1 - overlapChars;
                    continue;
                }
            }

            chunks.push(chunk.trim());
            start = end - overlapChars;
        }

        return chunks.filter(chunk => chunk.length > 0);
    }

    /**
     * Calculate cosine similarity between two embeddings
     */
    cosineSimilarity(a: number[], b: number[]): number {
        if (a.length !== b.length) {
            throw new Error('Embeddings must have same dimension');
        }

        let dotProduct = 0;
        let normA = 0;
        let normB = 0;

        for (let i = 0; i < a.length; i++) {
            dotProduct += a[i] * b[i];
            normA += a[i] * a[i];
            normB += b[i] * b[i];
        }

        return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    /**
     * Calculate cost for embeddings
     */
    calculateCost(tokensUsed: number): number {
        const COST_PER_1M_TOKENS = 0.0001; // $0.0001 per 1M tokens (essentially free!)
        return (tokensUsed / 1_000_000) * COST_PER_1M_TOKENS;
    }
}

// Singleton instance
let embeddingServiceInstance: BedrockEmbeddingService | null = null;

export function getEmbeddingService(): BedrockEmbeddingService {
    if (!embeddingServiceInstance) {
        embeddingServiceInstance = new BedrockEmbeddingService();
    }
    return embeddingServiceInstance;
}
