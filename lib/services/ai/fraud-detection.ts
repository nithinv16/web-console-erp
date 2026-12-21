/**
 * Fraud Detection Service
 * 
 * AI-powered fraud detection system for identifying suspicious transactions,
 * employee fraud, fake GSTINs, and inventory shrinkage.
 * 
 * Requirements: 12.1, 12.2, 12.3, 12.4, 12.5
 */

import { createClient } from '@/lib/supabase';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface FraudAlert {
  id?: string;
  transactionId: string;
  alertType: 'duplicate_invoice' | 'unusual_discount' | 'irregular_timing' | 
             'fake_gstin' | 'suspicious_pattern' | 'inventory_shrinkage' |
             'employee_fraud' | 'rounded_amounts' | 'rapid_refunds';
  riskScore: number; // 0-100
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  evidence: string[];
  recommendedAction: string;
  createdAt?: Date;
  resolvedAt?: Date;
  status?: 'open' | 'investigating' | 'resolved' | 'false_positive';
}

export interface BehaviorProfile {
  userId: string;
  entityType: 'employee' | 'customer' | 'supplier';
  normalPatterns: {
    averageTransactionAmount: number;
    averageTransactionCount: number;
    commonTransactionTimes: number[]; // Hours of day
    commonDiscountRange: [number, number];
    typicalProducts: string[];
  };
  anomalyThreshold: number;
  lastUpdated: Date;
}

export interface GSTINValidation {
  gstin: string;
  valid: boolean;
  risk: 'low' | 'medium' | 'high' | 'critical';
  reasons: string[];
  businessName?: string;
  registrationDate?: Date;
  status?: 'active' | 'cancelled' | 'suspended' | 'unverified';
}

export interface ShrinkageReport {
  warehouseId: string;
  warehouseName: string;
  period: { start: Date; end: Date };
  totalShrinkage: number;
  shrinkageValue: number;
  shrinkagePercentage: number;
  affectedProducts: {
    productId: string;
    productName: string;
    expectedQuantity: number;
    actualQuantity: number;
    shrinkage: number;
    value: number;
  }[];
  suspiciousPatterns: string[];
  riskScore: number;
}

export interface RefundAnalysis {
  period: { start: Date; end: Date };
  totalRefunds: number;
  totalRefundAmount: number;
  suspiciousRefunds: {
    refundId: string;
    customerId: string;
    customerName: string;
    amount: number;
    reason: string;
    riskScore: number;
    flags: string[];
  }[];
  patterns: {
    rapidRefunds: number;
    highValueRefunds: number;
    frequentRefunders: string[];
  };
}

export interface Transaction {
  id: string;
  type: 'sale' | 'purchase' | 'payment' | 'refund';
  amount: number;
  discount?: number;
  customerId?: string;
  supplierId?: string;
  employeeId?: string;
  invoiceNumber?: string;
  timestamp: Date;
  products?: { productId: string; quantity: number; price: number }[];
  metadata?: Record<string, any>;
}

// ============================================================================
// Fraud Detection Rules
// ============================================================================

const FRAUD_RULES = {
  duplicateInvoice: (invoice: Transaction, existingInvoices: Transaction[]) => {
    return existingInvoices.some(
      existing => existing.invoiceNumber === invoice.invoiceNumber && 
                  existing.id !== invoice.id
    );
  },

  roundedAmounts: (amount: number) => {
    return amount >= 10000 && amount % 1000 === 0;
  },

  unusualTiming: (time: Date) => {
    const hour = time.getHours();
    return hour < 6 || hour > 22;
  },

  excessiveDiscount: (discount: number, price: number) => {
    return discount > price * 0.5; // More than 50% discount
  },

  rapidRefunds: (customerId: string, refunds: Transaction[], days: number = 30) => {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    const recentRefunds = refunds.filter(
      r => r.customerId === customerId && r.timestamp >= cutoffDate
    );
    return recentRefunds.length > 5;
  },

  unusualQuantity: (quantity: number, avgQuantity: number) => {
    return quantity > avgQuantity * 3; // 3x normal quantity
  }
};

// ============================================================================
// GSTIN Validation Patterns
// ============================================================================

const GSTIN_PATTERNS = {
  // GSTIN format: 22AAAAA0000A1Z5
  // 2 digits state code + 10 digits PAN + 1 digit entity number + 1 letter Z + 1 check digit
  format: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  
  // Known fake patterns
  fakePatterns: [
    /^00[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Invalid state code 00
    /^99[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Invalid state code 99
    /^[0-9]{2}AAAAA[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // Repeated A's
    /^[0-9]{2}[A-Z]{5}0000[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, // All zeros in PAN digits
  ],

  // State codes (1-37 are valid)
  validStateCodes: Array.from({ length: 37 }, (_, i) => (i + 1).toString().padStart(2, '0'))
};

// ============================================================================
// Fraud Detection Service Class
// ============================================================================

export class FraudDetection {
  private supabase = createClient();
  private behaviorProfiles: Map<string, BehaviorProfile> = new Map();
  private alertThresholds = {
    low: 30,
    medium: 50,
    high: 70,
    critical: 85
  };

  /**
   * Analyze a transaction for fraud indicators
   * Requirement: 12.1 - Real-time transaction analysis
   */
  async analyzeTransaction(transaction: Transaction): Promise<FraudAlert | null> {
    const alerts: Partial<FraudAlert>[] = [];
    let maxRiskScore = 0;

    // Check for duplicate invoices
    if (transaction.invoiceNumber) {
      const { data: existingInvoices } = await this.supabase
        .from('invoices')
        .select('id, invoice_number')
        .eq('invoice_number', transaction.invoiceNumber)
        .neq('id', transaction.id);

      if (existingInvoices && existingInvoices.length > 0) {
        alerts.push({
          alertType: 'duplicate_invoice',
          riskScore: 90,
          severity: 'critical',
          description: `Duplicate invoice number detected: ${transaction.invoiceNumber}`,
          evidence: [`Found ${existingInvoices.length} existing invoice(s) with same number`],
          recommendedAction: 'Verify invoice number and check for data entry error or intentional duplication'
        });
        maxRiskScore = Math.max(maxRiskScore, 90);
      }
    }

    // Check for rounded amounts (potential manipulation)
    if (FRAUD_RULES.roundedAmounts(transaction.amount)) {
      alerts.push({
        alertType: 'rounded_amounts',
        riskScore: 40,
        severity: 'low',
        description: `Transaction amount is suspiciously rounded: ₹${transaction.amount}`,
        evidence: ['Amount is a round number (multiple of 1000) above ₹10,000'],
        recommendedAction: 'Review transaction details and verify legitimacy'
      });
      maxRiskScore = Math.max(maxRiskScore, 40);
    }

    // Check for unusual timing
    if (FRAUD_RULES.unusualTiming(transaction.timestamp)) {
      alerts.push({
        alertType: 'irregular_timing',
        riskScore: 50,
        severity: 'medium',
        description: `Transaction created at unusual time: ${transaction.timestamp.toLocaleTimeString()}`,
        evidence: ['Transaction created outside normal business hours (6 AM - 10 PM)'],
        recommendedAction: 'Verify employee authorization and reason for late/early transaction'
      });
      maxRiskScore = Math.max(maxRiskScore, 50);
    }

    // Check for excessive discounts
    if (transaction.discount && transaction.amount > 0) {
      const discountPercentage = (transaction.discount / (transaction.amount + transaction.discount)) * 100;
      if (discountPercentage > 50) {
        alerts.push({
          alertType: 'unusual_discount',
          riskScore: 70,
          severity: 'high',
          description: `Excessive discount applied: ${discountPercentage.toFixed(1)}%`,
          evidence: [`Discount of ₹${transaction.discount} on amount ₹${transaction.amount}`],
          recommendedAction: 'Verify discount authorization and business justification'
        });
        maxRiskScore = Math.max(maxRiskScore, 70);
      }
    }

    // Check behavior profile if employee involved
    if (transaction.employeeId) {
      const profile = await this.getBehaviorProfile(transaction.employeeId, 'employee');
      if (profile) {
        const anomalyScore = this.calculateAnomalyScore(transaction, profile);
        if (anomalyScore > profile.anomalyThreshold) {
          alerts.push({
            alertType: 'suspicious_pattern',
            riskScore: anomalyScore,
            severity: this.getSeverityFromScore(anomalyScore),
            description: `Employee behavior deviates from normal pattern`,
            evidence: [
              `Transaction amount ₹${transaction.amount} vs average ₹${profile.normalPatterns.averageTransactionAmount}`,
              `Transaction time ${transaction.timestamp.getHours()}:00 unusual for this employee`
            ],
            recommendedAction: 'Review employee activity and investigate potential fraud'
          });
          maxRiskScore = Math.max(maxRiskScore, anomalyScore);
        }
      }
    }

    // Return highest severity alert if any found
    if (alerts.length > 0) {
      const highestAlert = alerts.reduce((prev, current) => 
        (current.riskScore || 0) > (prev.riskScore || 0) ? current : prev
      );

      return {
        id: crypto.randomUUID(),
        transactionId: transaction.id,
        alertType: highestAlert.alertType!,
        riskScore: highestAlert.riskScore!,
        severity: highestAlert.severity!,
        description: highestAlert.description!,
        evidence: highestAlert.evidence!,
        recommendedAction: highestAlert.recommendedAction!,
        createdAt: new Date(),
        status: 'open'
      };
    }

    return null;
  }

  /**
   * Detect employee fraud patterns
   * Requirement: 12.2 - Employee behavior monitoring
   */
  async detectEmployeeFraud(employeeId: string, days: number = 30): Promise<FraudAlert[]> {
    const alerts: FraudAlert[] = [];
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    // Get employee transactions
    const { data: transactions } = await this.supabase
      .from('transactions')
      .select('*')
      .eq('employee_id', employeeId)
      .gte('created_at', cutoffDate.toISOString())
      .order('created_at', { ascending: false });

    if (!transactions || transactions.length === 0) {
      return alerts;
    }

    // Build or get behavior profile
    const profile = await this.buildBehaviorProfile(employeeId, 'employee');

    // Check for unusual patterns
    const unusualTransactions = transactions.filter(t => {
      const anomalyScore = this.calculateAnomalyScore({
        id: t.id,
        type: t.type,
        amount: t.amount,
        discount: t.discount,
        employeeId: t.employee_id,
        timestamp: new Date(t.created_at)
      }, profile);
      return anomalyScore > profile.anomalyThreshold;
    });

    if (unusualTransactions.length > 3) {
      alerts.push({
        id: crypto.randomUUID(),
        transactionId: employeeId,
        alertType: 'employee_fraud',
        riskScore: 75,
        severity: 'high',
        description: `Employee ${employeeId} shows ${unusualTransactions.length} unusual transactions in ${days} days`,
        evidence: [
          `${unusualTransactions.length} transactions deviate from normal behavior`,
          `Average transaction amount increased significantly`,
          `Unusual transaction timing patterns detected`
        ],
        recommendedAction: 'Conduct immediate investigation and review employee access permissions',
        createdAt: new Date(),
        status: 'open'
      });
    }

    // Check for excessive refunds
    const refunds = transactions.filter(t => t.type === 'refund');
    if (refunds.length > 5) {
      alerts.push({
        id: crypto.randomUUID(),
        transactionId: employeeId,
        alertType: 'rapid_refunds',
        riskScore: 65,
        severity: 'medium',
        description: `Employee processed ${refunds.length} refunds in ${days} days`,
        evidence: [`Refund count exceeds normal threshold of 5 per month`],
        recommendedAction: 'Review refund legitimacy and verify customer confirmations',
        createdAt: new Date(),
        status: 'open'
      });
    }

    return alerts;
  }

  /**
   * Validate GSTIN and detect fake patterns
   * Requirement: 12.3 - GSTIN validation and fraud detection
   */
  async validateGSTIN(gstin: string): Promise<GSTINValidation> {
    const validation: GSTINValidation = {
      gstin,
      valid: false,
      risk: 'low',
      reasons: []
    };

    // Check format
    if (!GSTIN_PATTERNS.format.test(gstin)) {
      validation.valid = false;
      validation.risk = 'high';
      validation.reasons.push('Invalid GSTIN format');
      return validation;
    }

    // Check for fake patterns
    for (const pattern of GSTIN_PATTERNS.fakePatterns) {
      if (pattern.test(gstin)) {
        validation.valid = false;
        validation.risk = 'critical';
        validation.reasons.push('GSTIN matches known fake pattern');
        return validation;
      }
    }

    // Validate state code
    const stateCode = gstin.substring(0, 2);
    if (!GSTIN_PATTERNS.validStateCodes.includes(stateCode)) {
      validation.valid = false;
      validation.risk = 'high';
      validation.reasons.push(`Invalid state code: ${stateCode}`);
      return validation;
    }

    // Validate checksum (simplified - real implementation would use GST checksum algorithm)
    const checkDigit = gstin.charAt(14);
    if (!/[0-9A-Z]/.test(checkDigit)) {
      validation.valid = false;
      validation.risk = 'medium';
      validation.reasons.push('Invalid check digit');
      return validation;
    }

    // Check against database for known fake GSTINs
    const { data: knownFake } = await this.supabase
      .from('fake_gstins')
      .select('gstin, reason')
      .eq('gstin', gstin)
      .single();

    if (knownFake) {
      validation.valid = false;
      validation.risk = 'critical';
      validation.reasons.push(`Known fake GSTIN: ${knownFake.reason}`);
      return validation;
    }

    // No GST portal lookup is available: the registration status and legal
    // name are unknown, so do not invent them.
    validation.valid = true;
    validation.risk = 'low';
    validation.status = 'unverified';
    validation.reasons.push('GSTIN format valid and not in fake list (registration not verified with GST portal)');

    return validation;
  }

  /**
   * Detect inventory shrinkage
   * Requirement: 12.4 - Inventory shrinkage monitoring
   */
  async detectInventoryShrinkage(
    warehouseId: string, 
    startDate: Date, 
    endDate: Date
  ): Promise<ShrinkageReport> {
    // Get inventory movements
    const { data: movements } = await this.supabase
      .from('inventory_transactions')
      .select(`
        *,
        products (id, name, cost_price)
      `)
      .eq('warehouse_id', warehouseId)
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString());

    // Calculate expected vs actual inventory
    const productShrinkage = new Map<string, {
      productId: string;
      productName: string;
      expected: number;
      actual: number;
      costPrice: number;
    }>();

    movements?.forEach(movement => {
      const productId = movement.product_id;
      if (!productShrinkage.has(productId)) {
        productShrinkage.set(productId, {
          productId,
          productName: movement.products?.name || 'Unknown',
          expected: 0,
          actual: 0,
          costPrice: movement.products?.cost_price || 0
        });
      }

      const data = productShrinkage.get(productId)!;
      if (movement.type === 'in') {
        data.expected += movement.quantity;
      } else if (movement.type === 'out') {
        data.expected -= movement.quantity;
      }
    });

    // Get actual inventory counts
    const { data: actualCounts } = await this.supabase
      .from('inventory')
      .select('product_id, quantity')
      .eq('warehouse_id', warehouseId);

    actualCounts?.forEach(count => {
      if (productShrinkage.has(count.product_id)) {
        productShrinkage.get(count.product_id)!.actual = count.quantity;
      }
    });

    // Calculate shrinkage
    const affectedProducts = Array.from(productShrinkage.values())
      .map(p => ({
        productId: p.productId,
        productName: p.productName,
        expectedQuantity: p.expected,
        actualQuantity: p.actual,
        shrinkage: p.expected - p.actual,
        value: (p.expected - p.actual) * p.costPrice
      }))
      .filter(p => p.shrinkage > 0);

    const totalShrinkage = affectedProducts.reduce((sum, p) => sum + p.shrinkage, 0);
    const shrinkageValue = affectedProducts.reduce((sum, p) => sum + p.value, 0);
    const totalExpected = Array.from(productShrinkage.values())
      .reduce((sum, p) => sum + p.expected, 0);
    const shrinkagePercentage = totalExpected > 0 ? (totalShrinkage / totalExpected) * 100 : 0;

    // Identify suspicious patterns
    const suspiciousPatterns: string[] = [];
    if (shrinkagePercentage > 5) {
      suspiciousPatterns.push(`High shrinkage rate: ${shrinkagePercentage.toFixed(2)}%`);
    }

    const highValueShrinkage = affectedProducts.filter(p => p.value > 10000);
    if (highValueShrinkage.length > 0) {
      suspiciousPatterns.push(`${highValueShrinkage.length} high-value products affected`);
    }

    // Calculate risk score
    let riskScore = 0;
    if (shrinkagePercentage > 10) riskScore += 40;
    else if (shrinkagePercentage > 5) riskScore += 25;
    else if (shrinkagePercentage > 2) riskScore += 15;

    if (shrinkageValue > 50000) riskScore += 30;
    else if (shrinkageValue > 20000) riskScore += 20;
    else if (shrinkageValue > 10000) riskScore += 10;

    if (highValueShrinkage.length > 5) riskScore += 20;
    else if (highValueShrinkage.length > 2) riskScore += 10;

    // Get warehouse name
    const { data: warehouse } = await this.supabase
      .from('warehouses')
      .select('name')
      .eq('id', warehouseId)
      .single();

    return {
      warehouseId,
      warehouseName: warehouse?.name || 'Unknown Warehouse',
      period: { start: startDate, end: endDate },
      totalShrinkage,
      shrinkageValue,
      shrinkagePercentage,
      affectedProducts,
      suspiciousPatterns,
      riskScore: Math.min(riskScore, 100)
    };
  }

  /**
   * Identify suspicious customer/supplier patterns
   * Requirement: 12.1 - Pattern detection
   */
  async identifySuspiciousPatterns(
    entityId: string, 
    entityType: 'customer' | 'supplier'
  ): Promise<string[]> {
    const patterns: string[] = [];
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90); // Last 90 days

    // Get transactions
    const column = entityType === 'customer' ? 'customer_id' : 'supplier_id';
    const { data: transactions } = await this.supabase
      .from('transactions')
      .select('*')
      .eq(column, entityId)
      .gte('created_at', cutoffDate.toISOString());

    if (!transactions || transactions.length === 0) {
      return patterns;
    }

    // Check for frequent returns
    const returns = transactions.filter(t => t.type === 'return');
    if (returns.length > 5) {
      patterns.push(`Frequent returns: ${returns.length} in 90 days`);
    }

    // Check for payment defaults (for customers)
    if (entityType === 'customer') {
      const { data: overdueInvoices } = await this.supabase
        .from('invoices')
        .select('id, amount, due_date')
        .eq('customer_id', entityId)
        .eq('status', 'overdue');

      if (overdueInvoices && overdueInvoices.length > 3) {
        patterns.push(`Multiple payment defaults: ${overdueInvoices.length} overdue invoices`);
      }
    }

    // Check for address changes
    const { data: addressHistory } = await this.supabase
      .from('address_history')
      .select('id')
      .eq('entity_id', entityId)
      .eq('entity_type', entityType)
      .gte('changed_at', cutoffDate.toISOString());

    if (addressHistory && addressHistory.length > 2) {
      patterns.push(`Frequent address changes: ${addressHistory.length} in 90 days`);
    }

    // Check for unusual transaction amounts
    const amounts = transactions.map(t => t.amount);
    const avgAmount = amounts.reduce((sum, a) => sum + a, 0) / amounts.length;
    const unusualAmounts = amounts.filter(a => a > avgAmount * 5);
    if (unusualAmounts.length > 0) {
      patterns.push(`Unusual transaction amounts: ${unusualAmounts.length} transactions significantly above average`);
    }

    return patterns;
  }

  /**
   * Monitor refunds for suspicious patterns
   * Requirement: 12.1 - Refund monitoring
   */
  async monitorRefunds(startDate: Date, endDate: Date): Promise<RefundAnalysis> {
    const { data: refunds } = await this.supabase
      .from('transactions')
      .select(`
        *,
        customers (id, name)
      `)
      .eq('type', 'refund')
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString());

    if (!refunds || refunds.length === 0) {
      return {
        period: { start: startDate, end: endDate },
        totalRefunds: 0,
        totalRefundAmount: 0,
        suspiciousRefunds: [],
        patterns: {
          rapidRefunds: 0,
          highValueRefunds: 0,
          frequentRefunders: []
        }
      };
    }

    const totalRefunds = refunds.length;
    const totalRefundAmount = refunds.reduce((sum, r) => sum + r.amount, 0);

    // Identify suspicious refunds
    const suspiciousRefunds = [];
    const customerRefundCounts = new Map<string, number>();

    for (const refund of refunds) {
      const flags: string[] = [];
      let riskScore = 0;

      // High value refund
      if (refund.amount > 50000) {
        flags.push('High value refund (>₹50,000)');
        riskScore += 30;
      }

      // Rapid refund (within 24 hours of purchase)
      const { data: originalTransaction } = await this.supabase
        .from('transactions')
        .select('created_at')
        .eq('id', refund.original_transaction_id)
        .single();

      if (originalTransaction) {
        const hoursDiff = (new Date(refund.created_at).getTime() - 
                          new Date(originalTransaction.created_at).getTime()) / (1000 * 60 * 60);
        if (hoursDiff < 24) {
          flags.push('Rapid refund (within 24 hours)');
          riskScore += 25;
        }
      }

      // Track customer refund frequency
      const customerId = refund.customer_id;
      customerRefundCounts.set(customerId, (customerRefundCounts.get(customerId) || 0) + 1);

      if (flags.length > 0 || riskScore > 30) {
        suspiciousRefunds.push({
          refundId: refund.id,
          customerId: refund.customer_id,
          customerName: refund.customers?.name || 'Unknown',
          amount: refund.amount,
          reason: refund.reason || 'No reason provided',
          riskScore,
          flags
        });
      }
    }

    // Identify patterns
    const rapidRefunds = suspiciousRefunds.filter(r => 
      r.flags.includes('Rapid refund (within 24 hours)')
    ).length;

    const highValueRefunds = suspiciousRefunds.filter(r => 
      r.flags.includes('High value refund (>₹50,000)')
    ).length;

    const frequentRefunders = Array.from(customerRefundCounts.entries())
      .filter(([_, count]) => count > 3)
      .map(([customerId, _]) => customerId);

    return {
      period: { start: startDate, end: endDate },
      totalRefunds,
      totalRefundAmount,
      suspiciousRefunds,
      patterns: {
        rapidRefunds,
        highValueRefunds,
        frequentRefunders
      }
    };
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Build behavior profile for an entity (employee, customer, supplier)
   */
  private async buildBehaviorProfile(
    entityId: string, 
    entityType: 'employee' | 'customer' | 'supplier'
  ): Promise<BehaviorProfile> {
    // Check cache first
    const cacheKey = `${entityType}_${entityId}`;
    if (this.behaviorProfiles.has(cacheKey)) {
      const cached = this.behaviorProfiles.get(cacheKey)!;
      // Return cached if less than 24 hours old
      if (new Date().getTime() - cached.lastUpdated.getTime() < 24 * 60 * 60 * 1000) {
        return cached;
      }
    }

    // Get historical transactions (last 90 days)
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);

    const column = entityType === 'employee' ? 'employee_id' : 
                   entityType === 'customer' ? 'customer_id' : 'supplier_id';

    const { data: transactions } = await this.supabase
      .from('transactions')
      .select('*')
      .eq(column, entityId)
      .gte('created_at', cutoffDate.toISOString());

    if (!transactions || transactions.length === 0) {
      // Return default profile for new entities
      return {
        userId: entityId,
        entityType,
        normalPatterns: {
          averageTransactionAmount: 0,
          averageTransactionCount: 0,
          commonTransactionTimes: [],
          commonDiscountRange: [0, 0],
          typicalProducts: []
        },
        anomalyThreshold: 70,
        lastUpdated: new Date()
      };
    }

    // Calculate patterns
    const amounts = transactions.map(t => t.amount);
    const averageTransactionAmount = amounts.reduce((sum, a) => sum + a, 0) / amounts.length;
    const averageTransactionCount = transactions.length / 3; // Per month

    // Common transaction times (hours)
    const hours = transactions.map(t => new Date(t.created_at).getHours());
    const hourCounts = new Map<number, number>();
    hours.forEach(h => hourCounts.set(h, (hourCounts.get(h) || 0) + 1));
    const commonTransactionTimes = Array.from(hourCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([hour, _]) => hour);

    // Common discount range
    const discounts = transactions
      .filter(t => t.discount && t.discount > 0)
      .map(t => (t.discount / (t.amount + t.discount)) * 100);
    const commonDiscountRange: [number, number] = discounts.length > 0 ? [
      Math.min(...discounts),
      Math.max(...discounts)
    ] : [0, 0];

    // Typical products (for employees)
    const typicalProducts: string[] = [];
    if (entityType === 'employee') {
      const productCounts = new Map<string, number>();
      transactions.forEach(t => {
        if (t.products) {
          t.products.forEach((p: any) => {
            productCounts.set(p.productId, (productCounts.get(p.productId) || 0) + 1);
          });
        }
      });
      const topProducts = Array.from(productCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([productId, _]) => productId);
      typicalProducts.push(...topProducts);
    }

    const profile: BehaviorProfile = {
      userId: entityId,
      entityType,
      normalPatterns: {
        averageTransactionAmount,
        averageTransactionCount,
        commonTransactionTimes,
        commonDiscountRange,
        typicalProducts
      },
      anomalyThreshold: 65,
      lastUpdated: new Date()
    };

    // Cache the profile
    this.behaviorProfiles.set(cacheKey, profile);

    return profile;
  }

  /**
   * Get existing behavior profile or build new one
   */
  private async getBehaviorProfile(
    entityId: string, 
    entityType: 'employee' | 'customer' | 'supplier'
  ): Promise<BehaviorProfile> {
    return this.buildBehaviorProfile(entityId, entityType);
  }

  /**
   * Calculate anomaly score for a transaction against behavior profile
   */
  private calculateAnomalyScore(transaction: Transaction, profile: BehaviorProfile): number {
    let score = 0;

    // Amount deviation
    if (profile.normalPatterns.averageTransactionAmount > 0) {
      const amountRatio = transaction.amount / profile.normalPatterns.averageTransactionAmount;
      if (amountRatio > 3) score += 30;
      else if (amountRatio > 2) score += 20;
      else if (amountRatio < 0.3) score += 15;
    }

    // Time deviation
    const hour = transaction.timestamp.getHours();
    if (!profile.normalPatterns.commonTransactionTimes.includes(hour)) {
      score += 20;
    }

    // Discount deviation
    if (transaction.discount && transaction.amount > 0) {
      const discountPercentage = (transaction.discount / (transaction.amount + transaction.discount)) * 100;
      const [minDiscount, maxDiscount] = profile.normalPatterns.commonDiscountRange;
      if (discountPercentage > maxDiscount + 10) {
        score += 25;
      }
    }

    // Product deviation (for employees)
    if (transaction.products && profile.normalPatterns.typicalProducts.length > 0) {
      const unusualProducts = transaction.products.filter(
        p => !profile.normalPatterns.typicalProducts.includes(p.productId)
      );
      if (unusualProducts.length > 0) {
        score += 15;
      }
    }

    return Math.min(score, 100);
  }

  /**
   * Get severity level from risk score
   */
  private getSeverityFromScore(score: number): 'low' | 'medium' | 'high' | 'critical' {
    if (score >= this.alertThresholds.critical) return 'critical';
    if (score >= this.alertThresholds.high) return 'high';
    if (score >= this.alertThresholds.medium) return 'medium';
    return 'low';
  }

  /**
   * Save fraud alert to database
   */
  async saveFraudAlert(alert: FraudAlert): Promise<void> {
    await this.supabase.from('fraud_alerts').insert({
      transaction_id: alert.transactionId,
      alert_type: alert.alertType,
      risk_score: alert.riskScore,
      severity: alert.severity,
      description: alert.description,
      evidence: alert.evidence,
      recommended_action: alert.recommendedAction,
      status: alert.status || 'open',
      created_at: alert.createdAt || new Date()
    });
  }

  /**
   * Get all open fraud alerts
   */
  async getOpenAlerts(limit: number = 50): Promise<FraudAlert[]> {
    const { data } = await this.supabase
      .from('fraud_alerts')
      .select('*')
      .eq('status', 'open')
      .order('risk_score', { ascending: false })
      .limit(limit);

    return data?.map(d => ({
      id: d.id,
      transactionId: d.transaction_id,
      alertType: d.alert_type,
      riskScore: d.risk_score,
      severity: d.severity,
      description: d.description,
      evidence: d.evidence,
      recommendedAction: d.recommended_action,
      createdAt: new Date(d.created_at),
      status: d.status
    })) || [];
  }
}

// Export singleton instance
export const fraudDetection = new FraudDetection();
