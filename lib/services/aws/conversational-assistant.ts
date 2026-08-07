// @ts-nocheck
/**
 * AI Conversational Assistant
 * 
 * Provides intelligent conversational interface using Claude 4.1 from AWS Bedrock
 * Supports context-aware conversations, multi-turn dialogues, and business-specific queries
 */

import { BedrockClient, BedrockRequest, BedrockResponse } from './bedrock-client';
import { AICacheManager } from './ai-cache-manager';
import { AICostTracker } from './ai-cost-tracker';
import { BaseAWSAIService } from './base-aws-ai-service';

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

export interface ConversationContext {
  conversationId: string;
  userId: string;
  companyId: string;
  messages: ConversationMessage[];
  metadata: {
    businessContext?: string;
    userRole?: string;
    currentModule?: string;
    language?: string;
  };
}

export interface AssistantRequest {
  message: string;
  conversationId?: string;
  userId: string;
  companyId: string;
  context?: {
    businessContext?: string;
    userRole?: string;
    currentModule?: string;
    language?: string;
  };
  stream?: boolean;
}

export interface AssistantResponse {
  message: string;
  conversationId: string;
  suggestions?: string[];
  actions?: AssistantAction[];
  confidence: number;
  metadata?: Record<string, any>;
}

export interface AssistantAction {
  type: 'navigate' | 'create' | 'update' | 'query' | 'report';
  label: string;
  data: Record<string, any>;
}

/**
 * AI Conversational Assistant using Claude 4.1
 */
export class ConversationalAssistant extends BaseAWSAIService {
  private bedrockClient: BedrockClient;
  private cache: AICacheManager;
  private costTracker: AICostTracker;
  private conversations: Map<string, ConversationContext>;
  private readonly maxContextMessages = 10;
  private readonly modelId = 'anthropic.claude-v4-1'; // Claude 4.1

  constructor(
    bedrockClient: BedrockClient,
    cache: AICacheManager,
    costTracker: AICostTracker
  ) {
    super({
      serviceName: 'ConversationalAssistant',
      region: process.env.AWS_REGION || 'ap-south-1',
      enableCache: true,
      enableCostTracking: true,
      enableMonitoring: true,
    });

    this.bedrockClient = bedrockClient;
    this.cache = cache;
    this.costTracker = costTracker;
    this.conversations = new Map();
  }

  /**
   * Process user message and generate assistant response
   */
  async chat(request: AssistantRequest): Promise<AssistantResponse> {
    const metrics = this.createMetrics('chat');

    try {
      // Get or create conversation context
      const context = await this.getOrCreateContext(request);

      // Add user message to context
      context.messages.push({
        role: 'user',
        content: request.message,
        timestamp: Date.now(),
      });

      // Build prompt with context
      const prompt = this.buildPrompt(context);

      // Call Bedrock with Claude 4.1
      const bedrockResponse = await this.bedrockClient.invoke({
        prompt,
        maxTokens: 2000,
        temperature: 0.7,
        topP: 0.9,
        stopSequences: ['\n\nHuman:', '\n\nUser:'],
      });

      // Parse assistant response
      const assistantMessage = bedrockResponse.text.trim();

      // Add assistant message to context
      context.messages.push({
        role: 'assistant',
        content: assistantMessage,
        timestamp: Date.now(),
      });

      // Trim context if too long
      this.trimContext(context);

      // Save context
      await this.saveContext(context);

      // Extract actions and suggestions
      const { message, actions, suggestions } = this.parseAssistantResponse(assistantMessage);

      const response: AssistantResponse = {
        message,
        conversationId: context.conversationId,
        suggestions,
        actions,
        confidence: this.calculateConfidence(bedrockResponse),
        metadata: {
          tokensUsed: bedrockResponse.usage.totalTokens,
          model: this.modelId,
        },
      };

      this.logMetrics(this.completeMetrics(metrics, true));
      return response;
    } catch (error) {
      this.logMetrics(this.completeMetrics(metrics, false, error as Error));
      throw error;
    }
  }

  /**
   * Stream chat response for real-time interaction
   */
  async *chatStream(request: AssistantRequest): AsyncGenerator<string> {
    const context = await this.getOrCreateContext(request);

    context.messages.push({
      role: 'user',
      content: request.message,
      timestamp: Date.now(),
    });

    const prompt = this.buildPrompt(context);

    let fullResponse = '';

    for await (const chunk of this.bedrockClient.invokeStream({
      prompt,
      maxTokens: 2000,
      temperature: 0.7,
      topP: 0.9,
      stopSequences: ['\n\nHuman:', '\n\nUser:'],
    })) {
      if (!chunk.isComplete && chunk.text) {
        fullResponse += chunk.text;
        yield chunk.text;
      }
    }

    // Save complete response to context
    context.messages.push({
      role: 'assistant',
      content: fullResponse,
      timestamp: Date.now(),
    });

    this.trimContext(context);
    await this.saveContext(context);
  }

  /**
   * Get conversation history
   */
  async getConversationHistory(conversationId: string): Promise<ConversationMessage[]> {
    const context = this.conversations.get(conversationId);
    if (context) {
      return context.messages;
    }

    // Try to load from cache
    const cached = await this.cache.get(`conversation:${conversationId}`);
    if (cached) {
      const context = cached as ConversationContext;
      this.conversations.set(conversationId, context);
      return context.messages;
    }

    return [];
  }

  /**
   * Clear conversation history
   */
  async clearConversation(conversationId: string): Promise<void> {
    this.conversations.delete(conversationId);
    await this.cache.delete(`conversation:${conversationId}`);
  }

  /**
   * Get or create conversation context
   */
  private async getOrCreateContext(request: AssistantRequest): Promise<ConversationContext> {
    if (request.conversationId) {
      const existing = this.conversations.get(request.conversationId);
      if (existing) {
        return existing;
      }

      // Try to load from cache
      const cached = await this.cache.get(`conversation:${request.conversationId}`);
      if (cached) {
        const context = cached as ConversationContext;
        this.conversations.set(request.conversationId, context);
        return context;
      }
    }

    // Create new context
    const conversationId = request.conversationId || this.generateConversationId();
    const context: ConversationContext = {
      conversationId,
      userId: request.userId,
      companyId: request.companyId,
      messages: [
        {
          role: 'system',
          content: this.getSystemPrompt(request.context),
          timestamp: Date.now(),
        },
      ],
      metadata: request.context || {},
    };

    this.conversations.set(conversationId, context);
    return context;
  }

  /**
   * Build prompt with conversation context
   */
  private buildPrompt(context: ConversationContext): string {
    const messages = context.messages.slice(-this.maxContextMessages);
    
    let prompt = '';
    
    for (const message of messages) {
      if (message.role === 'system') {
        prompt += `${message.content}\n\n`;
      } else if (message.role === 'user') {
        prompt += `Human: ${message.content}\n\n`;
      } else if (message.role === 'assistant') {
        prompt += `Assistant: ${message.content}\n\n`;
      }
    }

    prompt += 'Assistant:';
    
    return prompt;
  }

  /**
   * Get system prompt based on context
   */
  private getSystemPrompt(context?: AssistantRequest['context']): string {
    const language = context?.language || 'English';
    const userRole = context?.userRole || 'user';
    const currentModule = context?.currentModule || 'general';

    return `You are an intelligent ERP assistant for a comprehensive business management system. You help users with:

- Inventory management and stock tracking
- Sales orders, quotations, and invoicing
- Purchase orders and supplier management
- Financial accounting and reporting
- Manufacturing and production planning
- GST compliance and tax calculations
- Customer relationship management
- Business analytics and insights

Current Context:
- User Role: ${userRole}
- Current Module: ${currentModule}
- Language: ${language}

Guidelines:
1. Provide clear, concise, and actionable responses
2. Use business terminology appropriate for the user's role
3. Suggest specific actions when relevant (e.g., "Create Invoice", "View Report")
4. Ask clarifying questions when needed
5. Provide step-by-step guidance for complex tasks
6. Reference specific features and modules in the ERP system
7. Be proactive in suggesting related features or best practices
8. Respond in ${language} when appropriate

When suggesting actions, format them as:
[ACTION: type|label|data]

For example:
[ACTION: navigate|View Sales Dashboard|{"path": "/dashboard/sales"}]
[ACTION: create|Create New Invoice|{"type": "invoice"}]

Always be helpful, professional, and focused on solving the user's business needs.`;
  }

  /**
   * Parse assistant response to extract actions and suggestions
   */
  private parseAssistantResponse(response: string): {
    message: string;
    actions: AssistantAction[];
    suggestions: string[];
  } {
    const actions: AssistantAction[] = [];
    const suggestions: string[] = [];
    let message = response;

    // Extract actions
    const actionRegex = /\[ACTION:\s*(\w+)\|([^|]+)\|({[^}]+})\]/g;
    let match;

    while ((match = actionRegex.exec(response)) !== null) {
      try {
        const [fullMatch, type, label, dataStr] = match;
        const data = JSON.parse(dataStr);
        
        actions.push({
          type: type as AssistantAction['type'],
          label: label.trim(),
          data,
        });

        // Remove action from message
        message = message.replace(fullMatch, '').trim();
      } catch (error) {
        console.error('Failed to parse action:', error);
      }
    }

    // Extract suggestions (lines starting with "- " or "• ")
    const lines = message.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
        suggestions.push(trimmed.substring(2).trim());
      }
    }

    return { message, actions, suggestions };
  }

  /**
   * Calculate confidence score based on response
   */
  private calculateConfidence(response: BedrockResponse): number {
    // Higher confidence for complete responses
    if (response.finishReason === 'complete' || response.finishReason === 'stop') {
      return 0.9;
    }

    // Lower confidence for truncated responses
    if (response.finishReason === 'length' || response.finishReason === 'max_tokens') {
      return 0.6;
    }

    return 0.7;
  }

  /**
   * Trim context to keep only recent messages
   */
  private trimContext(context: ConversationContext): void {
    if (context.messages.length > this.maxContextMessages + 1) {
      // Keep system message and recent messages
      const systemMessage = context.messages[0];
      const recentMessages = context.messages.slice(-this.maxContextMessages);
      context.messages = [systemMessage, ...recentMessages];
    }
  }

  /**
   * Save context to cache
   */
  private async saveContext(context: ConversationContext): Promise<void> {
    const cacheKey = `conversation:${context.conversationId}`;
    await this.cache.set(cacheKey, context, 3600 * 24); // Cache for 24 hours
  }

  /**
   * Generate unique conversation ID
   */
  private generateConversationId(): string {
    return `conv_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  }

  /**
   * Get service name
   */
  getServiceName(): string {
    return 'ConversationalAssistant';
  }
}
