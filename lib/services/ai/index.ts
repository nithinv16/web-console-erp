// @ts-nocheck
/**
 * AI Services Index
 * 
 * Central export point for all AI services
 */

// Base service
export * from './base-ai-service';

// GST Engine
export * from './gst-engine';

// E-Way Bill and E-Invoice
export * from './eway-bill-generator';
export * from './einvoice-generator';
export * from './eway-bill-tracking';

// Inventory Intelligence
export * from './inventory-intelligence';

// NLP Engine
export * from './nlp-engine';
export * from './entity-extractor';
export * from './query-processor';
export * from './business-phrase-dictionary';

// Voice Interface
export * from './voice-interface';

// Language Manager
export * from './language-manager';

// Supply Chain Optimizer
export * from './supply-chain-optimizer';

// TDS Engine
export * from './tds-engine';

// Credit Risk AI
export * from './credit-risk-ai';

// Smart Pricing Engine
export * from './smart-pricing-engine';

// Working Capital AI
export * from './working-capital-ai';

// Business Intelligence
export * from './business-intelligence';

// Fraud Detection
export * from './fraud-detection';
export * from './inventory-shrinkage';
export * from './employee-fraud-monitor';

// Competitive Intelligence
export * from './competitive-intelligence';

// Simplified UI Components
export * from './guided-workflows';
export * from './virtual-assistant';
export * from './smart-defaults';
// ./offline-manager was deleted — an orphaned second offline queue with no consumers. The
// real offline path is offline-sync.ts + the repositories. See OFFLINE_FIRST_QUICK_START.md.

// WhatsApp Integration
export * from './whatsapp-integration';
export * from './whatsapp-invoice-sharing';
export * from './whatsapp-order-taking';
export * from './whatsapp-payment-reminders';
export * from './whatsapp-catalog-sharing';

// Notification System
export * from './notification-manager';
export * from './critical-alerts';
export * from './morning-summary';
export * from './unusual-activity-alerts';

// Contextual Suggestions
export * from './contextual-suggestions';
export * from './context-aware-actions';
export * from './product-bundling';
export * from './seasonal-suggestions';

// Quick Actions and Keyboard Shortcuts
export * from './quick-actions';
export * from './keyboard-shortcuts';
export * from './recent-actions';
export * from './bulk-operations';

// Accessibility
export * from './accessibility';

// Simplified Accounting
export * from './simplified-accounting';
export * from './plain-language-reports';
export * from './financial-glossary';
export * from './deadline-reminders';

// Data Interconnection System
export * from './data-interconnection';
export * from './real-time-update-system';
export * from './data-flow-tracing';
export * from './auditor-export-system';

// Data Import System
export * from './excel-import-system';
export * from './tally-import-system';
export * from './sample-data-generator';
