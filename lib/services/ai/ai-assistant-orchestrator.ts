// @ts-nocheck
/**
 * Comprehensive AI Assistant Orchestrator
 * 
 * Combines RAG, conversation management, and query processing
 */

import { RAGService } from './rag-service';
import { ConversationManager } from './conversation-manager';
import { getBedrockService } from './bedrock-llm-service';
import { createClient } from '@/lib/supabase/server';

export interface AssistantResponse {
    answer: string;
    citations: any[];
    confidence: number;
    shouldEscalate: boolean;
    escalationReason?: string;
}

export class AIAssistantOrchestrator {
    /**
     * Process user query and generate response
     */
    static async processQuery(params: {
        organizationId: string;
        userId: string;
        query: string;
        sessionId?: string;
    }): Promise<AssistantResponse> {
        // Get or create session
        const sessionId = params.sessionId || await ConversationManager.getOrCreateActiveSession({
            organizationId: params.organizationId,
            userId: params.userId,
        });

        // Add user message
        await ConversationManager.addMessage({
            sessionId,
            role: 'user',
            content: params.query,
        });

        // Get conversation context
        const context = await ConversationManager.getContext(sessionId);

        // Generate answer with RAG
        const { answer, citations, confidence } = await RAGService.generateAnswer({
            organizationId: params.organizationId,
            query: params.query,
            conversationContext: context,
        });

        // Determine if escalation needed
        const shouldEscalate = confidence < 60;
        const escalationReason = shouldEscalate
            ? 'Low confidence - recommend human expert review'
            : undefined;

        // Add assistant message
        await ConversationManager.addMessage({
            sessionId,
            role: 'assistant',
            content: answer,
            confidenceScore: confidence,
            citations,
        });

        // Log escalation if needed
        if (shouldEscalate) {
            await this.logEscalation({
                organizationId: params.organizationId,
                query: params.query,
                answer,
                confidence,
            });
        }

        return {
            answer,
            citations,
            confidence,
            shouldEscalate,
            escalationReason,
        };
    }

    /**
     * Log low-confidence query for escalation
     */
    private static async logEscalation(params: {
        organizationId: string;
        query: string;
        answer: string;
        confidence: number;
    }): Promise<void> {
        const supabase = await createClient();

        await supabase.from('confidence_escalations').insert({
            organization_id: params.organizationId,
            query: params.query,
            assistant_response: params.answer,
            confidence_score: params.confidence,
            escalation_reason: 'Low confidence score',
            status: 'pending',
        });
    }

    /**
     * Index invoices for RAG
     */
    static async indexInvoices(organizationId: string): Promise<number> {
        const supabase = await createClient();

        const { data: invoices } = await supabase
            .from('sales_invoices')
            .select('id, invoice_number, invoice_date, customer_id, grand_total, customers(name, gstin)')
            .eq('organization_id', organizationId)
            .limit(100);

        if (!invoices) return 0;

        let indexed = 0;

        for (const invoice of invoices) {
            const content = `Invoice ${invoice.invoice_number} dated ${invoice.invoice_date}
Customer: ${(invoice as any).customers?.name}
GSTIN: ${(invoice as any).customers?.gstin || 'N/A'}
Amount: ₹${invoice.grand_total}`;

            await RAGService.indexDocument({
                organizationId,
                documentId: invoice.id,
                documentType: 'invoice',
                content,
                metadata: {
                    invoice_number: invoice.invoice_number,
                    date: invoice.invoice_date,
                    amount: invoice.grand_total,
                },
            });

            indexed++;
        }

        return indexed;
    }

    /**
     * Index GST knowledge base
     */
    static async indexGSTKnowledge(organizationId: string): Promise<number> {
        const supabase = await createClient();

        const { data: knowledge } = await supabase
            .from('gst_knowledge_base')
            .select('*')
            .limit(50);

        if (!knowledge) return 0;

        let indexed = 0;

        for (const item of knowledge) {
            const content = `${item.title}
Section: ${item.section_reference}
${item.description}
Simplified: ${item.simplified_explanation}`;

            await RAGService.indexDocument({
                organizationId,
                documentId: item.id,
                documentType: 'gst_circular',
                content,
                metadata: {
                    topic: item.topic,
                    section: item.section_reference,
                },
            });

            indexed++;
        }

        return indexed;
    }
}
