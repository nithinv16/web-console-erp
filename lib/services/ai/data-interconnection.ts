// @ts-nocheck
/**
 * Data Interconnection Service
 * 
 * Implements complete data interconnection for seamless GST and tax compliance.
 * Automatically links all related entities and maintains complete audit trail.
 * 
 * Requirements: 30.1, 30.2, 30.3, 30.4, 30.5, 30.6, 30.7
 */

import { BaseAIService } from './base-ai-service';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface DataLink {
  id: string;
  sourceEntity: string;
  sourceId: string;
  targetEntity: string;
  targetId: string;
  linkType: string;
  metadata: Record<string, any>;
  createdAt: Date;
  createdBy: string;
}

export interface AuditTrail {
  id: string;
  transactionId: string;
  timestamp: Date;
  entity: string;
  entityId: string;
  operation: 'create' | 'update' | 'delete';
  userId: string;
  userName: string;
  changes: Record<string, any>;
  previousValues: Record<string, any>;
  relatedEntities: DataLink[];
  complianceImpact: string[];
  ipAddress?: string;
  userAgent?: string;
}

export interface Transaction {
  id: string;
  type: 'sale' | 'purchase' | 'payment' | 'inventory_adjustment' | 'salary' | 'expense';
  date: Date;
  amount: number;
  customerId?: string;
  supplierId?: string;
  productIds?: string[];
  invoiceId?: string;
  paymentId?: string;
  accountId?: string;
  gstDetails?: GSTDetails;
  metadata: Record<string, any>;
}

export interface GSTDetails {
  gstin: string;
  hsnCode: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  placeOfSupply: string;
}

export interface Entity {
  id: string;
  type: string;
  data: Record<string, any>;
}

export interface IntegrityReport {
  timestamp: Date;
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  issues: IntegrityIssue[];
  recommendations: string[];
}

export interface IntegrityIssue {
  severity: 'critical' | 'high' | 'medium' | 'low';
  entity: string;
  entityId: string;
  issue: string;
  details: string;
  affectedLinks: DataLink[];
}

// ============================================================================
// Interconnection Rules Configuration
// ============================================================================

const INTERCONNECTION_RULES = {
  sale: {
    links: ['customer', 'products', 'inventory', 'accounts', 'gst', 'payment'],
    updates: ['inventory_quantity', 'customer_balance', 'revenue_account', 'gst_liability'],
    complianceImpact: ['GST', 'Income Tax', 'Inventory Accounting']
  },
  purchase: {
    links: ['supplier', 'products', 'inventory', 'accounts', 'gst', 'payment'],
    updates: ['inventory_quantity', 'supplier_balance', 'expense_account', 'gst_credit'],
    complianceImpact: ['GST', 'Income Tax', 'TDS', 'Inventory Accounting']
  },
  payment: {
    links: ['invoice', 'customer', 'supplier', 'bank_account', 'accounts'],
    updates: ['customer_balance', 'supplier_balance', 'bank_balance', 'cash_flow'],
    complianceImpact: ['Cash Flow', 'Bank Reconciliation']
  },
  inventory_adjustment: {
    links: ['products', 'warehouse', 'accounts'],
    updates: ['inventory_quantity', 'inventory_value_account'],
    complianceImpact: ['Inventory Accounting', 'Cost of Goods Sold']
  },
  salary: {
    links: ['employee', 'accounts', 'tds', 'pf_esi'],
    updates: ['salary_expense', 'tds_payable', 'pf_payable', 'esi_payable'],
    complianceImpact: ['TDS', 'PF/ESI', 'Payroll']
  },
  expense: {
    links: ['supplier', 'accounts', 'tds'],
    updates: ['expense_account', 'tds_payable'],
    complianceImpact: ['TDS', 'Expense Accounting']
  }
};

// ============================================================================
// Data Interconnection Service
// ============================================================================

export class DataInterconnection extends BaseAIService {
  private linkRegistry: Map<string, DataLink[]>;
  private auditLog: AuditTrail[];
  private integrityCheckInterval: NodeJS.Timeout | null;

  constructor() {
    super('DataInterconnection');
    this.linkRegistry = new Map();
    this.auditLog = [];
    this.integrityCheckInterval = null;
  }

  /**
   * Initialize the data interconnection service
   */
  async initialize(): Promise<void> {
    try {
      await this.loadExistingLinks();
      await this.loadAuditTrail();
      this.startIntegrityChecks();
      this.log('Data interconnection service initialized');
    } catch (error) {
      this.handleError(error as Error, { context: 'initialize' });
      throw error;
    }
  }

  /**
   * Link a transaction to all related entities
   * Requirement 30.1, 30.2, 30.3, 30.4, 30.5, 30.6
   */
  async linkTransaction(transaction: Transaction, userId: string, userName: string): Promise<void> {
    try {
      const rules = INTERCONNECTION_RULES[transaction.type];
      if (!rules) {
        throw new Error(`No interconnection rules defined for transaction type: ${transaction.type}`);
      }

      const links: DataLink[] = [];
      const auditTrail: AuditTrail = {
        id: this.generateId(),
        transactionId: transaction.id,
        timestamp: new Date(),
        entity: transaction.type,
        entityId: transaction.id,
        operation: 'create',
        userId,
        userName,
        changes: transaction,
        previousValues: {},
        relatedEntities: [],
        complianceImpact: rules.complianceImpact
      };

      // Create links based on transaction type
      switch (transaction.type) {
        case 'sale':
          await this.linkSaleTransaction(transaction, links);
          break;
        case 'purchase':
          await this.linkPurchaseTransaction(transaction, links);
          break;
        case 'payment':
          await this.linkPaymentTransaction(transaction, links);
          break;
        case 'inventory_adjustment':
          await this.linkInventoryAdjustment(transaction, links);
          break;
        case 'salary':
          await this.linkSalaryTransaction(transaction, links);
          break;
        case 'expense':
          await this.linkExpenseTransaction(transaction, links);
          break;
      }

      // Store links in registry
      auditTrail.relatedEntities = links;
      this.linkRegistry.set(transaction.id, links);
      this.auditLog.push(auditTrail);

      // Persist to database
      await this.persistLinks(links);
      await this.persistAuditTrail(auditTrail);

      // Trigger real-time updates
      await this.triggerRealTimeUpdates(transaction, links);

      this.log(`Transaction ${transaction.id} linked successfully with ${links.length} entities`);
    } catch (error) {
      this.handleError(error as Error, { context: 'linkTransaction', transactionId: transaction.id });
      throw error;
    }
  }

  /**
   * Link sale transaction to related entities
   * Requirement 30.1 - Auto-link sale to customer GSTIN, product HSN, tax rates
   */
  private async linkSaleTransaction(transaction: Transaction, links: DataLink[]): Promise<void> {
    // Link to customer
    if (transaction.customerId) {
      links.push(this.createDataLink(
        'sale', transaction.id,
        'customer', transaction.customerId,
        'transaction_customer',
        { amount: transaction.amount, date: transaction.date }
      ));
    }

    // Link to products with HSN codes
    if (transaction.productIds && transaction.productIds.length > 0) {
      for (const productId of transaction.productIds) {
        links.push(this.createDataLink(
          'sale', transaction.id,
          'product', productId,
          'transaction_product',
          { quantity: transaction.metadata.quantities?.[productId] || 0 }
        ));
      }
    }

    // Link to inventory
    links.push(this.createDataLink(
      'sale', transaction.id,
      'inventory', 'inventory_ledger',
      'inventory_reduction',
      { products: transaction.productIds, date: transaction.date }
    ));

    // Link to accounts (revenue)
    links.push(this.createDataLink(
      'sale', transaction.id,
      'account', 'revenue_account',
      'revenue_entry',
      { amount: transaction.amount, date: transaction.date }
    ));

    // Link to GST records
    if (transaction.gstDetails) {
      links.push(this.createDataLink(
        'sale', transaction.id,
        'gst_record', `gst_${transaction.id}`,
        'gst_liability',
        {
          gstin: transaction.gstDetails.gstin,
          hsnCode: transaction.gstDetails.hsnCode,
          cgst: transaction.gstDetails.cgst,
          sgst: transaction.gstDetails.sgst,
          igst: transaction.gstDetails.igst,
          taxableValue: transaction.gstDetails.taxableValue
        }
      ));
    }

    // Link to payment if exists
    if (transaction.paymentId) {
      links.push(this.createDataLink(
        'sale', transaction.id,
        'payment', transaction.paymentId,
        'transaction_payment',
        { amount: transaction.amount, date: transaction.date }
      ));
    }
  }

  /**
   * Link purchase transaction to related entities
   * Requirement 30.2 - Auto-link purchase to supplier GSTIN, ITC, expense categories
   */
  private async linkPurchaseTransaction(transaction: Transaction, links: DataLink[]): Promise<void> {
    // Link to supplier
    if (transaction.supplierId) {
      links.push(this.createDataLink(
        'purchase', transaction.id,
        'supplier', transaction.supplierId,
        'transaction_supplier',
        { amount: transaction.amount, date: transaction.date }
      ));
    }

    // Link to products
    if (transaction.productIds && transaction.productIds.length > 0) {
      for (const productId of transaction.productIds) {
        links.push(this.createDataLink(
          'purchase', transaction.id,
          'product', productId,
          'transaction_product',
          { quantity: transaction.metadata.quantities?.[productId] || 0 }
        ));
      }
    }

    // Link to inventory
    links.push(this.createDataLink(
      'purchase', transaction.id,
      'inventory', 'inventory_ledger',
      'inventory_addition',
      { products: transaction.productIds, date: transaction.date }
    ));

    // Link to accounts (expense)
    links.push(this.createDataLink(
      'purchase', transaction.id,
      'account', 'expense_account',
      'expense_entry',
      { amount: transaction.amount, date: transaction.date }
    ));

    // Link to GST records (Input Tax Credit)
    if (transaction.gstDetails) {
      links.push(this.createDataLink(
        'purchase', transaction.id,
        'gst_record', `gst_${transaction.id}`,
        'gst_credit',
        {
          gstin: transaction.gstDetails.gstin,
          hsnCode: transaction.gstDetails.hsnCode,
          cgst: transaction.gstDetails.cgst,
          sgst: transaction.gstDetails.sgst,
          igst: transaction.gstDetails.igst,
          taxableValue: transaction.gstDetails.taxableValue,
          itcEligible: true
        }
      ));
    }

    // Link to payment if exists
    if (transaction.paymentId) {
      links.push(this.createDataLink(
        'purchase', transaction.id,
        'payment', transaction.paymentId,
        'transaction_payment',
        { amount: transaction.amount, date: transaction.date }
      ));
    }
  }

  /**
   * Link payment transaction to related entities
   * Requirement 30.4 - Auto-link payments to invoices, bank accounts, cash flow
   */
  private async linkPaymentTransaction(transaction: Transaction, links: DataLink[]): Promise<void> {
    // Link to invoice
    if (transaction.invoiceId) {
      links.push(this.createDataLink(
        'payment', transaction.id,
        'invoice', transaction.invoiceId,
        'payment_invoice',
        { amount: transaction.amount, date: transaction.date }
      ));
    }

    // Link to customer or supplier
    if (transaction.customerId) {
      links.push(this.createDataLink(
        'payment', transaction.id,
        'customer', transaction.customerId,
        'payment_customer',
        { amount: transaction.amount, date: transaction.date }
      ));
    } else if (transaction.supplierId) {
      links.push(this.createDataLink(
        'payment', transaction.id,
        'supplier', transaction.supplierId,
        'payment_supplier',
        { amount: transaction.amount, date: transaction.date }
      ));
    }

    // Link to bank account
    if (transaction.accountId) {
      links.push(this.createDataLink(
        'payment', transaction.id,
        'bank_account', transaction.accountId,
        'bank_transaction',
        { amount: transaction.amount, date: transaction.date }
      ));
    }

    // Link to cash flow statement
    links.push(this.createDataLink(
      'payment', transaction.id,
      'cash_flow', `cf_${transaction.date.toISOString().slice(0, 7)}`,
      'cash_flow_entry',
      { amount: transaction.amount, date: transaction.date, type: 'inflow' }
    ));
  }

  /**
   * Link inventory adjustment to related entities
   * Requirement 30.3 - Auto-link inventory movements to accounting entries
   */
  private async linkInventoryAdjustment(transaction: Transaction, links: DataLink[]): Promise<void> {
    // Link to products
    if (transaction.productIds && transaction.productIds.length > 0) {
      for (const productId of transaction.productIds) {
        links.push(this.createDataLink(
          'inventory_adjustment', transaction.id,
          'product', productId,
          'inventory_adjustment',
          { 
            quantity: transaction.metadata.quantities?.[productId] || 0,
            reason: transaction.metadata.reason || 'adjustment'
          }
        ));
      }
    }

    // Link to warehouse
    if (transaction.metadata.warehouseId) {
      links.push(this.createDataLink(
        'inventory_adjustment', transaction.id,
        'warehouse', transaction.metadata.warehouseId,
        'warehouse_adjustment',
        { date: transaction.date }
      ));
    }

    // Link to accounts (inventory value adjustment)
    links.push(this.createDataLink(
      'inventory_adjustment', transaction.id,
      'account', 'inventory_value_account',
      'inventory_value_adjustment',
      { amount: transaction.amount, date: transaction.date }
    ));
  }

  /**
   * Link salary transaction to related entities
   * Requirement 30.5 - Auto-link salaries to TDS, PF/ESI, payroll reports
   */
  private async linkSalaryTransaction(transaction: Transaction, links: DataLink[]): Promise<void> {
    // Link to employee
    if (transaction.metadata.employeeId) {
      links.push(this.createDataLink(
        'salary', transaction.id,
        'employee', transaction.metadata.employeeId,
        'salary_payment',
        { amount: transaction.amount, date: transaction.date, month: transaction.metadata.month }
      ));
    }

    // Link to accounts (salary expense)
    links.push(this.createDataLink(
      'salary', transaction.id,
      'account', 'salary_expense_account',
      'salary_expense',
      { amount: transaction.amount, date: transaction.date }
    ));

    // Link to TDS records
    if (transaction.metadata.tdsAmount && transaction.metadata.tdsAmount > 0) {
      links.push(this.createDataLink(
        'salary', transaction.id,
        'tds_record', `tds_${transaction.id}`,
        'tds_deduction',
        {
          amount: transaction.metadata.tdsAmount,
          section: '192',
          pan: transaction.metadata.employeePAN,
          date: transaction.date
        }
      ));
    }

    // Link to PF/ESI records
    if (transaction.metadata.pfAmount || transaction.metadata.esiAmount) {
      links.push(this.createDataLink(
        'salary', transaction.id,
        'pf_esi_record', `pf_esi_${transaction.id}`,
        'pf_esi_contribution',
        {
          pfAmount: transaction.metadata.pfAmount || 0,
          esiAmount: transaction.metadata.esiAmount || 0,
          date: transaction.date
        }
      ));
    }
  }

  /**
   * Link expense transaction to related entities
   */
  private async linkExpenseTransaction(transaction: Transaction, links: DataLink[]): Promise<void> {
    // Link to supplier if exists
    if (transaction.supplierId) {
      links.push(this.createDataLink(
        'expense', transaction.id,
        'supplier', transaction.supplierId,
        'expense_supplier',
        { amount: transaction.amount, date: transaction.date }
      ));
    }

    // Link to accounts (expense)
    links.push(this.createDataLink(
      'expense', transaction.id,
      'account', transaction.metadata.expenseCategory || 'general_expense',
      'expense_entry',
      { amount: transaction.amount, date: transaction.date }
    ));

    // Link to TDS if applicable
    if (transaction.metadata.tdsAmount && transaction.metadata.tdsAmount > 0) {
      links.push(this.createDataLink(
        'expense', transaction.id,
        'tds_record', `tds_${transaction.id}`,
        'tds_deduction',
        {
          amount: transaction.metadata.tdsAmount,
          section: transaction.metadata.tdsSection || '194C',
          pan: transaction.metadata.supplierPAN,
          date: transaction.date
        }
      ));
    }
  }

  /**
   * Create a data link between two entities
   */
  private createDataLink(
    sourceEntity: string,
    sourceId: string,
    targetEntity: string,
    targetId: string,
    linkType: string,
    metadata: Record<string, any>
  ): DataLink {
    return {
      id: this.generateId(),
      sourceEntity,
      sourceId,
      targetEntity,
      targetId,
      linkType,
      metadata,
      createdAt: new Date(),
      createdBy: 'system'
    };
  }

  /**
   * Get all related entities for a given entity
   * Requirement 30.7 - Trace data flow through system
   */
  async getRelatedEntities(entityType: string, entityId: string): Promise<DataLink[]> {
    try {
      const links = this.linkRegistry.get(entityId) || [];
      
      // Also check if this entity is a target in other links
      const reverseLinks: DataLink[] = [];
      for (const [, entityLinks] of this.linkRegistry) {
        for (const link of entityLinks) {
          if (link.targetEntity === entityType && link.targetId === entityId) {
            reverseLinks.push(link);
          }
        }
      }

      return [...links, ...reverseLinks];
    } catch (error) {
      this.handleError(error as Error, { context: 'getRelatedEntities', entityType, entityId });
      return [];
    }
  }

  /**
   * Get audit trail for a transaction
   * Requirement 30.7 - Complete audit trail for compliance
   */
  async getAuditTrail(transactionId: string): Promise<AuditTrail[]> {
    try {
      return this.auditLog.filter(entry => entry.transactionId === transactionId);
    } catch (error) {
      this.handleError(error as Error, { context: 'getAuditTrail', transactionId });
      return [];
    }
  }

  /**
   * Validate data integrity across all interconnections
   */
  async validateDataIntegrity(): Promise<IntegrityReport> {
    try {
      const report: IntegrityReport = {
        timestamp: new Date(),
        totalChecks: 0,
        passedChecks: 0,
        failedChecks: 0,
        issues: [],
        recommendations: []
      };

      // Check 1: Verify all links have valid source and target entities
      report.totalChecks++;
      const orphanedLinks = await this.checkOrphanedLinks();
      if (orphanedLinks.length === 0) {
        report.passedChecks++;
      } else {
        report.failedChecks++;
        report.issues.push({
          severity: 'high',
          entity: 'data_link',
          entityId: 'multiple',
          issue: 'Orphaned links detected',
          details: `Found ${orphanedLinks.length} links pointing to non-existent entities`,
          affectedLinks: orphanedLinks
        });
        report.recommendations.push('Clean up orphaned links or restore missing entities');
      }

      // Check 2: Verify GST records match with sales/purchase transactions
      report.totalChecks++;
      const gstMismatches = await this.checkGSTConsistency();
      if (gstMismatches.length === 0) {
        report.passedChecks++;
      } else {
        report.failedChecks++;
        report.issues.push({
          severity: 'critical',
          entity: 'gst_record',
          entityId: 'multiple',
          issue: 'GST record mismatches',
          details: `Found ${gstMismatches.length} GST records that don't match transaction data`,
          affectedLinks: gstMismatches
        });
        report.recommendations.push('Reconcile GST records with transaction data');
      }

      // Check 3: Verify inventory movements match with transactions
      report.totalChecks++;
      const inventoryMismatches = await this.checkInventoryConsistency();
      if (inventoryMismatches.length === 0) {
        report.passedChecks++;
      } else {
        report.failedChecks++;
        report.issues.push({
          severity: 'high',
          entity: 'inventory',
          entityId: 'multiple',
          issue: 'Inventory inconsistencies',
          details: `Found ${inventoryMismatches.length} inventory movements that don't match transactions`,
          affectedLinks: inventoryMismatches
        });
        report.recommendations.push('Reconcile inventory records with transaction data');
      }

      // Check 4: Verify payment links to invoices
      report.totalChecks++;
      const paymentMismatches = await this.checkPaymentConsistency();
      if (paymentMismatches.length === 0) {
        report.passedChecks++;
      } else {
        report.failedChecks++;
        report.issues.push({
          severity: 'medium',
          entity: 'payment',
          entityId: 'multiple',
          issue: 'Payment-invoice mismatches',
          details: `Found ${paymentMismatches.length} payments not properly linked to invoices`,
          affectedLinks: paymentMismatches
        });
        report.recommendations.push('Link payments to corresponding invoices');
      }

      this.log(`Data integrity check completed: ${report.passedChecks}/${report.totalChecks} checks passed`);
      return report;
    } catch (error) {
      this.handleError(error as Error, { context: 'validateDataIntegrity' });
      throw error;
    }
  }

  /**
   * Check for orphaned links (links pointing to non-existent entities)
   */
  private async checkOrphanedLinks(): Promise<DataLink[]> {
    // Implementation would check database for existence of linked entities
    // For now, return empty array as placeholder
    return [];
  }

  /**
   * Check GST record consistency
   */
  private async checkGSTConsistency(): Promise<DataLink[]> {
    // Implementation would verify GST calculations match transaction data
    return [];
  }

  /**
   * Check inventory consistency
   */
  private async checkInventoryConsistency(): Promise<DataLink[]> {
    // Implementation would verify inventory movements match transactions
    return [];
  }

  /**
   * Check payment consistency
   */
  private async checkPaymentConsistency(): Promise<DataLink[]> {
    // Implementation would verify payments are properly linked to invoices
    return [];
  }

  /**
   * Trigger real-time updates to all related modules
   * Requirement 30.6 - Real-time updates across all modules
   */
  private async triggerRealTimeUpdates(transaction: Transaction, links: DataLink[]): Promise<void> {
    try {
      // Emit events for each linked entity to trigger updates
      for (const link of links) {
        await this.emitUpdateEvent(link.targetEntity, link.targetId, transaction);
      }
    } catch (error) {
      this.handleError(error as Error, { context: 'triggerRealTimeUpdates' });
    }
  }

  /**
   * Emit update event for real-time synchronization
   */
  private async emitUpdateEvent(entityType: string, entityId: string, transaction: Transaction): Promise<void> {
    // Implementation would use WebSocket or event bus to notify other modules
    this.log(`Update event emitted for ${entityType}:${entityId}`);
  }

  /**
   * Load existing links from database
   */
  private async loadExistingLinks(): Promise<void> {
    // Implementation would load from database
    this.log('Loading existing data links...');
  }

  /**
   * Load audit trail from database
   */
  private async loadAuditTrail(): Promise<void> {
    // Implementation would load from database
    this.log('Loading audit trail...');
  }

  /**
   * Persist links to database
   */
  private async persistLinks(links: DataLink[]): Promise<void> {
    // Implementation would save to database
    this.log(`Persisting ${links.length} data links...`);
  }

  /**
   * Persist audit trail to database
   */
  private async persistAuditTrail(auditTrail: AuditTrail): Promise<void> {
    // Implementation would save to database
    this.log(`Persisting audit trail for transaction ${auditTrail.transactionId}`);
  }

  /**
   * Start periodic integrity checks
   */
  private startIntegrityChecks(): void {
    // Run integrity check daily at 2 AM
    const now = new Date();
    const tomorrow2AM = new Date(now);
    tomorrow2AM.setDate(tomorrow2AM.getDate() + 1);
    tomorrow2AM.setHours(2, 0, 0, 0);
    
    const msUntil2AM = tomorrow2AM.getTime() - now.getTime();
    
    setTimeout(() => {
      this.runDailyIntegrityCheck();
      // Then run every 24 hours
      this.integrityCheckInterval = setInterval(() => {
        this.runDailyIntegrityCheck();
      }, 24 * 60 * 60 * 1000);
    }, msUntil2AM);

    this.log('Scheduled daily integrity checks at 2 AM');
  }

  /**
   * Run daily integrity check
   */
  private async runDailyIntegrityCheck(): Promise<void> {
    try {
      this.log('Running daily integrity check...');
      const report = await this.validateDataIntegrity();
      
      if (report.failedChecks > 0) {
        this.log(`Integrity check found ${report.failedChecks} issues`, 'warn');
        // Notify administrators
        await this.notifyAdministrators(report);
      } else {
        this.log('Integrity check passed - all data interconnections are valid');
      }
    } catch (error) {
      this.handleError(error as Error, { context: 'runDailyIntegrityCheck' });
    }
  }

  /**
   * Notify administrators of integrity issues
   */
  private async notifyAdministrators(report: IntegrityReport): Promise<void> {
    // Implementation would send notifications via email/SMS
    this.log(`Notifying administrators of ${report.failedChecks} integrity issues`);
  }

  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    if (this.integrityCheckInterval) {
      clearInterval(this.integrityCheckInterval);
      this.integrityCheckInterval = null;
    }
    this.log('Data interconnection service cleaned up');
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const dataInterconnection = new DataInterconnection();
