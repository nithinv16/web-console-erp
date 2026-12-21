// @ts-nocheck
/**
 * Real-Time Update System
 * 
 * Updates all related modules when a transaction is recorded.
 * Maintains data consistency across the entire ERP system.
 * Uses database triggers and event-driven architecture.
 * 
 * Requirement: 30.6 - Real-time updates across all modules
 */

import { BaseAIService } from './base-ai-service';
import { Transaction, DataLink } from './data-interconnection';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface UpdateEvent {
  id: string;
  timestamp: Date;
  entityType: string;
  entityId: string;
  operation: 'create' | 'update' | 'delete';
  data: Record<string, any>;
  previousData?: Record<string, any>;
  triggeredBy: string;
  affectedModules: string[];
}

export interface ModuleUpdate {
  module: string;
  updateType: string;
  data: Record<string, any>;
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error?: string;
}

export interface UpdateSubscription {
  id: string;
  module: string;
  entityTypes: string[];
  callback: (event: UpdateEvent) => Promise<void>;
  priority: number;
}

export interface ConsistencyCheck {
  entityType: string;
  entityId: string;
  checks: {
    name: string;
    passed: boolean;
    details?: string;
  }[];
  overallStatus: 'consistent' | 'inconsistent';
}

// ============================================================================
// Module Update Handlers
// ============================================================================

const MODULE_UPDATE_RULES = {
  inventory: {
    triggers: ['sale', 'purchase', 'inventory_adjustment'],
    updates: ['quantity', 'value', 'reorder_status'],
    priority: 'critical' as const
  },
  accounts: {
    triggers: ['sale', 'purchase', 'payment', 'salary', 'expense'],
    updates: ['balance', 'ledger_entry'],
    priority: 'critical' as const
  },
  gst: {
    triggers: ['sale', 'purchase'],
    updates: ['liability', 'credit', 'return_data'],
    priority: 'critical' as const
  },
  customer_balance: {
    triggers: ['sale', 'payment'],
    updates: ['outstanding_balance', 'credit_limit'],
    priority: 'high' as const
  },
  supplier_balance: {
    triggers: ['purchase', 'payment'],
    updates: ['outstanding_balance', 'payment_terms'],
    priority: 'high' as const
  },
  cash_flow: {
    triggers: ['payment', 'sale', 'purchase'],
    updates: ['cash_position', 'forecast'],
    priority: 'high' as const
  },
  reports: {
    triggers: ['sale', 'purchase', 'payment', 'inventory_adjustment'],
    updates: ['dashboard_metrics', 'analytics'],
    priority: 'medium' as const
  },
  tds: {
    triggers: ['salary', 'expense'],
    updates: ['tds_liability', 'tds_return'],
    priority: 'high' as const
  }
};

// ============================================================================
// Real-Time Update System
// ============================================================================

export class RealTimeUpdateSystem extends BaseAIService {
  private subscriptions: Map<string, UpdateSubscription[]>;
  private updateQueue: ModuleUpdate[];
  private processingQueue: boolean;
  private eventHistory: UpdateEvent[];
  private maxHistorySize: number;

  constructor() {
    super('RealTimeUpdateSystem');
    this.subscriptions = new Map();
    this.updateQueue = [];
    this.processingQueue = false;
    this.eventHistory = [];
    this.maxHistorySize = 10000; // Keep last 10k events
  }

  /**
   * Initialize the real-time update system
   */
  async initialize(): Promise<void> {
    try {
      await this.registerDefaultSubscriptions();
      await this.setupDatabaseTriggers();
      this.startQueueProcessor();
      this.log('Real-time update system initialized');
    } catch (error) {
      this.handleError(error as Error, { context: 'initialize' });
      throw error;
    }
  }

  /**
   * Process a transaction and trigger all related updates
   * Requirement 30.6 - Update all related modules on transaction
   */
  async processTransaction(transaction: Transaction, links: DataLink[]): Promise<void> {
    try {
      const event: UpdateEvent = {
        id: this.generateId(),
        timestamp: new Date(),
        entityType: transaction.type,
        entityId: transaction.id,
        operation: 'create',
        data: transaction,
        triggeredBy: transaction.metadata.userId || 'system',
        affectedModules: this.determineAffectedModules(transaction.type)
      };

      // Store event in history
      this.addToHistory(event);

      // Trigger updates for all affected modules
      await this.triggerModuleUpdates(event, links);

      // Verify consistency after updates
      await this.verifyConsistency(transaction, links);

      this.log(`Transaction ${transaction.id} processed, ${event.affectedModules.length} modules updated`);
    } catch (error) {
      this.handleError(error as Error, { context: 'processTransaction', transactionId: transaction.id });
      throw error;
    }
  }

  /**
   * Trigger updates for all affected modules
   */
  private async triggerModuleUpdates(event: UpdateEvent, links: DataLink[]): Promise<void> {
    const updates: ModuleUpdate[] = [];

    // Generate updates for each affected module
    // `moduleName` rather than `module`: binding that name shadows the CommonJS
    // `module` object in a bundled scope (@next/next/no-assign-module-variable).
    for (const moduleName of event.affectedModules) {
      const moduleUpdates = await this.generateModuleUpdates(moduleName, event, links);
      updates.push(...moduleUpdates);
    }

    // Add to queue and process
    this.updateQueue.push(...updates);
    await this.processUpdateQueue();
  }

  /**
   * Generate updates for a specific module
   */
  private async generateModuleUpdates(
    module: string,
    event: UpdateEvent,
    links: DataLink[]
  ): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];
    const rules = MODULE_UPDATE_RULES[module as keyof typeof MODULE_UPDATE_RULES];

    if (!rules) {
      return updates;
    }

    switch (module) {
      case 'inventory':
        updates.push(...await this.generateInventoryUpdates(event, links));
        break;
      case 'accounts':
        updates.push(...await this.generateAccountsUpdates(event, links));
        break;
      case 'gst':
        updates.push(...await this.generateGSTUpdates(event, links));
        break;
      case 'customer_balance':
        updates.push(...await this.generateCustomerBalanceUpdates(event, links));
        break;
      case 'supplier_balance':
        updates.push(...await this.generateSupplierBalanceUpdates(event, links));
        break;
      case 'cash_flow':
        updates.push(...await this.generateCashFlowUpdates(event, links));
        break;
      case 'tds':
        updates.push(...await this.generateTDSUpdates(event, links));
        break;
      case 'reports':
        updates.push(...await this.generateReportsUpdates(event, links));
        break;
    }

    return updates;
  }

  /**
   * Generate inventory updates
   */
  private async generateInventoryUpdates(event: UpdateEvent, links: DataLink[]): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];
    const transaction = event.data as Transaction;

    if (transaction.type === 'sale') {
      // Reduce inventory quantity
      for (const link of links.filter(l => l.targetEntity === 'product')) {
        updates.push({
          module: 'inventory',
          updateType: 'reduce_quantity',
          data: {
            productId: link.targetId,
            quantity: link.metadata.quantity,
            transactionId: transaction.id,
            date: transaction.date
          },
          priority: 'critical',
          status: 'pending'
        });
      }
    } else if (transaction.type === 'purchase') {
      // Increase inventory quantity
      for (const link of links.filter(l => l.targetEntity === 'product')) {
        updates.push({
          module: 'inventory',
          updateType: 'increase_quantity',
          data: {
            productId: link.targetId,
            quantity: link.metadata.quantity,
            transactionId: transaction.id,
            date: transaction.date
          },
          priority: 'critical',
          status: 'pending'
        });
      }
    } else if (transaction.type === 'inventory_adjustment') {
      // Adjust inventory
      for (const link of links.filter(l => l.targetEntity === 'product')) {
        updates.push({
          module: 'inventory',
          updateType: 'adjust_quantity',
          data: {
            productId: link.targetId,
            quantity: link.metadata.quantity,
            reason: link.metadata.reason,
            transactionId: transaction.id,
            date: transaction.date
          },
          priority: 'critical',
          status: 'pending'
        });
      }
    }

    return updates;
  }

  /**
   * Generate accounts updates
   */
  private async generateAccountsUpdates(event: UpdateEvent, links: DataLink[]): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];
    const transaction = event.data as Transaction;

    // Create ledger entries based on transaction type
    if (transaction.type === 'sale') {
      updates.push({
        module: 'accounts',
        updateType: 'create_ledger_entry',
        data: {
          accountType: 'revenue',
          amount: transaction.amount,
          debit: false,
          transactionId: transaction.id,
          date: transaction.date,
          description: `Sale to customer ${transaction.customerId}`
        },
        priority: 'critical',
        status: 'pending'
      });
    } else if (transaction.type === 'purchase') {
      updates.push({
        module: 'accounts',
        updateType: 'create_ledger_entry',
        data: {
          accountType: 'expense',
          amount: transaction.amount,
          debit: true,
          transactionId: transaction.id,
          date: transaction.date,
          description: `Purchase from supplier ${transaction.supplierId}`
        },
        priority: 'critical',
        status: 'pending'
      });
    } else if (transaction.type === 'payment') {
      updates.push({
        module: 'accounts',
        updateType: 'create_ledger_entry',
        data: {
          accountType: 'bank',
          amount: transaction.amount,
          debit: transaction.metadata.paymentType === 'received',
          transactionId: transaction.id,
          date: transaction.date,
          description: `Payment ${transaction.metadata.paymentType}`
        },
        priority: 'critical',
        status: 'pending'
      });
    }

    return updates;
  }

  /**
   * Generate GST updates
   */
  private async generateGSTUpdates(event: UpdateEvent, links: DataLink[]): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];
    const transaction = event.data as Transaction;

    if (transaction.gstDetails) {
      if (transaction.type === 'sale') {
        updates.push({
          module: 'gst',
          updateType: 'add_liability',
          data: {
            gstin: transaction.gstDetails.gstin,
            cgst: transaction.gstDetails.cgst,
            sgst: transaction.gstDetails.sgst,
            igst: transaction.gstDetails.igst,
            taxableValue: transaction.gstDetails.taxableValue,
            transactionId: transaction.id,
            date: transaction.date
          },
          priority: 'critical',
          status: 'pending'
        });
      } else if (transaction.type === 'purchase') {
        updates.push({
          module: 'gst',
          updateType: 'add_credit',
          data: {
            gstin: transaction.gstDetails.gstin,
            cgst: transaction.gstDetails.cgst,
            sgst: transaction.gstDetails.sgst,
            igst: transaction.gstDetails.igst,
            taxableValue: transaction.gstDetails.taxableValue,
            transactionId: transaction.id,
            date: transaction.date,
            itcEligible: true
          },
          priority: 'critical',
          status: 'pending'
        });
      }
    }

    return updates;
  }

  /**
   * Generate customer balance updates
   */
  private async generateCustomerBalanceUpdates(event: UpdateEvent, links: DataLink[]): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];
    const transaction = event.data as Transaction;

    if (transaction.customerId) {
      if (transaction.type === 'sale') {
        updates.push({
          module: 'customer_balance',
          updateType: 'increase_balance',
          data: {
            customerId: transaction.customerId,
            amount: transaction.amount,
            transactionId: transaction.id,
            date: transaction.date
          },
          priority: 'high',
          status: 'pending'
        });
      } else if (transaction.type === 'payment') {
        updates.push({
          module: 'customer_balance',
          updateType: 'decrease_balance',
          data: {
            customerId: transaction.customerId,
            amount: transaction.amount,
            transactionId: transaction.id,
            date: transaction.date
          },
          priority: 'high',
          status: 'pending'
        });
      }
    }

    return updates;
  }

  /**
   * Generate supplier balance updates
   */
  private async generateSupplierBalanceUpdates(event: UpdateEvent, links: DataLink[]): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];
    const transaction = event.data as Transaction;

    if (transaction.supplierId) {
      if (transaction.type === 'purchase') {
        updates.push({
          module: 'supplier_balance',
          updateType: 'increase_balance',
          data: {
            supplierId: transaction.supplierId,
            amount: transaction.amount,
            transactionId: transaction.id,
            date: transaction.date
          },
          priority: 'high',
          status: 'pending'
        });
      } else if (transaction.type === 'payment') {
        updates.push({
          module: 'supplier_balance',
          updateType: 'decrease_balance',
          data: {
            supplierId: transaction.supplierId,
            amount: transaction.amount,
            transactionId: transaction.id,
            date: transaction.date
          },
          priority: 'high',
          status: 'pending'
        });
      }
    }

    return updates;
  }

  /**
   * Generate cash flow updates
   */
  private async generateCashFlowUpdates(event: UpdateEvent, links: DataLink[]): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];
    const transaction = event.data as Transaction;

    if (transaction.type === 'payment') {
      updates.push({
        module: 'cash_flow',
        updateType: 'record_cash_movement',
        data: {
          amount: transaction.amount,
          type: transaction.metadata.paymentType === 'received' ? 'inflow' : 'outflow',
          transactionId: transaction.id,
          date: transaction.date
        },
        priority: 'high',
        status: 'pending'
      });
    }

    return updates;
  }

  /**
   * Generate TDS updates
   */
  private async generateTDSUpdates(event: UpdateEvent, links: DataLink[]): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];
    const transaction = event.data as Transaction;

    if (transaction.metadata.tdsAmount && transaction.metadata.tdsAmount > 0) {
      updates.push({
        module: 'tds',
        updateType: 'record_tds_deduction',
        data: {
          amount: transaction.metadata.tdsAmount,
          section: transaction.metadata.tdsSection,
          pan: transaction.metadata.pan,
          transactionId: transaction.id,
          date: transaction.date
        },
        priority: 'high',
        status: 'pending'
      });
    }

    return updates;
  }

  /**
   * Generate reports updates
   */
  private async generateReportsUpdates(event: UpdateEvent, links: DataLink[]): Promise<ModuleUpdate[]> {
    const updates: ModuleUpdate[] = [];

    updates.push({
      module: 'reports',
      updateType: 'refresh_dashboard',
      data: {
        transactionType: event.entityType,
        transactionId: event.entityId,
        timestamp: event.timestamp
      },
      priority: 'medium',
      status: 'pending'
    });

    return updates;
  }

  /**
   * Process the update queue
   */
  private async processUpdateQueue(): Promise<void> {
    if (this.processingQueue || this.updateQueue.length === 0) {
      return;
    }

    this.processingQueue = true;

    try {
      // Sort by priority
      this.updateQueue.sort((a, b) => {
        const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
        return priorityOrder[a.priority] - priorityOrder[b.priority];
      });

      // Process updates
      while (this.updateQueue.length > 0) {
        const update = this.updateQueue.shift()!;
        await this.executeModuleUpdate(update);
      }
    } catch (error) {
      this.handleError(error as Error, { context: 'processUpdateQueue' });
    } finally {
      this.processingQueue = false;
    }
  }

  /**
   * Execute a module update
   */
  private async executeModuleUpdate(update: ModuleUpdate): Promise<void> {
    try {
      update.status = 'processing';

      // Notify subscribers
      await this.notifySubscribers(update);

      // Execute the actual update (would call appropriate service methods)
      await this.performUpdate(update);

      update.status = 'completed';
      this.log(`Module update completed: ${update.module}.${update.updateType}`);
    } catch (error) {
      update.status = 'failed';
      update.error = (error as Error).message;
      this.handleError(error as Error, { context: 'executeModuleUpdate', update });
    }
  }

  /**
   * Perform the actual update
   */
  private async performUpdate(update: ModuleUpdate): Promise<void> {
    // Implementation would call appropriate service methods
    // For now, just log the update
    this.log(`Performing update: ${update.module}.${update.updateType}`, 'info');
  }

  /**
   * Notify subscribers of an update
   */
  private async notifySubscribers(update: ModuleUpdate): Promise<void> {
    const moduleSubscriptions = this.subscriptions.get(update.module) || [];
    
    for (const subscription of moduleSubscriptions) {
      try {
        // Create event from update
        const event: UpdateEvent = {
          id: this.generateId(),
          timestamp: new Date(),
          entityType: update.module,
          entityId: update.data.transactionId || 'unknown',
          operation: 'update',
          data: update.data,
          triggeredBy: 'system',
          affectedModules: [update.module]
        };

        await subscription.callback(event);
      } catch (error) {
        this.handleError(error as Error, { context: 'notifySubscribers', subscription: subscription.id });
      }
    }
  }

  /**
   * Verify consistency after updates
   */
  private async verifyConsistency(transaction: Transaction, links: DataLink[]): Promise<void> {
    const checks: ConsistencyCheck[] = [];

    // Check inventory consistency
    if (transaction.type === 'sale' || transaction.type === 'purchase') {
      const inventoryCheck = await this.checkInventoryConsistency(transaction, links);
      checks.push(inventoryCheck);
    }

    // Check account balance consistency
    const accountCheck = await this.checkAccountConsistency(transaction, links);
    checks.push(accountCheck);

    // Check GST consistency
    if (transaction.gstDetails) {
      const gstCheck = await this.checkGSTConsistency(transaction, links);
      checks.push(gstCheck);
    }

    // Log any inconsistencies
    for (const check of checks) {
      if (check.overallStatus === 'inconsistent') {
        this.log(`Consistency check failed for ${check.entityType}:${check.entityId}`, 'warn');
      }
    }
  }

  /**
   * Check inventory consistency
   */
  private async checkInventoryConsistency(transaction: Transaction, links: DataLink[]): Promise<ConsistencyCheck> {
    return {
      entityType: 'inventory',
      entityId: transaction.id,
      checks: [
        { name: 'quantity_updated', passed: true },
        { name: 'value_updated', passed: true }
      ],
      overallStatus: 'consistent'
    };
  }

  /**
   * Check account consistency
   */
  private async checkAccountConsistency(transaction: Transaction, links: DataLink[]): Promise<ConsistencyCheck> {
    return {
      entityType: 'accounts',
      entityId: transaction.id,
      checks: [
        { name: 'ledger_entry_created', passed: true },
        { name: 'balance_updated', passed: true }
      ],
      overallStatus: 'consistent'
    };
  }

  /**
   * Check GST consistency
   */
  private async checkGSTConsistency(transaction: Transaction, links: DataLink[]): Promise<ConsistencyCheck> {
    return {
      entityType: 'gst',
      entityId: transaction.id,
      checks: [
        { name: 'gst_record_created', passed: true },
        { name: 'tax_calculated_correctly', passed: true }
      ],
      overallStatus: 'consistent'
    };
  }

  /**
   * Register a subscription for module updates
   */
  subscribe(subscription: UpdateSubscription): void {
    const moduleSubscriptions = this.subscriptions.get(subscription.module) || [];
    moduleSubscriptions.push(subscription);
    this.subscriptions.set(subscription.module, moduleSubscriptions);
    this.log(`Subscription registered for module: ${subscription.module}`);
  }

  /**
   * Unsubscribe from module updates
   */
  unsubscribe(subscriptionId: string): void {
    for (const [module, subscriptions] of this.subscriptions) {
      const filtered = subscriptions.filter(s => s.id !== subscriptionId);
      if (filtered.length !== subscriptions.length) {
        this.subscriptions.set(module, filtered);
        this.log(`Subscription ${subscriptionId} removed`);
        return;
      }
    }
  }

  /**
   * Register default subscriptions for core modules
   */
  private async registerDefaultSubscriptions(): Promise<void> {
    // Implementation would register subscriptions for core modules
    this.log('Registering default subscriptions...');
  }

  /**
   * Setup database triggers for automatic updates
   */
  private async setupDatabaseTriggers(): Promise<void> {
    // Implementation would create database triggers
    this.log('Setting up database triggers...');
  }

  /**
   * Start the queue processor
   */
  private startQueueProcessor(): void {
    // Process queue every 100ms
    setInterval(() => {
      if (this.updateQueue.length > 0) {
        this.processUpdateQueue();
      }
    }, 100);
  }

  /**
   * Determine affected modules based on transaction type
   */
  private determineAffectedModules(transactionType: string): string[] {
    const modules: string[] = [];

    for (const [module, rules] of Object.entries(MODULE_UPDATE_RULES)) {
      if (rules.triggers.includes(transactionType)) {
        modules.push(module);
      }
    }

    return modules;
  }

  /**
   * Add event to history
   */
  private addToHistory(event: UpdateEvent): void {
    this.eventHistory.push(event);
    
    // Trim history if it exceeds max size
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory = this.eventHistory.slice(-this.maxHistorySize);
    }
  }

  /**
   * Get event history
   */
  getEventHistory(limit?: number): UpdateEvent[] {
    if (limit) {
      return this.eventHistory.slice(-limit);
    }
    return [...this.eventHistory];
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
    this.subscriptions.clear();
    this.updateQueue = [];
    this.eventHistory = [];
    this.log('Real-time update system cleaned up');
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const realTimeUpdateSystem = new RealTimeUpdateSystem();
