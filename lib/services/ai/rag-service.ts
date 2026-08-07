// @ts-nocheck
/**
 * RAG (Retrieval-Augmented Generation) Service
 * 
 * Semantic search using pgvector for document retrieval
 */

import { createClient } from '@/lib/supabase/server';
import { getEmbeddingService } from './bedrock-embedding-service';
import { getBedrockService } from './bedrock-llm-service';

export interface RAGContext {
    documentId: string;
    documentType: string;
    contentChunk: string;
    relevanceScore: number;
    metadata: any;
}

export class RAGService {
    /**
     * Search documents using semantic similarity
     */
    static async searchDocuments(params: {
        organizationId: string;
        query: string;
        documentTypes?: string[];
        limit?: number;
    }): Promise<RAGContext[]> {
        const supabase = await createClient();
        const embeddingService = getEmbeddingService();

        // Generate query embedding
        const { embedding } = await embeddingService.generateEmbedding(params.query);

        // Convert to pgvector format
        const embeddingVector = `[${embedding.join(',')}]`;

        // Semantic search using cosine similarity
        let query = supabase.rpc('search_document_embeddings', {
            query_embedding: embeddingVector,
            match_threshold: 0.7,
            match_count: params.limit || 5,
            org_id: params.organizationId,
        });

        if (params.documentTypes && params.documentTypes.length > 0) {
            query = query.in('document_type', params.documentTypes);
        }

        const { data, error } = await query;

        if (error) {
            console.error('RAG search error:', error);
            return [];
        }

        return (data || []).map((doc: any) => ({
            documentId: doc.document_id,
            documentType: doc.document_type,
            contentChunk: doc.content_chunk,
            relevanceScore: doc.similarity,
            metadata: doc.metadata,
        }));
    }

    /**
     * Generate answer with RAG
     */
    static async generateAnswer(params: {
        organizationId: string;
        query: string;
        conversationContext?: any[];
    }): Promise<{
        answer: string;
        citations: RAGContext[];
        confidence: number;
    }> {
        const llmService = getBedrockService();

        // Retrieve relevant documents
        const citations = await this.searchDocuments({
            organizationId: params.organizationId,
            query: params.query,
            limit: 5,
        });

        // Build context from retrieved documents
        const context = citations
            .map((doc, idx) => `[${idx + 1}] ${doc.contentChunk}`)
            .join('\n\n');

        // Build system prompt with context
        const systemPrompt = `You are an AI accounting assistant for Indian MSMEs.

Use the following context to answer the user's question. If the context doesn't contain relevant information, say so honestly.

Context:
${context}

Guidelines:
- Cite sources using [number] format
- Be concise and specific
- If unsure, admit it
- Use simple language`;

        // Generate answer
        const messages = [
            ...(params.conversationContext || []),
            { role: 'user' as const, content: params.query },
        ];

        const response = await llmService.sendMessage({
            messages,
            systemPrompt,
            temperature: 0.3, // Lower for factual answers
        });

        // Calculate confidence based on citations
        const confidence = this.calculateConfidence(citations, response.content);

        return {
            answer: response.content,
            citations,
            confidence,
        };
    }

    /**
     * Index document for RAG
     */
    static async indexDocument(params: {
        organizationId: string;
        documentId: string;
        documentType: string;
        content: string;
        metadata?: any;
    }): Promise<number> {
        const supabase = await createClient();
        const embeddingService = getEmbeddingService();

        // Chunk the document
        const chunks = embeddingService.chunkText({
            text: params.content,
            maxTokens: 500,
            overlap: 50,
        });

        // Generate embeddings for each chunk
        const embeddings = await embeddingService.generateBatchEmbeddings(chunks);

        // Store in database
        const records = chunks.map((chunk, idx) => ({
            organization_id: params.organizationId,
            document_id: params.documentId,
            document_type: params.documentType,
            content_chunk: chunk,
            chunk_index: idx,
            embedding: `[${embeddings[idx].embedding.join(',')}]`,
            metadata: params.metadata,
        }));

        const { error } = await supabase.from('document_embeddings').insert(records);

        if (error) throw error;

        return chunks.length;
    }

    /**
     * Calculate answer confidence
     */
    private static calculateConfidence(citations: RAGContext[], answer: string): number {
        if (citations.length === 0) return 30; // Low confidence without sources

        const avgRelevance = citations.reduce((sum, c) => sum + c.relevanceScore, 0) / citations.length;

        // Check if answer contains citations
        const hasCitations = /\[\d+\]/.test(answer);
        const citationBonus = hasCitations ? 20 : 0;

        // Calculate confidence (0-100)
        return Math.min(100, avgRelevance * 50 + citationBonus + 30);
    }
}

// Create pgvector search function (run this in SQL)
export const PGVECTOR_SEARCH_FUNCTION = `
CREATE OR REPLACE FUNCTION search_document_embeddings(
  query_embedding vector(1024),
  match_threshold float,
  match_count int,
  org_id uuid
)
RETURNS TABLE (
  document_id uuid,
  document_type text,
  content_chunk text,
  metadata jsonb,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    document_id,
    document_type,
    content_chunk,
    metadata,
    1 - (embedding <=> query_embedding) AS similarity
  FROM document_embeddings
  WHERE organization_id = org_id
    AND 1 - (embedding <=> query_embedding) > match_threshold
  ORDER BY embedding <=> query_embedding
  LIMIT match_count;
$$;
`;
