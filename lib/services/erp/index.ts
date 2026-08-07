// @ts-nocheck
/**
 * ERP Services Index
 * 
 * Central export for all ERP-related services
 */

// AI Integration Hub
export { erpAIHub, ERPAIHub } from './ai-integration-hub';
export type {
    AIContext,
    AISuggestion,
    AIInsight,
    QuickAction,
    NLPQueryResult,
    ERPModule
} from './ai-integration-hub';

// Invoice Templates
export {
    INVOICE_TEMPLATES,
    getTemplateById,
    getTemplatesByType,
    getDefaultTemplate,
    DEFAULT_TEMPLATE_SETTINGS
} from './invoice-templates';
export type {
    InvoiceTemplateConfig,
    InvoiceTemplateType,
    TemplateSettings,
    TemplateLayout
} from './invoice-templates';
