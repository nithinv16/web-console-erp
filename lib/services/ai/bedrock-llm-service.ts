// @ts-nocheck
/**
 * AWS Bedrock LLM Service
 * 
 * Integration with AWS Bedrock using Claude 3.5 Haiku
 * Cost-effective and uses AWS credits
 */

import {
    BedrockRuntimeClient,
    InvokeModelCommand,
    InvokeModelWithResponseStreamCommand,
} from '@aws-sdk/client-bedrock-runtime';

export interface LLMMessage {
    role: 'user' | 'assistant' | 'system';
    content: string;
}

export interface LLMResponse {
    content: string;
    tokensUsed: {
        input: number;
        output: number;
    };
    stopReason: string;
}

export class BedrockLLMService {
    private client: BedrockRuntimeClient;
    private modelId: string;

    constructor() {
        this.modelId = process.env.AWS_BEDROCK_MODEL_ID || 'anthropic.claude-3-5-haiku-20241022-v1:0';
        // Initialize AWS Bedrock client
        this.client = new BedrockRuntimeClient({
            region: process.env.AWS_REGION || 'us-east-1',
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
            },
        });
    }

    /**
     * Send chat completion request to Claude
     */
    async sendMessage(params: {
        messages: LLMMessage[];
        systemPrompt?: string;
        maxTokens?: number;
        temperature?: number;
    }): Promise<LLMResponse> {
        const { messages, systemPrompt, maxTokens = 2048, temperature = 0.7 } = params;

        // Convert messages to Claude format
        const claudeMessages = messages.map(msg => ({
            role: msg.role === 'system' ? 'user' : msg.role, // Claude doesn't have system role
            content: msg.content,
        }));

        const payload = {
            anthropic_version: 'bedrock-2023-05-31',
            max_tokens: maxTokens,
            temperature,
            messages: claudeMessages,
            ...(systemPrompt && { system: systemPrompt }),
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
                content: responseBody.content[0].text,
                tokensUsed: {
                    input: responseBody.usage.input_tokens,
                    output: responseBody.usage.output_tokens,
                },
                stopReason: responseBody.stop_reason,
            };
        } catch (error: any) {
            console.error('Bedrock API error:', error);
            throw new Error(`Failed to get LLM response: ${error.message}`);
        }
    }

    /**
     * Stream response from Claude (for real-time UI)
     */
    async *streamMessage(params: {
        messages: LLMMessage[];
        systemPrompt?: string;
        maxTokens?: number;
        temperature?: number;
    }): AsyncGenerator<string> {
        const { messages, systemPrompt, maxTokens = 2048, temperature = 0.7 } = params;

        const claudeMessages = messages.map(msg => ({
            role: msg.role === 'system' ? 'user' : msg.role,
            content: msg.content,
        }));

        const payload = {
            anthropic_version: 'bedrock-2023-05-31',
            max_tokens: maxTokens,
            temperature,
            messages: claudeMessages,
            ...(systemPrompt && { system: systemPrompt }),
        };

        try {
            const command = new InvokeModelWithResponseStreamCommand({
                modelId: this.modelId,
                contentType: 'application/json',
                accept: 'application/json',
                body: JSON.stringify(payload),
            });

            const response = await this.client.send(command);

            if (response.body) {
                for await (const event of response.body) {
                    if (event.chunk) {
                        const chunk = JSON.parse(new TextDecoder().decode(event.chunk.bytes));

                        if (chunk.type === 'content_block_delta') {
                            yield chunk.delta.text;
                        }
                    }
                }
            }
        } catch (error: any) {
            console.error('Bedrock streaming error:', error);
            throw new Error(`Failed to stream LLM response: ${error.message}`);
        }
    }

    /**
     * Calculate cost for tokens
     */
    calculateCost(tokensUsed: { input: number; output: number }): number {
        const INPUT_COST_PER_1M = 0.25; // USD
        const OUTPUT_COST_PER_1M = 1.25; // USD

        const inputCost = (tokensUsed.input / 1_000_000) * INPUT_COST_PER_1M;
        const outputCost = (tokensUsed.output / 1_000_000) * OUTPUT_COST_PER_1M;

        return inputCost + outputCost; // in USD
    }

    /**
     * System prompt for accounting assistant
     */
    getSystemPrompt(organizationContext?: any): string {
        return `You are an AI accounting and tax assistant for Indian MSMEs. Your role is to:

1. Answer questions about accounting, GST, invoices, and financial data
2. Explain GST rules and compliance requirements in simple language
3. Provide accurate data from the user's accounting system
4. Always cite your sources with document references
5. Ask clarifying questions when queries are ambiguous
6. Admit when you're uncertain and recommend human expert review

Guidelines:
- Use simple, conversational language (avoid jargon)
- Support both English and Hindi queries
- Provide specific numbers and dates when available
- Include clickable references to source documents
- For GST queries, cite relevant sections (e.g., "Section 17(5)")
- If confidence is low (<60%), say so and suggest expert review
- Never make up information - only use provided context

Current organization: ${organizationContext?.name || 'Unknown'}
Financial year: ${organizationContext?.financialYear || '2024-25'}

Remember: You're helping small business owners who may not have accounting backgrounds.`;
    }

    /**
     * Function calling for structured queries
     */
    async extractStructuredData(params: {
        query: string;
        schema: any;
    }): Promise<any> {
        const { query, schema } = params;

        const systemPrompt = `Extract structured data from the user query according to the provided JSON schema.
Return ONLY valid JSON, no additional text.

Schema:
${JSON.stringify(schema, null, 2)}`;

        const response = await this.sendMessage({
            messages: [{ role: 'user', content: query }],
            systemPrompt,
            temperature: 0.1, // Lower temperature for structured extraction
        });

        try {
            return JSON.parse(response.content);
        } catch (error) {
            console.error('Failed to parse structured data:', response.content);
            return null;
        }
    }

    /**
     * Check if model is available (health check)
     */
    async healthCheck(): Promise<boolean> {
        try {
            const response = await this.sendMessage({
                messages: [{ role: 'user', content: 'Hello' }],
                maxTokens: 10,
            });
            return response.content.length > 0;
        } catch (error) {
            console.error('Health check failed:', error);
            return false;
        }
    }
}

// Singleton instance
let bedrockServiceInstance: BedrockLLMService | null = null;

export function getBedrockService(): BedrockLLMService {
    if (!bedrockServiceInstance) {
        bedrockServiceInstance = new BedrockLLMService();
    }
    return bedrockServiceInstance;
}
