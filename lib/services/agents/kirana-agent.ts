// @ts-nocheck
/**
 * Kirana AI Agent
 * 
 * An intelligent agent for kirana shops, retailers, wholesalers, and distributors.
 * Combines NLP understanding with business data services to provide:
 * - Natural language query processing (Hindi/English/Hinglish)
 * - Multi-step reasoning and actions
 * - Proactive insights and suggestions
 * - WhatsApp-based conversational interface
 * 
 * This is the "brain" that orchestrates all AI services.
 */

import { HindiNLPEngine, NLPQuery, NLPResponse, Language } from '../ai/nlp-engine';
import { BusinessIntelligenceService } from '../ai/business-intelligence';
import { InventoryIntelligence } from '../ai/inventory-intelligence';
import { customerCreditUdharService } from '../customer-credit-udhar';
import { authkeyWhatsApp } from '../whatsapp/authkey-adapter';
import { dailySummaryService } from '../whatsapp/daily-summary';
import { createClient } from '@/lib/supabase';

// Agent context for maintaining conversation state
interface AgentContext {
    userId: string;
    companyId: string;
    phoneNumber?: string;
    language: Language;
    conversationHistory: ConversationTurn[];
    lastIntent?: string;
    pendingAction?: PendingAction;
}

interface ConversationTurn {
    role: 'user' | 'agent';
    message: string;
    timestamp: Date;
    intent?: string;
    entities?: Record<string, any>;
}

interface PendingAction {
    action: string;
    params: Record<string, any>;
    confirmationMessage: string;
    onConfirm: () => Promise<AgentResponse>;
    onCancel: () => AgentResponse;
}

// Agent response
interface AgentResponse {
    message: string;
    language: Language;
    data?: any;
    actions?: AgentAction[];
    suggestions?: string[];
    requiresConfirmation?: boolean;
}

interface AgentAction {
    type: 'navigate' | 'call' | 'order' | 'remind';
    label: string;
    payload: any;
}

// Agent tool definitions (what the agent can do)
interface AgentTool {
    name: string;
    description: string;
    handler: (params: Record<string, any>, context: AgentContext) => Promise<any>;
}

/**
 * Kirana AI Agent
 */
export class KiranaAgent {
    private nlpEngine: HindiNLPEngine;
    private biService: BusinessIntelligenceService;
    private inventoryService: InventoryIntelligence;
    private contexts: Map<string, AgentContext> = new Map();
    private tools: Map<string, AgentTool> = new Map();
    private supabase = createClient();

    constructor() {
        this.nlpEngine = new HindiNLPEngine();
        this.biService = new BusinessIntelligenceService();
        this.inventoryService = new InventoryIntelligence();
        this.registerTools();
    }

    /**
     * Register all agent tools
     */
    private registerTools(): void {
        // Sales queries
        this.registerTool({
            name: 'getTodaySales',
            description: 'Get today\'s sales summary',
            handler: async (params, context) => {
                return this.getSalesSummary(context.companyId, 'today');
            }
        });

        this.registerTool({
            name: 'getYesterdaySales',
            description: 'Get yesterday\'s sales',
            handler: async (params, context) => {
                return this.getSalesSummary(context.companyId, 'yesterday');
            }
        });

        this.registerTool({
            name: 'getMonthlySales',
            description: 'Get this month\'s sales',
            handler: async (params, context) => {
                return this.getSalesSummary(context.companyId, 'month');
            }
        });

        // Customer/Credit queries
        this.registerTool({
            name: 'getCustomerBalance',
            description: 'Get balance for a specific customer',
            handler: async (params, context) => {
                return this.getCustomerCredit(params.customerName || params.customer);
            }
        });

        this.registerTool({
            name: 'getCreditAccounts',
            description: 'Get all customers with credit balance (udhar)',
            handler: async (params, context) => {
                return customerCreditUdharService.getCustomersWithCredit();
            }
        });

        this.registerTool({
            name: 'getPendingPayments',
            description: 'Get pending payment reminders',
            handler: async (params, context) => {
                return customerCreditUdharService.getPaymentReminders();
            }
        });

        // Inventory queries
        this.registerTool({
            name: 'getInventoryLevels',
            description: 'Get current stock levels',
            handler: async (params, context) => {
                return this.getStockLevels(context.companyId);
            }
        });

        this.registerTool({
            name: 'getLowStockProducts',
            description: 'Get products with low stock',
            handler: async (params, context) => {
                return this.getLowStockItems(context.companyId);
            }
        });

        this.registerTool({
            name: 'getProductPrice',
            description: 'Get price for a product',
            handler: async (params, context) => {
                return this.getProductInfo(params.product, context.companyId);
            }
        });

        // Actions
        this.registerTool({
            name: 'sendPaymentReminder',
            description: 'Send payment reminder to customer',
            handler: async (params, context) => {
                return this.sendCustomerReminder(params.customer, context);
            }
        });
    }

    /**
     * Register a tool
     */
    private registerTool(tool: AgentTool): void {
        this.tools.set(tool.name, tool);
    }

    /**
     * Process a user message
     */
    async processMessage(
        message: string,
        userId: string,
        companyId: string,
        options?: {
            phoneNumber?: string;
            language?: Language;
        }
    ): Promise<AgentResponse> {
        try {
            // Get or create context
            const context = this.getOrCreateContext(userId, companyId, options);

            // Add user message to history
            context.conversationHistory.push({
                role: 'user',
                message,
                timestamp: new Date()
            });

            // Check if this is a confirmation response
            if (context.pendingAction) {
                return this.handleConfirmation(message, context);
            }

            // Process with NLP engine
            const nlpResult = await this.nlpEngine.processQuery({
                text: message,
                language: context.language,
                userId,
                context: { companyId }
            });

            // Update context with detected language
            if (nlpResult.language) {
                context.language = nlpResult.language;
            }

            // Execute the appropriate tool based on intent
            const response = await this.executeIntent(nlpResult, context);

            // Add agent response to history
            context.conversationHistory.push({
                role: 'agent',
                message: response.message,
                timestamp: new Date(),
                intent: nlpResult.intent
            });

            return response;

        } catch (error) {
            console.error('[KiranaAgent] Error processing message:', error);
            return this.createErrorResponse(
                this.getContext(userId)?.language || 'hinglish'
            );
        }
    }

    /**
     * Execute intent by calling appropriate tools
     */
    private async executeIntent(
        nlpResult: NLPResponse,
        context: AgentContext
    ): Promise<AgentResponse> {
        const { intent, entities, action, confidence, language } = nlpResult;

        // If confidence is low, ask for clarification
        if (confidence < 0.5) {
            return this.askForClarification(language);
        }

        // Get the tool for this action
        const tool = this.tools.get(action);

        if (!tool) {
            return {
                message: this.getLocalizedMessage('unknown_action', language),
                language,
                suggestions: this.getSuggestedQueries(language)
            };
        }

        try {
            // Execute the tool
            const data = await tool.handler(entities, context);

            // Generate response based on data
            return this.generateResponse(intent, data, entities, language);

        } catch (error) {
            console.error(`[KiranaAgent] Tool ${action} failed:`, error);
            return this.createErrorResponse(language);
        }
    }

    /**
     * Generate a natural response based on data
     */
    private generateResponse(
        intent: string,
        data: any,
        entities: Record<string, any>,
        language: Language
    ): AgentResponse {
        switch (intent) {
            case 'today_sales':
            case 'monthly_sales':
                return this.formatSalesResponse(data, intent, language);

            case 'customer_balance':
                return this.formatCustomerBalanceResponse(data, entities.customer, language);

            case 'check_credit':
                return this.formatCreditListResponse(data, language);

            case 'check_inventory':
            case 'low_stock':
                return this.formatInventoryResponse(data, intent, language);

            case 'product_price':
                return this.formatPriceResponse(data, entities.product, language);

            default:
                return {
                    message: data?.message || this.getLocalizedMessage('action_complete', language),
                    language,
                    data
                };
        }
    }

    /**
     * Format sales response
     */
    private formatSalesResponse(data: any, intent: string, language: Language): AgentResponse {
        const { totalSales, totalTransactions, comparison } = data;

        const messages: Record<Language, string> = {
            hi: intent === 'today_sales'
                ? `आज की बिक्री: ₹${this.formatNumber(totalSales)}\n` +
                `कुल बिल: ${totalTransactions}\n` +
                (comparison ? `कल से ${comparison > 0 ? '📈' : '📉'} ${Math.abs(comparison)}%` : '')
                : `इस महीने की बिक्री: ₹${this.formatNumber(totalSales)}\n` +
                `कुल बिल: ${totalTransactions}`,

            en: intent === 'today_sales'
                ? `Today's sales: ₹${this.formatNumber(totalSales)}\n` +
                `Total bills: ${totalTransactions}\n` +
                (comparison ? `${comparison > 0 ? '📈 Up' : '📉 Down'} ${Math.abs(comparison)}% from yesterday` : '')
                : `This month's sales: ₹${this.formatNumber(totalSales)}\n` +
                `Total bills: ${totalTransactions}`,

            hinglish: intent === 'today_sales'
                ? `Aaj ki sale: ₹${this.formatNumber(totalSales)}\n` +
                `Total bills: ${totalTransactions}\n` +
                (comparison ? `Kal se ${comparison > 0 ? '📈' : '📉'} ${Math.abs(comparison)}%` : '')
                : `Is mahine ki sale: ₹${this.formatNumber(totalSales)}\n` +
                `Total bills: ${totalTransactions}`
        };

        return {
            message: messages[language],
            language,
            data,
            suggestions: [
                language === 'hi' ? 'कल की बिक्री दिखाओ' : 'Show yesterday sales',
                language === 'hi' ? 'टॉप प्रोडक्ट्स दिखाओ' : 'Show top products'
            ]
        };
    }

    /**
     * Format customer balance response
     */
    private formatCustomerBalanceResponse(
        data: any,
        customerName: string,
        language: Language
    ): AgentResponse {
        if (!data) {
            const notFound: Record<Language, string> = {
                hi: `${customerName} नहीं मिला`,
                en: `Customer ${customerName} not found`,
                hinglish: `${customerName} nahi mila`
            };
            return { message: notFound[language], language };
        }

        const { balance, lastPaymentDate, daysPastDue } = data;

        const messages: Record<Language, string> = {
            hi: `${customerName} का बाकी: ₹${this.formatNumber(balance)}\n` +
                (lastPaymentDate ? `आखिरी पेमेंट: ${lastPaymentDate}` : '') +
                (daysPastDue > 0 ? `\n⚠️ ${daysPastDue} दिन से ज़्यादा पुराना` : ''),

            en: `${customerName}'s balance: ₹${this.formatNumber(balance)}\n` +
                (lastPaymentDate ? `Last payment: ${lastPaymentDate}` : '') +
                (daysPastDue > 0 ? `\n⚠️ ${daysPastDue} days overdue` : ''),

            hinglish: `${customerName} ka balance: ₹${this.formatNumber(balance)}\n` +
                (lastPaymentDate ? `Last payment: ${lastPaymentDate}` : '') +
                (daysPastDue > 0 ? `\n⚠️ ${daysPastDue} din se zyada purana` : '')
        };

        return {
            message: messages[language],
            language,
            data,
            actions: balance > 0 ? [
                {
                    type: 'remind',
                    label: language === 'hi' ? 'याद दिलाएं' : 'Send Reminder',
                    payload: { customerId: data.customerId }
                }
            ] : []
        };
    }

    /**
     * Format credit list response
     */
    private formatCreditListResponse(data: any[], language: Language): AgentResponse {
        if (!data || data.length === 0) {
            const noCredit: Record<Language, string> = {
                hi: 'कोई उधार नहीं है! 🎉',
                en: 'No credit accounts! 🎉',
                hinglish: 'Koi udhar nahi hai! 🎉'
            };
            return { message: noCredit[language], language };
        }

        const total = data.reduce((sum, c) => sum + (c.balance || 0), 0);
        const topCustomers = data.slice(0, 5);

        const header: Record<Language, string> = {
            hi: `कुल उधार: ₹${this.formatNumber(total)}\n\nटॉप 5:\n`,
            en: `Total credit: ₹${this.formatNumber(total)}\n\nTop 5:\n`,
            hinglish: `Total udhar: ₹${this.formatNumber(total)}\n\nTop 5:\n`
        };

        const list = topCustomers.map((c, i) =>
            `${i + 1}. ${c.customerName}: ₹${this.formatNumber(c.balance)}`
        ).join('\n');

        return {
            message: header[language] + list,
            language,
            data: { total, customers: data }
        };
    }

    /**
     * Format inventory response
     */
    private formatInventoryResponse(data: any, intent: string, language: Language): AgentResponse {
        if (intent === 'low_stock') {
            if (!data || data.length === 0) {
                const noLowStock: Record<Language, string> = {
                    hi: 'कोई कम स्टॉक नहीं है! ✅',
                    en: 'No low stock items! ✅',
                    hinglish: 'Koi low stock nahi hai! ✅'
                };
                return { message: noLowStock[language], language };
            }

            const header: Record<Language, string> = {
                hi: `⚠️ ${data.length} प्रोडक्ट्स का स्टॉक कम है:\n\n`,
                en: `⚠️ ${data.length} products have low stock:\n\n`,
                hinglish: `⚠️ ${data.length} products ka stock kam hai:\n\n`
            };

            const list = data.slice(0, 5).map((item: any) =>
                `• ${item.name}: ${item.currentStock} ${item.unit || 'units'} left`
            ).join('\n');

            return {
                message: header[language] + list,
                language,
                data
            };
        }

        // General inventory
        return {
            message: this.getLocalizedMessage('inventory_summary', language),
            language,
            data
        };
    }

    /**
     * Format price response
     */
    private formatPriceResponse(data: any, productName: string, language: Language): AgentResponse {
        if (!data) {
            const notFound: Record<Language, string> = {
                hi: `${productName} नहीं मिला`,
                en: `Product ${productName} not found`,
                hinglish: `${productName} nahi mila`
            };
            return { message: notFound[language], language };
        }

        const messages: Record<Language, string> = {
            hi: `${data.name}: ₹${this.formatNumber(data.price)}\n` +
                `स्टॉक: ${data.stock} ${data.unit}`,
            en: `${data.name}: ₹${this.formatNumber(data.price)}\n` +
                `Stock: ${data.stock} ${data.unit}`,
            hinglish: `${data.name}: ₹${this.formatNumber(data.price)}\n` +
                `Stock: ${data.stock} ${data.unit}`
        };

        return {
            message: messages[language],
            language,
            data
        };
    }

    /**
     * Handle confirmation responses
     */
    private handleConfirmation(message: string, context: AgentContext): AgentResponse {
        const lower = message.toLowerCase();
        const isConfirmation = /^(yes|y|ha|haa|haan|ok|confirm|theek|thik)$/i.test(lower);
        const isCancellation = /^(no|n|nahi|cancel|nai)$/i.test(lower);

        if (context.pendingAction) {
            if (isConfirmation) {
                const action = context.pendingAction;
                context.pendingAction = undefined;
                return action.onConfirm() as any;
            } else if (isCancellation) {
                const action = context.pendingAction;
                context.pendingAction = undefined;
                return action.onCancel();
            }
        }

        // Not a clear confirmation/cancellation
        return {
            message: this.getLocalizedMessage('confirm_unclear', context.language),
            language: context.language,
            requiresConfirmation: true
        };
    }

    /**
     * Ask for clarification
     */
    private askForClarification(language: Language): AgentResponse {
        const messages: Record<Language, string> = {
            hi: 'माफ़ कीजिए, समझ नहीं आया। कृपया फिर से बताएं।',
            en: 'Sorry, I didn\'t understand. Could you please rephrase?',
            hinglish: 'Sorry, samajh nahi aaya. Please phir se batao?'
        };

        return {
            message: messages[language],
            language,
            suggestions: this.getSuggestedQueries(language)
        };
    }

    /**
     * Get suggested queries
     */
    private getSuggestedQueries(language: Language): string[] {
        const suggestions: Record<Language, string[]> = {
            hi: [
                'आज की बिक्री दिखाओ',
                'कम स्टॉक दिखाओ',
                'उधार लिस्ट दिखाओ'
            ],
            en: [
                'Show today\'s sales',
                'Show low stock',
                'Show credit list'
            ],
            hinglish: [
                'Aaj ki sale dikhao',
                'Low stock dikhao',
                'Udhar list dikhao'
            ]
        };
        return suggestions[language];
    }

    /**
     * Create error response
     */
    private createErrorResponse(language: Language): AgentResponse {
        const messages: Record<Language, string> = {
            hi: 'कुछ गलत हुआ। कृपया फिर से कोशिश करें।',
            en: 'Something went wrong. Please try again.',
            hinglish: 'Kuch galat ho gaya. Please phir se try karo.'
        };
        return { message: messages[language], language };
    }

    /**
     * Get localized message
     */
    private getLocalizedMessage(key: string, language: Language): string {
        const messages: Record<string, Record<Language, string>> = {
            unknown_action: {
                hi: 'यह काम मैं नहीं कर सकता। कुछ और पूछें?',
                en: 'I cannot do that. Can I help with something else?',
                hinglish: 'Yeh kaam main nahi kar sakta. Kuch aur pucho?'
            },
            action_complete: {
                hi: 'हो गया!',
                en: 'Done!',
                hinglish: 'Ho gaya!'
            },
            confirm_unclear: {
                hi: 'हाँ या ना में जवाब दें',
                en: 'Please say yes or no',
                hinglish: 'Haan ya na mein jawab do'
            },
            inventory_summary: {
                hi: 'यहाँ आपका स्टॉक है',
                en: 'Here is your inventory',
                hinglish: 'Yaha hai aapka stock'
            }
        };
        return messages[key]?.[language] || messages[key]?.['en'] || '';
    }

    // ============================================================================
    // Data Fetching Methods
    // ============================================================================

    private async getSalesSummary(companyId: string, period: 'today' | 'yesterday' | 'month') {
        try {
            const now = new Date();
            let startDate: Date, endDate: Date;

            if (period === 'today') {
                startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            } else if (period === 'yesterday') {
                startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
                endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            } else {
                startDate = new Date(now.getFullYear(), now.getMonth(), 1);
                endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            }

            const { data, error } = await this.supabase
                .from('invoices')
                .select('total_amount')
                .eq('company_id', companyId)
                .gte('created_at', startDate.toISOString())
                .lt('created_at', endDate.toISOString());

            if (error) throw error;

            const totalSales = (data as any[] || []).reduce((sum, inv) => sum + (inv.total_amount || 0), 0) || 0;
            const totalTransactions = (data as any[] || []).length || 0;

            return { totalSales, totalTransactions };
        } catch (error) {
            console.error('[KiranaAgent] Error fetching sales:', error);
            return { totalSales: 0, totalTransactions: 0 };
        }
    }

    private async getCustomerCredit(customerName: string) {
        try {
            const { data, error } = await this.supabase
                .from('customers')
                .select('id, name, credit_balance, last_payment_date')
                .ilike('name', `%${customerName}%`)
                .limit(1)
                .single();

            if (error || !data) return null;

            const customer = data as any;
            return {
                customerId: customer.id,
                customerName: customer.name,
                balance: customer.credit_balance || 0,
                lastPaymentDate: customer.last_payment_date,
                daysPastDue: 0
            };
        } catch (error) {
            console.error('[KiranaAgent] Error fetching customer:', error);
            return null;
        }
    }

    private async getStockLevels(companyId: string) {
        try {
            const { data, error } = await this.supabase
                .from('products')
                .select('id, name, current_stock, unit, reorder_point')
                .eq('company_id', companyId)
                .order('current_stock', { ascending: true })
                .limit(20);

            return data || [];
        } catch (error) {
            console.error('[KiranaAgent] Error fetching stock:', error);
            return [];
        }
    }

    private async getLowStockItems(companyId: string) {
        try {
            const { data, error } = await this.supabase
                .from('products')
                .select('id, name, current_stock, unit, reorder_point')
                .eq('company_id', companyId)
                .lt('current_stock', this.supabase.rpc('reorder_point_or_10'))
                .order('current_stock', { ascending: true });

            // Fallback: just get products with low stock
            const { data: fallbackData } = await this.supabase
                .from('products')
                .select('id, name, current_stock, unit, reorder_point')
                .eq('company_id', companyId)
                .lt('current_stock', 10)
                .order('current_stock', { ascending: true });

            return fallbackData || [];
        } catch (error) {
            console.error('[KiranaAgent] Error fetching low stock:', error);
            return [];
        }
    }

    private async getProductInfo(productName: string, companyId: string) {
        try {
            const { data, error } = await this.supabase
                .from('products')
                .select('id, name, selling_price, current_stock, unit')
                .eq('company_id', companyId)
                .ilike('name', `%${productName}%`)
                .limit(1)
                .single();

            if (error || !data) return null;

            const product = data as any;
            return {
                id: product.id,
                name: product.name,
                price: product.selling_price,
                stock: product.current_stock,
                unit: product.unit
            };
        } catch (error) {
            console.error('[KiranaAgent] Error fetching product:', error);
            return null;
        }
    }

    private async sendCustomerReminder(customerId: string, context: AgentContext) {
        try {
            await customerCreditUdharService.sendPaymentReminder(customerId);
            return {
                message: context.language === 'hi'
                    ? 'याद दिलाने का मैसेज भेज दिया!'
                    : 'Reminder sent!'
            };
        } catch (error) {
            console.error('[KiranaAgent] Error sending reminder:', error);
            throw error;
        }
    }

    // ============================================================================
    // Context Management
    // ============================================================================

    private getOrCreateContext(
        userId: string,
        companyId: string,
        options?: { phoneNumber?: string; language?: Language }
    ): AgentContext {
        let context = this.contexts.get(userId);

        if (!context) {
            context = {
                userId,
                companyId,
                phoneNumber: options?.phoneNumber,
                language: options?.language || 'hinglish',
                conversationHistory: []
            };
            this.contexts.set(userId, context);
        }

        return context;
    }

    private getContext(userId: string): AgentContext | undefined {
        return this.contexts.get(userId);
    }

    private formatNumber(num: number): string {
        return new Intl.NumberFormat('en-IN').format(num);
    }

    /**
     * Process WhatsApp message and send response
     */
    async processWhatsAppMessage(
        phoneNumber: string,
        message: string,
        companyId: string
    ): Promise<void> {
        try {
            // Import conversation service dynamically to avoid circular deps
            const { whatsappConversations } = await import('../whatsapp/whatsapp-conversations');

            // Get or create conversation context from database
            const conversation = await whatsappConversations.getOrCreateConversation(phoneNumber, {
                companyId,
                languagePreference: 'hinglish'
            });

            // Log incoming message
            await whatsappConversations.logMessage({
                phoneNumber,
                direction: 'inbound',
                messageType: 'text',
                content: message,
                relatedUserId: conversation.userId,
                status: 'processed'
            });

            // Update conversation with incoming message
            await whatsappConversations.updateConversation(phoneNumber, message, 'inbound');

            // Use phone number as user ID for WhatsApp
            const userId = conversation.userId || `wa_${phoneNumber}`;

            // Process message with AI
            const response = await this.processMessage(message, userId, companyId, {
                phoneNumber,
                language: (conversation.languagePreference as any) || 'hinglish'
            });

            // Update conversation context with AI response
            await whatsappConversations.updateContext(phoneNumber, {
                lastIntent: response.data?.intent,
                lastSalesQuery: response.data?.salesData,
                lastCreditQuery: response.data?.creditData
            });

            // Log outgoing AI response
            await whatsappConversations.logMessage({
                phoneNumber,
                direction: 'outbound',
                messageType: 'ai_response',
                content: response.message,
                relatedUserId: conversation.userId,
                aiIntent: response.data?.intent,
                aiResponse: response.message,
                language: response.language,
                status: 'pending'
            });

            // Send response via WhatsApp
            await authkeyWhatsApp.sendTextMessage(phoneNumber, response.message);

            // Update conversation with outgoing message
            await whatsappConversations.updateConversation(phoneNumber, response.message, 'outbound');

        } catch (error) {
            console.error('[KiranaAgent] WhatsApp processing error:', error);
        }
    }
}

// Export singleton
export const kiranaAgent = new KiranaAgent();
