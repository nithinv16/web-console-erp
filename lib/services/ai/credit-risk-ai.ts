/**
 * Credit Risk AI Service
 * 
 * Provides AI-powered credit risk assessment and payment prediction for Indian MSMEs.
 * Features:
 * - Credit scoring (0-100) based on payment history
 * - Payment delay prediction
 * - Credit limit recommendations
 * - DSO (Days Sales Outstanding) calculation and tracking
 * - Real-time credit checks
 * 
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6
 */

import { BaseAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';
import { createClient } from '@/lib/supabase';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface CreditScore {
  customerId: string;
  score: number; // 0-100
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  recommendedCreditLimit: number;
  paymentBehavior: 'excellent' | 'good' | 'average' | 'poor';
  dso: number; // Days Sales Outstanding
  defaultProbability: number;
  factors: CreditScoreFactors;
  calculatedAt: Date;
}

export interface CreditScoreFactors {
  paymentHistoryScore: number;
  orderFrequencyScore: number;
  orderValueScore: number;
  delayPatternScore: number;
  relationshipDurationScore: number;
}

export interface PaymentPrediction {
  invoiceId: string;
  predictedPaymentDate: Date;
  delayProbability: number;
  expectedDelay: number; // days
  confidence: number;
  factors: PaymentPredictionFactors;
}

export interface PaymentPredictionFactors {
  historicalDelayPattern: number;
  customerPaymentBehavior: number;
  invoiceAmount: number;
  seasonalFactor: number;
}

export interface CreditTerms {
  creditLimit: number;
  paymentDays: number;
  earlyPaymentDiscount: number;
  latePaymentPenalty: number;
  requiresApproval: boolean;
}

export interface CreditCheckResult {
  approved: boolean;
  reason?: string;
  availableCredit: number;
  currentOutstanding: number;
  creditLimit: number;
  riskLevel: string;
}

export interface PaymentHistory {
  invoiceId: string;
  invoiceDate: Date;
  dueDate: Date;
  paidDate: Date | null;
  amount: number;
  daysDelayed: number;
  isPaid: boolean;
}

export interface DSOMetrics {
  currentDSO: number;
  previousDSO: number;
  trend: 'improving' | 'stable' | 'deteriorating';
  industryBenchmark: number;
  alertLevel: 'none' | 'warning' | 'critical';
}

// ============================================================================
// Credit Risk AI Service
// ============================================================================

export class CreditRiskAI extends BaseAIService {
  constructor() {
    super({
      serviceName: 'CreditRiskAI',
      modelType: 'credit_scoring',
      enableLogging: true,
      enableMonitoring: true,
      retryAttempts: 3,
      fallbackEnabled: true,
    });
  }

  // ============================================================================
  // Public Methods
  // ============================================================================

  /**
   * Calculate credit score for a customer (Requirement 5.1, 5.2)
   */
  async calculateCreditScore(customerId: string, companyId: string): Promise<CreditScore> {
    const input: AIPredictionInput = {
      data: { customerId, companyId },
      context: { operation: 'credit_scoring' },
      userId: undefined,
      companyId,
    };

    const result = await this.predict(input);
    return result.prediction as CreditScore;
  }

  /**
   * Predict payment delay for an invoice (Requirement 5.3, 5.4)
   */
  async predictPaymentDelay(invoiceId: string, companyId: string): Promise<PaymentPrediction> {
    const input: AIPredictionInput = {
      data: { invoiceId, companyId },
      context: { operation: 'payment_prediction' },
      userId: undefined,
      companyId,
    };

    const result = await this.predict(input);
    return result.prediction as PaymentPrediction;
  }

  /**
   * Recommend credit terms for a customer (Requirement 5.5)
   */
  async recommendCreditTerms(
    customerId: string,
    orderValue: number,
    companyId: string
  ): Promise<CreditTerms> {
    const creditScore = await this.calculateCreditScore(customerId, companyId);

    // Determine credit terms based on score and risk level
    const terms: CreditTerms = {
      creditLimit: creditScore.recommendedCreditLimit,
      paymentDays: this.determinePaymentDays(creditScore.riskLevel),
      earlyPaymentDiscount: this.calculateEarlyPaymentDiscount(creditScore.score),
      latePaymentPenalty: this.calculateLatePaymentPenalty(creditScore.riskLevel),
      requiresApproval: orderValue > creditScore.recommendedCreditLimit || creditScore.riskLevel === 'critical',
    };

    return terms;
  }

  /**
   * Perform real-time credit check (Requirement 5.5)
   */
  async checkCreditLimit(
    customerId: string,
    orderValue: number,
    companyId: string
  ): Promise<CreditCheckResult> {
    // Get credit score
    const creditScore = await this.calculateCreditScore(customerId, companyId);

    // Get current outstanding
    const supabase = createClient();
    const { data: outstandingData } = await supabase
      .from('invoices')
      .select('total_amount')
      .eq('customer_id', customerId)
      .eq('company_id', companyId)
      .eq('payment_status', 'pending')
      .not('status', 'eq', 'cancelled');

    const currentOutstanding = outstandingData?.reduce((sum: number, inv: any) => sum + inv.total_amount, 0) || 0;
    const availableCredit = Math.max(0, creditScore.recommendedCreditLimit - currentOutstanding);

    const approved = orderValue <= availableCredit && creditScore.riskLevel !== 'critical';

    return {
      approved,
      reason: !approved
        ? orderValue > availableCredit
          ? `Insufficient credit. Available: ₹${availableCredit.toFixed(2)}, Required: ₹${orderValue.toFixed(2)}`
          : 'Customer has critical risk level'
        : undefined,
      availableCredit,
      currentOutstanding,
      creditLimit: creditScore.recommendedCreditLimit,
      riskLevel: creditScore.riskLevel,
    };
  }

  /**
   * Calculate DSO (Days Sales Outstanding) for a customer (Requirement 5.6)
   */
  async calculateDSO(customerId: string, companyId: string, days: number = 90): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const supabase = createClient();
    const { data: invoices } = await supabase
      .from('invoices')
      .select('invoice_date, due_date, paid_date, total_amount')
      .eq('customer_id', customerId)
      .eq('company_id', companyId)
      .gte('invoice_date', cutoffDate.toISOString())
      .order('invoice_date', { ascending: false });

    if (!invoices || invoices.length === 0) {
      return 0;
    }

    let totalDaysOutstanding = 0;
    let totalAmount = 0;

    for (const invoice of invoices) {
      const invoiceDate = new Date(invoice.invoice_date);
      const paidDate = invoice.paid_date ? new Date(invoice.paid_date) : new Date();
      const daysOutstanding = Math.floor((paidDate.getTime() - invoiceDate.getTime()) / (1000 * 60 * 60 * 24));
      
      totalDaysOutstanding += daysOutstanding * invoice.total_amount;
      totalAmount += invoice.total_amount;
    }

    return totalAmount > 0 ? Math.round(totalDaysOutstanding / totalAmount) : 0;
  }

  /**
   * Get DSO metrics with trend analysis (Requirement 5.6)
   */
  async getDSOMetrics(customerId: string, companyId: string): Promise<DSOMetrics> {
    const currentDSO = await this.calculateDSO(customerId, companyId, 90);
    const previousDSO = await this.calculateDSO(customerId, companyId, 180);

    // Industry benchmark for Indian MSMEs (typical 45-60 days)
    const industryBenchmark = 52;

    let trend: 'improving' | 'stable' | 'deteriorating';
    const dsoChange = currentDSO - previousDSO;
    if (Math.abs(dsoChange) < 5) {
      trend = 'stable';
    } else if (dsoChange < 0) {
      trend = 'improving';
    } else {
      trend = 'deteriorating';
    }

    let alertLevel: 'none' | 'warning' | 'critical';
    if (currentDSO > 90) {
      alertLevel = 'critical';
    } else if (currentDSO > 60) {
      alertLevel = 'warning';
    } else {
      alertLevel = 'none';
    }

    return {
      currentDSO,
      previousDSO,
      trend,
      industryBenchmark,
      alertLevel,
    };
  }

  /**
   * Prioritize collection efforts based on amount, aging, and recovery probability
   */
  async prioritizeCollections(companyId: string): Promise<Array<{
    invoiceId: string;
    customerId: string;
    customerName: string;
    amount: number;
    daysOverdue: number;
    recoveryProbability: number;
    priority: number;
  }>> {
    // Get all pending invoices
    const supabase = createClient();
    const { data: invoices } = await supabase
      .from('invoices')
      .select(`
        id,
        customer_id,
        customers (name),
        total_amount,
        due_date,
        invoice_date
      `)
      .eq('company_id', companyId)
      .eq('payment_status', 'pending')
      .not('status', 'eq', 'cancelled')
      .order('due_date', { ascending: true });

    if (!invoices || invoices.length === 0) {
      return [];
    }

    const today = new Date();
    const prioritizedInvoices = [];

    for (const invoice of invoices) {
      const dueDate = new Date(invoice.due_date);
      const daysOverdue = Math.max(0, Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)));

      // Get customer credit score for recovery probability
      const creditScore = await this.calculateCreditScore(invoice.customer_id, companyId);
      const recoveryProbability = this.calculateRecoveryProbability(creditScore, daysOverdue);

      // Calculate priority score (higher = more urgent)
      // Factors: amount (30%), days overdue (40%), recovery probability (30%)
      const amountScore = Math.min(100, (invoice.total_amount / 100000) * 100);
      const agingScore = Math.min(100, (daysOverdue / 90) * 100);
      const recoveryScore = recoveryProbability;

      const priority = Math.round(
        amountScore * 0.3 + agingScore * 0.4 + recoveryScore * 0.3
      );

      prioritizedInvoices.push({
        invoiceId: invoice.id,
        customerId: invoice.customer_id,
        customerName: (invoice.customers as any)?.name || 'Unknown',
        amount: invoice.total_amount,
        daysOverdue,
        recoveryProbability,
        priority,
      });
    }

    // Sort by priority (highest first)
    return prioritizedInvoices.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Identify customers at risk of default (Requirement 5.4)
   */
  async identifyDefaultRisk(companyId: string): Promise<Array<{
    customerId: string;
    customerName: string;
    riskLevel: string;
    defaultProbability: number;
    outstandingAmount: number;
    recommendedAction: string;
  }>> {
    // Get all customers with outstanding invoices
    const supabase = createClient();
    const { data: customers } = await supabase
      .from('customers')
      .select(`
        id,
        name,
        invoices!inner (
          total_amount,
          payment_status
        )
      `)
      .eq('company_id', companyId)
      .eq('invoices.payment_status', 'pending');

    if (!customers || customers.length === 0) {
      return [];
    }

    const riskyCustomers = [];

    for (const customer of customers) {
      const creditScore = await this.calculateCreditScore(customer.id, companyId);

      // Only include medium, high, and critical risk customers
      if (creditScore.riskLevel === 'low') continue;

      const outstandingAmount = (customer.invoices as any[])
        .reduce((sum: number, inv: any) => sum + inv.total_amount, 0);

      let recommendedAction = '';
      if (creditScore.riskLevel === 'critical') {
        recommendedAction = 'Immediate collection action required. Consider legal notice.';
      } else if (creditScore.riskLevel === 'high') {
        recommendedAction = 'Send urgent payment reminder. Call customer within 24 hours.';
      } else {
        recommendedAction = 'Send payment reminder. Monitor closely.';
      }

      riskyCustomers.push({
        customerId: customer.id,
        customerName: customer.name,
        riskLevel: creditScore.riskLevel,
        defaultProbability: creditScore.defaultProbability,
        outstandingAmount,
        recommendedAction,
      });
    }

    // Sort by default probability (highest first)
    return riskyCustomers.sort((a, b) => b.defaultProbability - a.defaultProbability);
  }

  // ============================================================================
  // Protected Methods (BaseAIService implementation)
  // ============================================================================

  protected async initialize(): Promise<void> {
    // Load model metadata if available
    await this.loadModelMetadata();
    this.isInitialized = true;
  }

  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    const { data, context } = input;

    if (context?.operation === 'credit_scoring') {
      return await this.executeCreditScoring(data.customerId, data.companyId);
    } else if (context?.operation === 'payment_prediction') {
      return await this.executePaymentPrediction(data.invoiceId, data.companyId);
    }

    throw new Error('Unknown operation type');
  }

  protected async fallback(input: AIPredictionInput, error: Error): Promise<AIPredictionOutput> {
    console.warn('Credit Risk AI fallback triggered:', error.message);

    const { data, context } = input;

    if (context?.operation === 'credit_scoring') {
      // Fallback: Use simple rule-based scoring
      return await this.executeRuleBasedCreditScoring(data.customerId, data.companyId);
    } else if (context?.operation === 'payment_prediction') {
      // Fallback: Use average payment delay
      return await this.executeRuleBasedPaymentPrediction(data.invoiceId, data.companyId);
    }

    return {
      prediction: null,
      confidence: 0,
      metadata: { error: error.message, fallbackUsed: true },
    };
  }

  // ============================================================================
  // Private Helper Methods - Credit Scoring
  // ============================================================================

  private async executeCreditScoring(customerId: string, companyId: string): Promise<AIPredictionOutput> {
    // Get payment history
    const paymentHistory = await this.getPaymentHistory(customerId, companyId);

    if (paymentHistory.length === 0) {
      // New customer - assign default score
      return {
        prediction: this.getDefaultCreditScore(customerId),
        confidence: 0.3,
      };
    }

    // Calculate credit score factors
    const factors = await this.calculateCreditScoreFactors(customerId, companyId, paymentHistory);

    // Calculate overall score (weighted average)
    const score = Math.round(
      factors.paymentHistoryScore * 0.40 +
      factors.orderFrequencyScore * 0.15 +
      factors.orderValueScore * 0.15 +
      factors.delayPatternScore * 0.20 +
      factors.relationshipDurationScore * 0.10
    );

    // Determine risk level
    const riskLevel = this.determineRiskLevel(score);

    // Calculate recommended credit limit
    const recommendedCreditLimit = this.calculateRecommendedCreditLimit(score, paymentHistory);

    // Determine payment behavior
    const paymentBehavior = this.determinePaymentBehavior(score);

    // Calculate DSO
    const dso = await this.calculateDSO(customerId, companyId);

    // Calculate default probability
    const defaultProbability = this.calculateDefaultProbability(score, factors);

    const creditScore: CreditScore = {
      customerId,
      score,
      riskLevel,
      recommendedCreditLimit,
      paymentBehavior,
      dso,
      defaultProbability,
      factors,
      calculatedAt: new Date(),
    };

    return {
      prediction: creditScore,
      confidence: this.calculateConfidence({
        dataQuality: paymentHistory.length >= 10 ? 1 : paymentHistory.length / 10,
        sampleSize: Math.min(1, paymentHistory.length / 20),
      }),
    };
  }

  private async executeRuleBasedCreditScoring(customerId: string, companyId: string): Promise<AIPredictionOutput> {
    // Simple rule-based fallback
    const paymentHistory = await this.getPaymentHistory(customerId, companyId);

    if (paymentHistory.length === 0) {
      return {
        prediction: this.getDefaultCreditScore(customerId),
        confidence: 0.3,
      };
    }

    // Calculate simple metrics
    const totalInvoices = paymentHistory.length;
    const paidOnTime = paymentHistory.filter(p => p.daysDelayed <= 0).length;
    const onTimeRate = paidOnTime / totalInvoices;

    // Simple scoring
    let score = 50; // Start at middle
    score += onTimeRate * 40; // Up to +40 for perfect payment
    score += Math.min(10, totalInvoices); // Up to +10 for transaction history

    const creditScore: CreditScore = {
      customerId,
      score: Math.round(score),
      riskLevel: this.determineRiskLevel(score),
      recommendedCreditLimit: score * 1000, // Simple calculation
      paymentBehavior: onTimeRate > 0.9 ? 'excellent' : onTimeRate > 0.7 ? 'good' : onTimeRate > 0.5 ? 'average' : 'poor',
      dso: await this.calculateDSO(customerId, companyId),
      defaultProbability: (100 - score) / 100,
      factors: {
        paymentHistoryScore: onTimeRate * 100,
        orderFrequencyScore: Math.min(100, totalInvoices * 5),
        orderValueScore: 50,
        delayPatternScore: onTimeRate * 100,
        relationshipDurationScore: 50,
      },
      calculatedAt: new Date(),
    };

    return {
      prediction: creditScore,
      confidence: 0.5,
      metadata: { fallbackUsed: true },
    };
  }

  private async getPaymentHistory(customerId: string, companyId: string): Promise<PaymentHistory[]> {
    const supabase = createClient();
    const { data: invoices } = await supabase
      .from('invoices')
      .select('id, invoice_date, due_date, paid_date, total_amount, payment_status')
      .eq('customer_id', customerId)
      .eq('company_id', companyId)
      .not('status', 'eq', 'cancelled')
      .order('invoice_date', { ascending: false })
      .limit(100);

    if (!invoices) return [];

    return invoices.map(inv => {
      const dueDate = new Date(inv.due_date);
      const paidDate = inv.paid_date ? new Date(inv.paid_date) : null;
      const daysDelayed = paidDate
        ? Math.floor((paidDate.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24))
        : Math.floor((new Date().getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

      return {
        invoiceId: inv.id,
        invoiceDate: new Date(inv.invoice_date),
        dueDate,
        paidDate,
        amount: inv.total_amount,
        daysDelayed,
        isPaid: inv.payment_status === 'paid',
      };
    });
  }

  private async calculateCreditScoreFactors(
    customerId: string,
    companyId: string,
    paymentHistory: PaymentHistory[]
  ): Promise<CreditScoreFactors> {
    // 1. Payment History Score (40% weight)
    const paidInvoices = paymentHistory.filter(p => p.isPaid);
    const onTimePayments = paidInvoices.filter(p => p.daysDelayed <= 0).length;
    const latePayments = paidInvoices.filter(p => p.daysDelayed > 0 && p.daysDelayed <= 30).length;
    const veryLatePayments = paidInvoices.filter(p => p.daysDelayed > 30).length;

    let paymentHistoryScore = 100;
    paymentHistoryScore -= latePayments * 5; // -5 points per late payment
    paymentHistoryScore -= veryLatePayments * 15; // -15 points per very late payment
    paymentHistoryScore = Math.max(0, paymentHistoryScore);

    // 2. Order Frequency Score (15% weight)
    const daysSinceFirstOrder = paymentHistory.length > 0
      ? Math.floor((new Date().getTime() - paymentHistory[paymentHistory.length - 1].invoiceDate.getTime()) / (1000 * 60 * 60 * 24))
      : 0;
    const ordersPerMonth = daysSinceFirstOrder > 0 ? (paymentHistory.length / (daysSinceFirstOrder / 30)) : 0;
    const orderFrequencyScore = Math.min(100, ordersPerMonth * 20);

    // 3. Order Value Score (15% weight)
    const avgOrderValue = paymentHistory.reduce((sum, p) => sum + p.amount, 0) / paymentHistory.length;
    const orderValueScore = Math.min(100, (avgOrderValue / 50000) * 100);

    // 4. Delay Pattern Score (20% weight)
    const avgDelay = this.delayStats(paymentHistory).averageDelay;
    const delayPatternScore = Math.max(0, 100 - (avgDelay * 2));

    // 5. Relationship Duration Score (10% weight)
    const relationshipMonths = daysSinceFirstOrder / 30;
    const relationshipDurationScore = Math.min(100, relationshipMonths * 5);

    return {
      paymentHistoryScore,
      orderFrequencyScore,
      orderValueScore,
      delayPatternScore,
      relationshipDurationScore,
    };
  }

  /**
   * Average delay (days past due, >= 0) and share of late invoices.
   *
   * Uses paid invoices when there are any. A customer with history but nothing paid yet
   * is judged on the unpaid invoices that are already past due (their delay so far);
   * unpaid invoices not yet due carry no delay information. With no sample at all both
   * values are 0 instead of NaN (0 / 0).
   */
  private delayStats(paymentHistory: PaymentHistory[]): { averageDelay: number; lateRate: number } {
    const paid = paymentHistory.filter(p => p.isPaid);
    const sample = paid.length > 0 ? paid : paymentHistory.filter(p => !p.isPaid && p.daysDelayed > 0);
    if (sample.length === 0) return { averageDelay: 0, lateRate: 0 };
    const averageDelay = sample.reduce((sum, p) => sum + Math.max(0, p.daysDelayed), 0) / sample.length;
    const lateRate = sample.filter(p => p.daysDelayed > 0).length / sample.length;
    return { averageDelay, lateRate };
  }

  private determineRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
    if (score >= 75) return 'low';
    if (score >= 50) return 'medium';
    if (score >= 25) return 'high';
    return 'critical';
  }

  private calculateRecommendedCreditLimit(score: number, paymentHistory: PaymentHistory[]): number {
    // Base credit limit on score
    let baseLimit = score * 1000; // ₹1000 per score point

    // Adjust based on average order value
    const avgOrderValue = paymentHistory.reduce((sum, p) => sum + p.amount, 0) / paymentHistory.length;
    const adjustedLimit = Math.max(baseLimit, avgOrderValue * 3); // At least 3x average order

    // Cap at reasonable limits based on risk
    if (score >= 75) return Math.min(adjustedLimit, 500000); // Low risk: up to ₹5L
    if (score >= 50) return Math.min(adjustedLimit, 200000); // Medium risk: up to ₹2L
    if (score >= 25) return Math.min(adjustedLimit, 50000);  // High risk: up to ₹50K
    return Math.min(adjustedLimit, 10000); // Critical risk: up to ₹10K
  }

  private determinePaymentBehavior(score: number): 'excellent' | 'good' | 'average' | 'poor' {
    if (score >= 85) return 'excellent';
    if (score >= 70) return 'good';
    if (score >= 50) return 'average';
    return 'poor';
  }

  private calculateDefaultProbability(score: number, factors: CreditScoreFactors): number {
    // Base probability on score
    let probability = (100 - score) / 100;

    // Adjust based on payment history
    if (factors.paymentHistoryScore < 50) {
      probability += 0.2;
    }

    // Adjust based on delay pattern
    if (factors.delayPatternScore < 50) {
      probability += 0.15;
    }

    return Math.min(1, Math.max(0, probability));
  }

  private getDefaultCreditScore(customerId: string): CreditScore {
    return {
      customerId,
      score: 50, // Neutral score for new customers
      riskLevel: 'medium',
      recommendedCreditLimit: 25000, // Conservative limit for new customers
      paymentBehavior: 'average',
      dso: 0,
      defaultProbability: 0.3,
      factors: {
        paymentHistoryScore: 50,
        orderFrequencyScore: 0,
        orderValueScore: 0,
        delayPatternScore: 50,
        relationshipDurationScore: 0,
      },
      calculatedAt: new Date(),
    };
  }

  // ============================================================================
  // Private Helper Methods - Payment Prediction
  // ============================================================================

  private async executePaymentPrediction(invoiceId: string, companyId: string): Promise<AIPredictionOutput> {
    // Get invoice details
    const supabase = createClient();
    const { data: invoice } = await supabase
      .from('invoices')
      .select('customer_id, total_amount, due_date, invoice_date')
      .eq('id', invoiceId)
      .eq('company_id', companyId)
      .single();

    if (!invoice) {
      throw new Error('Invoice not found');
    }

    // Get customer payment history
    const paymentHistory = await this.getPaymentHistory(invoice.customer_id, companyId);

    if (paymentHistory.length === 0) {
      // New customer - use industry average
      const dueDate = new Date(invoice.due_date);
      const predictedDate = new Date(dueDate);
      predictedDate.setDate(predictedDate.getDate() + 15); // Industry average: 15 days delay

      return {
        prediction: {
          invoiceId,
          predictedPaymentDate: predictedDate,
          delayProbability: 0.5,
          expectedDelay: 15,
          confidence: 0.3,
          factors: {
            historicalDelayPattern: 50,
            customerPaymentBehavior: 50,
            invoiceAmount: 50,
            seasonalFactor: 50,
          },
        } as PaymentPrediction,
        confidence: 0.3,
      };
    }

    // Calculate prediction factors
    const factors = this.calculatePaymentPredictionFactors(invoice, paymentHistory);

    // Calculate expected delay
    const paidInvoices = paymentHistory.filter(p => p.isPaid);
    const { averageDelay: avgDelay, lateRate: latePaymentRate } = this.delayStats(paymentHistory);
    // Adjust for invoice amount (larger invoices tend to be paid later)
    const avgInvoiceAmount = paymentHistory.reduce((sum, p) => sum + p.amount, 0) / paymentHistory.length;
    const amountFactor = invoice.total_amount > avgInvoiceAmount ? 1.2 : 0.8;
    
    const expectedDelay = Math.round(avgDelay * amountFactor);

    // Calculate delay probability
    const delayProbability = Math.min(0.95, Math.max(0.05, latePaymentRate));

    // Calculate predicted payment date
    const dueDate = new Date(invoice.due_date);
    const predictedDate = new Date(dueDate);
    predictedDate.setDate(predictedDate.getDate() + expectedDelay);

    const prediction: PaymentPrediction = {
      invoiceId,
      predictedPaymentDate: predictedDate,
      delayProbability,
      expectedDelay,
      confidence: this.calculateConfidence({
        dataQuality: paidInvoices.length >= 5 ? 1 : paidInvoices.length / 5,
        sampleSize: Math.min(1, paidInvoices.length / 10),
      }),
      factors,
    };

    return {
      prediction,
      confidence: prediction.confidence,
    };
  }

  private async executeRuleBasedPaymentPrediction(invoiceId: string, companyId: string): Promise<AIPredictionOutput> {
    // Simple fallback: use industry average
    const supabase = createClient();
    const { data: invoice } = await supabase
      .from('invoices')
      .select('due_date')
      .eq('id', invoiceId)
      .eq('company_id', companyId)
      .single();

    if (!invoice) {
      throw new Error('Invoice not found');
    }

    const dueDate = new Date(invoice.due_date);
    const predictedDate = new Date(dueDate);
    predictedDate.setDate(predictedDate.getDate() + 15); // Industry average

    return {
      prediction: {
        invoiceId,
        predictedPaymentDate: predictedDate,
        delayProbability: 0.5,
        expectedDelay: 15,
        confidence: 0.3,
        factors: {
          historicalDelayPattern: 50,
          customerPaymentBehavior: 50,
          invoiceAmount: 50,
          seasonalFactor: 50,
        },
      } as PaymentPrediction,
      confidence: 0.3,
      metadata: { fallbackUsed: true },
    };
  }

  private calculatePaymentPredictionFactors(
    invoice: any,
    paymentHistory: PaymentHistory[]
  ): PaymentPredictionFactors {
    const stats = this.delayStats(paymentHistory);
    // Historical delay pattern
    const historicalDelayPattern = Math.max(0, 100 - (stats.averageDelay * 2));
    // Customer payment behavior
    const onTimeRate = 1 - stats.lateRate;
    const customerPaymentBehavior = onTimeRate * 100;

    // Invoice amount factor
    const avgAmount = paymentHistory.reduce((sum, p) => sum + p.amount, 0) / paymentHistory.length;
    const invoiceAmount = invoice.total_amount <= avgAmount ? 100 : Math.max(0, 100 - ((invoice.total_amount / avgAmount - 1) * 50));

    // Seasonal factor (simplified - can be enhanced with actual seasonal data)
    const month = new Date(invoice.invoice_date).getMonth();
    const isEndOfQuarter = [2, 5, 8, 11].includes(month);
    const seasonalFactor = isEndOfQuarter ? 80 : 100; // Payments tend to be slower at quarter-end

    return {
      historicalDelayPattern,
      customerPaymentBehavior,
      invoiceAmount,
      seasonalFactor,
    };
  }

  // ============================================================================
  // Private Helper Methods - Credit Terms
  // ============================================================================

  private determinePaymentDays(riskLevel: string): number {
    switch (riskLevel) {
      case 'low':
        return 45; // 45 days for low-risk customers
      case 'medium':
        return 30; // 30 days for medium-risk customers
      case 'high':
        return 15; // 15 days for high-risk customers
      case 'critical':
        return 0; // Cash on delivery for critical-risk customers
      default:
        return 30;
    }
  }

  private calculateEarlyPaymentDiscount(score: number): number {
    // Offer early payment discount to encourage prompt payment
    if (score >= 75) return 2; // 2% discount for excellent customers
    if (score >= 50) return 1.5; // 1.5% discount for good customers
    if (score >= 25) return 1; // 1% discount for average customers
    return 0; // No discount for poor customers
  }

  private calculateLatePaymentPenalty(riskLevel: string): number {
    // Late payment penalty as percentage per month
    switch (riskLevel) {
      case 'low':
        return 1; // 1% per month for low-risk
      case 'medium':
        return 1.5; // 1.5% per month for medium-risk
      case 'high':
        return 2; // 2% per month for high-risk
      case 'critical':
        return 3; // 3% per month for critical-risk
      default:
        return 1.5;
    }
  }

  private calculateRecoveryProbability(creditScore: CreditScore, daysOverdue: number): number {
    // Base recovery probability on credit score
    let probability = creditScore.score;

    // Reduce probability based on days overdue
    if (daysOverdue > 90) {
      probability *= 0.3; // 30% recovery probability after 90 days
    } else if (daysOverdue > 60) {
      probability *= 0.5; // 50% recovery probability after 60 days
    } else if (daysOverdue > 30) {
      probability *= 0.7; // 70% recovery probability after 30 days
    }

    return Math.max(0, Math.min(100, probability));
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const creditRiskAI = new CreditRiskAI();
export default creditRiskAI;
