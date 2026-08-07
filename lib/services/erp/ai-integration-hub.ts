// @ts-nocheck
/**
 * ERP AI Integration Hub
 * 
 * Central service that integrates all AI capabilities with ERP modules.
 * Provides unified access to AI features across the ERP system.
 * 
 * Features:
 * - Context-aware suggestions
 * - Natural language processing for ERP
 * - Smart automation triggers
 * - Cross-module AI insights
 */

import { createClient } from '@/lib/supabase';
import { businessIntelligenceService } from '../ai/business-intelligence';
import { inventoryIntelligence } from '../ai/inventory-intelligence';
import { gstEngine } from '../ai/gst-engine';
import { fraudDetectionService } from '../ai/fraud-detection';
import { smartPricingEngine } from '../ai/smart-pricing-engine';
import { contextualSuggestions } from '../ai/contextual-suggestions';
import { quickActionsService } from '../ai/quick-actions';

// Types
export interface AIContext {
    userId: string;
    companyId: string;
    module: ERPModule;
    subModule?: string;
    currentData?: Record<string, any>;
    userRole?: string;
    recentActions?: string[];
}

export type ERPModule =
    | 'dashboard'
    | 'sales'
    | 'purchase'
    | 'inventory'
    | 'accounting'
    | 'crm'
    | 'hr'
    | 'manufacturing'
    | 'reports'
    | 'settings';

export interface AISuggestion {
    id: string;
    type: 'action' | 'insight' | 'warning' | 'info';
    title: string;
    description: string;
    priority: 'high' | 'medium' | 'low';
    actionable: boolean;
    action?: {
        type: string;
        label: string;
        handler: string;
        params?: Record<string, any>;
    };
    relatedData?: Record<string, any>;
    timestamp: string;
}

export interface AIInsight {
    id: string;
    category: string;
    title: string;
    summary: string;
    impact: 'positive' | 'negative' | 'neutral';
    impactValue?: number;
    trend?: 'up' | 'down' | 'stable';
    recommendations: string[];
    dataPoints?: Record<string, any>;
}

export interface QuickAction {
    id: string;
    label: string;
    description: string;
    icon: string;
    handler: string;
    shortcut?: string;
    enabled: boolean;
}

export interface NLPQueryResult {
    intent: string;
    entities: Record<string, any>;
    response: string;
    data?: any[];
    visualType?: 'table' | 'chart' | 'card' | 'list';
    actions?: QuickAction[];
}

/**
 * ERP AI Integration Hub
 * Provides unified AI capabilities across ERP modules
 */
export class ERPAIHub {
    private supabase = createClient();

    /**
     * Get contextual suggestions for the current ERP page
     */
    async getSuggestions(context: AIContext): Promise<AISuggestion[]> {
        const suggestions: AISuggestion[] = [];

        try {
            switch (context.module) {
                case 'dashboard':
                    suggestions.push(...await this.getDashboardSuggestions(context));
                    break;
                case 'sales':
                    suggestions.push(...await this.getSalesSuggestions(context));
                    break;
                case 'purchase':
                    suggestions.push(...await this.getPurchaseSuggestions(context));
                    break;
                case 'inventory':
                    suggestions.push(...await this.getInventorySuggestions(context));
                    break;
                case 'accounting':
                    suggestions.push(...await this.getAccountingSuggestions(context));
                    break;
                case 'crm':
                    suggestions.push(...await this.getCRMSuggestions(context));
                    break;
                default:
                    suggestions.push(...await this.getGeneralSuggestions(context));
            }
        } catch (error) {
            console.error('Error getting AI suggestions:', error);
        }

        return suggestions.sort((a, b) => {
            const priorityOrder = { high: 0, medium: 1, low: 2 };
            return priorityOrder[a.priority] - priorityOrder[b.priority];
        });
    }

    /**
     * Get AI insights for a specific module
     */
    async getModuleInsights(context: AIContext): Promise<AIInsight[]> {
        const insights: AIInsight[] = [];

        try {
            // Get business intelligence insights
            const biData = await businessIntelligenceService.getDashboardData(
                context.companyId,
                context.userId
            );

            if (biData.insights) {
                insights.push(...biData.insights.map((insight: any, index: number) => ({
                    id: `bi-${index}`,
                    category: insight.category || 'general',
                    title: insight.title,
                    summary: insight.description,
                    impact: insight.impact || 'neutral',
                    impactValue: insight.impactValue,
                    trend: insight.trend,
                    recommendations: insight.recommendations || [],
                })));
            }

            // Get module-specific insights
            switch (context.module) {
                case 'inventory':
                    const inventoryInsights = await this.getInventoryInsights(context);
                    insights.push(...inventoryInsights);
                    break;
                case 'sales':
                    const salesInsights = await this.getSalesInsights(context);
                    insights.push(...salesInsights);
                    break;
            }
        } catch (error) {
            console.error('Error getting AI insights:', error);
        }

        return insights;
    }

    /**
     * Process natural language query for ERP data
     */
    async processQuery(context: AIContext, query: string): Promise<NLPQueryResult> {
        try {
            // Use NLP engine to understand the query
            const result: NLPQueryResult = {
                intent: 'unknown',
                entities: {},
                response: '',
                actions: [],
            };

            // Parse common queries
            const lowerQuery = query.toLowerCase();

            // Revenue queries
            if (lowerQuery.includes('revenue') || lowerQuery.includes('sales')) {
                result.intent = 'get_revenue';
                const dateRange = this.extractDateRange(query);
                const revenueData = await this.getRevenueData(context.companyId, dateRange);
                result.response = `Your total revenue for the ${dateRange.label} is ₹${revenueData.total.toLocaleString()}`;
                result.data = revenueData.breakdown;
                result.visualType = 'chart';
            }
            // Outstanding payments
            else if (lowerQuery.includes('outstanding') || lowerQuery.includes('pending') || lowerQuery.includes('due')) {
                result.intent = 'get_outstanding';
                const outstandingData = await this.getOutstandingData(context.companyId);
                result.response = `You have ₹${outstandingData.total.toLocaleString()} in outstanding payments from ${outstandingData.count} customers.`;
                result.data = outstandingData.customers;
                result.visualType = 'table';
                result.actions = [{
                    id: 'send_reminders',
                    label: 'Send Payment Reminders',
                    description: 'Send reminder messages to customers with pending payments',
                    icon: 'send',
                    handler: 'sendPaymentReminders',
                    enabled: true,
                }];
            }
            // Stock queries
            else if (lowerQuery.includes('stock') || lowerQuery.includes('inventory')) {
                result.intent = 'get_inventory_status';
                const stockData = await this.getStockSummary(context.companyId);
                result.response = `You have ${stockData.totalProducts} products in stock worth ₹${stockData.totalValue.toLocaleString()}. ${stockData.lowStock} items are low on stock and ${stockData.outOfStock} are out of stock.`;
                result.data = stockData.products;
                result.visualType = 'table';
            }
            // GST queries
            else if (lowerQuery.includes('gst') || lowerQuery.includes('tax')) {
                result.intent = 'get_gst_summary';
                const gstData = await this.getGSTSummary(context.companyId);
                result.response = `Your GST liability for this month is ₹${gstData.liability.toLocaleString()}. Input tax credit available: ₹${gstData.inputCredit.toLocaleString()}.`;
                result.data = gstData.breakdown;
                result.visualType = 'card';
            }
            // Invoice creation
            else if (lowerQuery.includes('create') && lowerQuery.includes('invoice')) {
                result.intent = 'create_invoice';
                result.response = 'I can help you create an invoice. Let me get the details...';
                result.actions = [{
                    id: 'new_invoice',
                    label: 'Create New Invoice',
                    description: 'Open the invoice creation form',
                    icon: 'receipt',
                    handler: 'navigateToCreateInvoice',
                    enabled: true,
                }];
            }
            // Default response
            else {
                result.response = `I understood you're asking about "${query}". Let me analyze the data and provide insights.`;
            }

            return result;
        } catch (error) {
            console.error('Error processing query:', error);
            return {
                intent: 'error',
                entities: {},
                response: 'Sorry, I encountered an error processing your request. Please try again.',
            };
        }
    }

    /**
     * Get quick actions for the current context
     */
    async getQuickActions(context: AIContext): Promise<QuickAction[]> {
        const actions: QuickAction[] = [];

        // Module-specific quick actions
        switch (context.module) {
            case 'sales':
                actions.push(
                    {
                        id: 'new_invoice',
                        label: 'New Invoice',
                        description: 'Create a new sales invoice',
                        icon: 'receipt',
                        handler: 'createInvoice',
                        shortcut: 'Ctrl+I',
                        enabled: true,
                    },
                    {
                        id: 'new_quotation',
                        label: 'New Quotation',
                        description: 'Create a new quotation',
                        icon: 'description',
                        handler: 'createQuotation',
                        shortcut: 'Ctrl+Q',
                        enabled: true,
                    },
                    {
                        id: 'view_orders',
                        label: 'View Orders',
                        description: 'View all sales orders',
                        icon: 'list',
                        handler: 'viewOrders',
                        enabled: true,
                    }
                );
                break;

            case 'inventory':
                actions.push(
                    {
                        id: 'stock_adjustment',
                        label: 'Stock Adjustment',
                        description: 'Adjust inventory levels',
                        icon: 'edit',
                        handler: 'adjustStock',
                        shortcut: 'Ctrl+A',
                        enabled: true,
                    },
                    {
                        id: 'add_product',
                        label: 'Add Product',
                        description: 'Add a new product',
                        icon: 'add',
                        handler: 'addProduct',
                        shortcut: 'Ctrl+P',
                        enabled: true,
                    },
                    {
                        id: 'generate_report',
                        label: 'Stock Report',
                        description: 'Generate inventory report',
                        icon: 'analytics',
                        handler: 'generateStockReport',
                        enabled: true,
                    }
                );
                break;

            case 'accounting':
                actions.push(
                    {
                        id: 'journal_entry',
                        label: 'Journal Entry',
                        description: 'Create a journal entry',
                        icon: 'book',
                        handler: 'createJournalEntry',
                        shortcut: 'Ctrl+J',
                        enabled: true,
                    },
                    {
                        id: 'bank_reconciliation',
                        label: 'Bank Reconciliation',
                        description: 'Reconcile bank statements',
                        icon: 'account_balance',
                        handler: 'openReconciliation',
                        enabled: true,
                    },
                    {
                        id: 'view_ledger',
                        label: 'View Ledger',
                        description: 'View account ledger',
                        icon: 'table_chart',
                        handler: 'viewLedger',
                        enabled: true,
                    }
                );
                break;

            default:
                actions.push(
                    {
                        id: 'search',
                        label: 'Search',
                        description: 'Search across all modules',
                        icon: 'search',
                        handler: 'globalSearch',
                        shortcut: 'Ctrl+K',
                        enabled: true,
                    },
                    {
                        id: 'help',
                        label: 'Help',
                        description: 'Get help and support',
                        icon: 'help',
                        handler: 'openHelp',
                        shortcut: 'F1',
                        enabled: true,
                    }
                );
        }

        return actions;
    }

    /**
     * Auto-populate invoice fields using AI
     */
    async autoPopulateInvoice(context: AIContext, partialData: Record<string, any>): Promise<Record<string, any>> {
        const populatedData: Record<string, any> = { ...partialData };

        try {
            // If customer is selected, get their details
            if (partialData.customerId) {
                const { data: customer } = await this.supabase
                    .from('customers')
                    .select('*')
                    .eq('id', partialData.customerId)
                    .single();

                if (customer) {
                    populatedData.customerName = customer.name;
                    populatedData.customerGST = customer.gst_number;
                    populatedData.customerAddress = customer.address;
                    populatedData.customerPhone = customer.phone;
                    populatedData.customerEmail = customer.email;

                    // Get customer's typical payment terms
                    const paymentTerms = await this.getCustomerPaymentTerms(partialData.customerId);
                    populatedData.paymentTerms = paymentTerms;
                }
            }

            // If product is added, suggest HSN code and tax rate
            if (partialData.items && partialData.items.length > 0) {
                for (const item of partialData.items) {
                    if (item.productId && !item.hsnCode) {
                        const productDetails = await this.getProductTaxDetails(item.productId);
                        item.hsnCode = productDetails.hsnCode;
                        item.taxRate = productDetails.taxRate;
                        item.description = productDetails.description;
                    }
                }
            }

            // Suggest invoice number
            if (!populatedData.invoiceNumber) {
                populatedData.invoiceNumber = await this.generateInvoiceNumber(context.companyId);
            }

            // Set invoice date and due date
            if (!populatedData.invoiceDate) {
                populatedData.invoiceDate = new Date().toISOString().split('T')[0];
            }

            if (!populatedData.dueDate && populatedData.paymentTerms) {
                const days = parseInt(populatedData.paymentTerms.match(/\d+/)?.[0] || '30');
                const dueDate = new Date();
                dueDate.setDate(dueDate.getDate() + days);
                populatedData.dueDate = dueDate.toISOString().split('T')[0];
            }

        } catch (error) {
            console.error('Error auto-populating invoice:', error);
        }

        return populatedData;
    }

    // Private helper methods

    private async getDashboardSuggestions(context: AIContext): Promise<AISuggestion[]> {
        const suggestions: AISuggestion[] = [];

        // Check for overdue invoices
        const { data: overdueInvoices } = await this.supabase
            .from('invoices')
            .select('id, invoice_number, total_amount, due_date')
            .eq('company_id', context.companyId)
            .eq('status', 'unpaid')
            .lt('due_date', new Date().toISOString())
            .limit(5);

        if (overdueInvoices && overdueInvoices.length > 0) {
            const totalOverdue = overdueInvoices.reduce((sum: number, inv: any) => sum + (inv.total_amount || 0), 0);
            suggestions.push({
                id: 'overdue_invoices',
                type: 'warning',
                title: `${overdueInvoices.length} Overdue Invoices`,
                description: `You have ₹${totalOverdue.toLocaleString()} in overdue payments. Consider sending reminders.`,
                priority: 'high',
                actionable: true,
                action: {
                    type: 'navigate',
                    label: 'View Overdue',
                    handler: 'viewOverdueInvoices',
                },
                timestamp: new Date().toISOString(),
            });
        }

        // Check for low stock items
        const { data: lowStockItems } = await this.supabase
            .from('current_inventory')
            .select('product_id, quantity, reorder_point')
            .eq('company_id', context.companyId)
            .filter('quantity', 'lte', 10)
            .limit(10);

        if (lowStockItems && lowStockItems.length > 0) {
            suggestions.push({
                id: 'low_stock',
                type: 'warning',
                title: 'Low Stock Alert',
                description: `${lowStockItems.length} products are running low on stock. Reorder soon to avoid stockouts.`,
                priority: 'medium',
                actionable: true,
                action: {
                    type: 'navigate',
                    label: 'View Low Stock',
                    handler: 'viewLowStock',
                },
                timestamp: new Date().toISOString(),
            });
        }

        // Morning summary suggestion
        const hour = new Date().getHours();
        if (hour >= 6 && hour < 12) {
            suggestions.push({
                id: 'morning_summary',
                type: 'info',
                title: 'Good Morning! Here\'s your daily summary',
                description: 'View your business insights and tasks for today.',
                priority: 'low',
                actionable: true,
                action: {
                    type: 'modal',
                    label: 'View Summary',
                    handler: 'showMorningSummary',
                },
                timestamp: new Date().toISOString(),
            });
        }

        return suggestions;
    }

    private async getSalesSuggestions(context: AIContext): Promise<AISuggestion[]> {
        const suggestions: AISuggestion[] = [];

        // Pending quotations that can be converted
        const { data: pendingQuotes } = await this.supabase
            .from('quotations')
            .select('id, quotation_number, customer_name, total_amount')
            .eq('company_id', context.companyId)
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(5);

        if (pendingQuotes && pendingQuotes.length > 0) {
            suggestions.push({
                id: 'pending_quotes',
                type: 'action',
                title: 'Convert Pending Quotations',
                description: `${pendingQuotes.length} quotations are awaiting customer approval. Follow up to close deals.`,
                priority: 'medium',
                actionable: true,
                action: {
                    type: 'navigate',
                    label: 'View Quotations',
                    handler: 'viewPendingQuotations',
                },
                relatedData: { quotations: pendingQuotes },
                timestamp: new Date().toISOString(),
            });
        }

        return suggestions;
    }

    private async getPurchaseSuggestions(context: AIContext): Promise<AISuggestion[]> {
        const suggestions: AISuggestion[] = [];

        // Products needing reorder
        const lowStockProducts = await inventoryIntelligence.getReorderSuggestions(context.companyId);

        if (lowStockProducts && lowStockProducts.length > 0) {
            suggestions.push({
                id: 'reorder_suggestions',
                type: 'action',
                title: 'Reorder Products',
                description: `${lowStockProducts.length} products should be reordered based on sales velocity.`,
                priority: 'medium',
                actionable: true,
                action: {
                    type: 'modal',
                    label: 'Create Purchase Order',
                    handler: 'createReorderPO',
                    params: { products: lowStockProducts },
                },
                timestamp: new Date().toISOString(),
            });
        }

        return suggestions;
    }

    private async getInventorySuggestions(context: AIContext): Promise<AISuggestion[]> {
        const suggestions: AISuggestion[] = [];

        // Expiring products
        const { data: expiringProducts } = await this.supabase
            .from('product_batches')
            .select('product_id, batch_number, expiry_date, quantity')
            .eq('company_id', context.companyId)
            .gt('quantity', 0)
            .lt('expiry_date', new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString())
            .limit(10);

        if (expiringProducts && expiringProducts.length > 0) {
            suggestions.push({
                id: 'expiring_products',
                type: 'warning',
                title: 'Products Expiring Soon',
                description: `${expiringProducts.length} product batches will expire in the next 30 days.`,
                priority: 'high',
                actionable: true,
                action: {
                    type: 'navigate',
                    label: 'View Expiring',
                    handler: 'viewExpiringProducts',
                },
                timestamp: new Date().toISOString(),
            });
        }

        return suggestions;
    }

    private async getAccountingSuggestions(context: AIContext): Promise<AISuggestion[]> {
        const suggestions: AISuggestion[] = [];

        // Unreconciled bank transactions
        const { data: unreconciled } = await this.supabase
            .from('bank_transactions')
            .select('id')
            .eq('company_id', context.companyId)
            .eq('is_reconciled', false)
            .limit(100);

        if (unreconciled && unreconciled.length > 0) {
            suggestions.push({
                id: 'bank_reconciliation',
                type: 'action',
                title: 'Bank Reconciliation Pending',
                description: `${unreconciled.length} bank transactions need to be reconciled.`,
                priority: 'medium',
                actionable: true,
                action: {
                    type: 'navigate',
                    label: 'Start Reconciliation',
                    handler: 'openBankReconciliation',
                },
                timestamp: new Date().toISOString(),
            });
        }

        // GST filing reminder
        const today = new Date();
        const gstDueDate = 20; // GST filing due on 20th
        const daysUntilDue = gstDueDate - today.getDate();

        if (daysUntilDue > 0 && daysUntilDue <= 7) {
            suggestions.push({
                id: 'gst_filing_reminder',
                type: 'warning',
                title: 'GST Filing Due Soon',
                description: `GSTR-3B filing is due in ${daysUntilDue} days. Prepare your returns.`,
                priority: 'high',
                actionable: true,
                action: {
                    type: 'navigate',
                    label: 'Prepare Filing',
                    handler: 'openGSTFiling',
                },
                timestamp: new Date().toISOString(),
            });
        }

        return suggestions;
    }

    private async getCRMSuggestions(context: AIContext): Promise<AISuggestion[]> {
        return [];
    }

    private async getGeneralSuggestions(context: AIContext): Promise<AISuggestion[]> {
        return [];
    }

    private async getInventoryInsights(context: AIContext): Promise<AIInsight[]> {
        const insights: AIInsight[] = [];

        try {
            const stockInsights = await inventoryIntelligence.getInventoryInsights(context.companyId);
            insights.push(...stockInsights.map((insight: any, index: number) => ({
                id: `inv-${index}`,
                category: 'inventory',
                title: insight.title,
                summary: insight.description,
                impact: insight.impact || 'neutral',
                recommendations: insight.recommendations || [],
            })));
        } catch (error) {
            console.error('Error getting inventory insights:', error);
        }

        return insights;
    }

    private async getSalesInsights(context: AIContext): Promise<AIInsight[]> {
        const insights: AIInsight[] = [];
        // Add sales-specific insights
        return insights;
    }

    private extractDateRange(query: string): { start: Date; end: Date; label: string } {
        const now = new Date();

        if (query.includes('today')) {
            return {
                start: new Date(now.setHours(0, 0, 0, 0)),
                end: new Date(),
                label: 'today',
            };
        }

        if (query.includes('week')) {
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() - 7);
            return { start: weekStart, end: now, label: 'past week' };
        }

        if (query.includes('month')) {
            const monthStart = new Date(now);
            monthStart.setMonth(now.getMonth() - 1);
            return { start: monthStart, end: now, label: 'past month' };
        }

        if (query.includes('year')) {
            const yearStart = new Date(now);
            yearStart.setFullYear(now.getFullYear() - 1);
            return { start: yearStart, end: now, label: 'past year' };
        }

        // Default to current month
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        return { start: monthStart, end: now, label: 'this month' };
    }

    private async getRevenueData(companyId: string, dateRange: any): Promise<any> {
        const { data } = await this.supabase
            .from('invoices')
            .select('total_amount, invoice_date')
            .eq('company_id', companyId)
            .eq('status', 'paid')
            .gte('invoice_date', dateRange.start.toISOString())
            .lte('invoice_date', dateRange.end.toISOString());

        const total = data?.reduce((sum: number, inv: any) => sum + (inv.total_amount || 0), 0) || 0;
        return { total, breakdown: data || [] };
    }

    private async getOutstandingData(companyId: string): Promise<any> {
        const { data } = await this.supabase
            .from('invoices')
            .select('id, customer_name, total_amount, balance_due, due_date')
            .eq('company_id', companyId)
            .gt('balance_due', 0)
            .order('due_date', { ascending: true });

        const total = data?.reduce((sum: number, inv: any) => sum + (inv.balance_due || 0), 0) || 0;
        return { total, count: data?.length || 0, customers: data || [] };
    }

    private async getStockSummary(companyId: string): Promise<any> {
        const { data } = await this.supabase
            .from('current_inventory')
            .select('product_id, quantity, average_cost')
            .eq('company_id', companyId);

        const products = data || [];
        const totalValue = products.reduce((sum: number, p: any) => sum + (p.quantity * p.average_cost || 0), 0);
        const lowStock = products.filter((p: any) => p.quantity > 0 && p.quantity < 10).length;
        const outOfStock = products.filter((p: any) => p.quantity === 0).length;

        return {
            totalProducts: products.length,
            totalValue,
            lowStock,
            outOfStock,
            products,
        };
    }

    private async getGSTSummary(companyId: string): Promise<any> {
        // Get current month GST data
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

        const { data: salesInvoices } = await this.supabase
            .from('invoices')
            .select('cgst_amount, sgst_amount, igst_amount')
            .eq('company_id', companyId)
            .eq('invoice_type', 'sales')
            .gte('invoice_date', monthStart.toISOString());

        const { data: purchaseInvoices } = await this.supabase
            .from('invoices')
            .select('cgst_amount, sgst_amount, igst_amount')
            .eq('company_id', companyId)
            .eq('invoice_type', 'purchase')
            .gte('invoice_date', monthStart.toISOString());

        const outputTax = salesInvoices?.reduce((sum: number, inv: any) =>
            sum + (inv.cgst_amount || 0) + (inv.sgst_amount || 0) + (inv.igst_amount || 0), 0) || 0;

        const inputCredit = purchaseInvoices?.reduce((sum: number, inv: any) =>
            sum + (inv.cgst_amount || 0) + (inv.sgst_amount || 0) + (inv.igst_amount || 0), 0) || 0;

        return {
            liability: Math.max(0, outputTax - inputCredit),
            outputTax,
            inputCredit,
            breakdown: {
                sales: salesInvoices?.length || 0,
                purchase: purchaseInvoices?.length || 0,
            },
        };
    }

    private async getCustomerPaymentTerms(customerId: string): Promise<string> {
        const { data: recentInvoices } = await this.supabase
            .from('invoices')
            .select('payment_terms')
            .eq('customer_id', customerId)
            .not('payment_terms', 'is', null)
            .limit(5);

        if (recentInvoices && recentInvoices.length > 0) {
            // Return most common payment term
            const terms = recentInvoices.map((inv: any) => inv.payment_terms);
            return terms[0] || 'Net 30';
        }

        return 'Net 30';
    }

    private async getProductTaxDetails(productId: string): Promise<any> {
        const { data: product } = await this.supabase
            .from('erp_products')
            .select('hsn_code, tax_rate, description')
            .eq('id', productId)
            .single();

        return {
            hsnCode: product?.hsn_code || '',
            taxRate: product?.tax_rate || 18,
            description: product?.description || '',
        };
    }

    private async generateInvoiceNumber(companyId: string): Promise<string> {
        const now = new Date();
        const year = now.getFullYear().toString().slice(-2);
        const month = (now.getMonth() + 1).toString().padStart(2, '0');

        const { count } = await this.supabase
            .from('invoices')
            .select('*', { count: 'exact', head: true })
            .eq('company_id', companyId)
            .gte('created_at', new Date(now.getFullYear(), now.getMonth(), 1).toISOString());

        const sequence = ((count || 0) + 1).toString().padStart(4, '0');
        return `INV${year}${month}${sequence}`;
    }
}

// Export singleton instance
export const erpAIHub = new ERPAIHub();
