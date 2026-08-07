// @ts-nocheck
/**
 * Payment Gateway Adapter Service
 * Unified interface for multiple Indian payment gateways
 * Supports: Razorpay, Paytm, PhonePe, UPI
 */

import { createClient } from '@/lib/supabase';

// =====================================================
// TYPES AND INTERFACES
// =====================================================

export type PaymentProvider = 'razorpay' | 'paytm' | 'phonepe' | 'upi' | 'manual';
export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet' | 'cash' | 'cheque' | 'bank_transfer';
export type PaymentStatus = 'pending' | 'processing' | 'success' | 'failed' | 'refunded' | 'partial_refund';

export interface PaymentGatewayConfig {
  id: string;
  companyId: string;
  provider: PaymentProvider;
  displayName: string;
  isActive: boolean;
  isDefault: boolean;
  config: {
    apiKey?: string;
    apiSecret?: string;
    merchantId?: string;
    webhookSecret?: string;
    [key: string]: any;
  };
}

export interface PaymentLinkRequest {
  invoiceId: string;
  customerId: string;
  amount: number;
  currency?: string;
  description?: string;
  customerNotes?: string;
  expiresIn?: number; // hours
  notifyCustomer?: boolean;
  reminderEnabled?: boolean;
}

export interface PaymentLink {
  id: string;
  linkId: string;
  shortUrl: string;
  longUrl: string;
  qrCodeUrl?: string;
  amount: number;
  currency: string;
  status: 'active' | 'paid' | 'expired' | 'cancelled';
  expiresAt: Date;
}

export interface PaymentTransaction {
  id: string;
  companyId: string;
  invoiceId?: string;
  customerId: string;
  gatewayId: string;
  transactionId?: string;
  orderId?: string;
  amount: number;
  currency: string;
  gatewayFee: number;
  gstOnFee: number;
  netAmount: number;
  status: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paymentDetails?: any;
  gatewayResponse?: any;
  initiatedAt: Date;
  completedAt?: Date;
  failedAt?: Date;
  retryCount: number;
  maxRetries: number;
  nextRetryAt?: Date;
}

export interface PaymentVerification {
  isValid: boolean;
  status: PaymentStatus;
  transactionId: string;
  amount: number;
  paymentMethod?: PaymentMethod;
  gatewayResponse: any;
}

export interface RefundRequest {
  paymentTransactionId: string;
  amount: number;
  reason: string;
  notes?: string;
}

export interface RefundResult {
  refundId: string;
  status: 'pending' | 'processing' | 'success' | 'failed';
  amount: number;
  gatewayResponse: any;
}

export interface Settlement {
  settlementId: string;
  settlementDate: Date;
  grossAmount: number;
  gatewayFees: number;
  gstOnFees: number;
  adjustments: number;
  netAmount: number;
  transactionCount: number;
  bankReference?: string;
  utrNumber?: string;
}

// =====================================================
// PAYMENT GATEWAY ADAPTER
// =====================================================

export class PaymentGatewayAdapter {
  private supabase = createClient();

  /**
   * Get active payment gateway for company
   */
  async getActiveGateway(companyId: string, provider?: PaymentProvider): Promise<PaymentGatewayConfig | null> {
    const query = this.supabase
      .from('payment_gateways')
      .select('*')
      .eq('company_id', companyId)
      .eq('is_active', true);

    if (provider) {
      query.eq('provider', provider);
    } else {
      query.eq('is_default', true);
    }

    const { data, error } = await query.single();

    if (error || !data) {
      console.error('Error fetching payment gateway:', error);
      return null;
    }

    return {
      id: data.id,
      companyId: data.company_id,
      provider: data.provider,
      displayName: data.display_name,
      isActive: data.is_active,
      isDefault: data.is_default,
      config: data.config,
    };
  }

  /**
   * Create payment link for invoice
   */
  async createPaymentLink(
    companyId: string,
    request: PaymentLinkRequest
  ): Promise<PaymentLink | null> {
    try {
      // Get active gateway
      const gateway = await this.getActiveGateway(companyId);
      if (!gateway) {
        throw new Error('No active payment gateway configured');
      }

      // Generate payment link based on provider
      let linkData: any;
      switch (gateway.provider) {
        case 'razorpay':
          linkData = await this.createRazorpayLink(gateway, request);
          break;
        case 'paytm':
          linkData = await this.createPaytmLink(gateway, request);
          break;
        case 'phonepe':
          linkData = await this.createPhonePeLink(gateway, request);
          break;
        case 'upi':
          linkData = await this.createUPILink(gateway, request);
          break;
        default:
          throw new Error(`Unsupported payment provider: ${gateway.provider}`);
      }

      // Store payment link in database
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + (request.expiresIn || 24));

      const { data, error } = await this.supabase
        .from('payment_links')
        .insert({
          company_id: companyId,
          invoice_id: request.invoiceId,
          customer_id: request.customerId,
          gateway_id: gateway.id,
          link_id: linkData.linkId,
          short_url: linkData.shortUrl,
          long_url: linkData.longUrl,
          qr_code_url: linkData.qrCodeUrl,
          amount: request.amount,
          currency: request.currency || 'INR',
          status: 'active',
          expires_at: expiresAt.toISOString(),
          description: request.description,
          customer_notes: request.customerNotes,
        })
        .select()
        .single();

      if (error) {
        console.error('Error storing payment link:', error);
        return null;
      }

      return {
        id: data.id,
        linkId: data.link_id,
        shortUrl: data.short_url,
        longUrl: data.long_url,
        qrCodeUrl: data.qr_code_url,
        amount: data.amount,
        currency: data.currency,
        status: data.status,
        expiresAt: new Date(data.expires_at),
      };
    } catch (error) {
      console.error('Error creating payment link:', error);
      return null;
    }
  }

  /**
   * Verify payment status
   */
  async verifyPayment(
    companyId: string,
    transactionId: string
  ): Promise<PaymentVerification | null> {
    try {
      // Get transaction from database
      const { data: transaction, error } = await this.supabase
        .from('payment_transactions')
        .select('*, payment_gateways(*)')
        .eq('transaction_id', transactionId)
        .eq('company_id', companyId)
        .single();

      if (error || !transaction) {
        console.error('Transaction not found:', error);
        return null;
      }

      const gateway = transaction.payment_gateways;

      // Verify with gateway provider
      let verification: any;
      switch (gateway.provider) {
        case 'razorpay':
          verification = await this.verifyRazorpayPayment(gateway, transactionId);
          break;
        case 'paytm':
          verification = await this.verifyPaytmPayment(gateway, transactionId);
          break;
        case 'phonepe':
          verification = await this.verifyPhonePePayment(gateway, transactionId);
          break;
        default:
          throw new Error(`Unsupported payment provider: ${gateway.provider}`);
      }

      // Update transaction status if changed
      if (verification.status !== transaction.status) {
        await this.updateTransactionStatus(transaction.id, verification.status, verification);
      }

      return {
        isValid: verification.isValid,
        status: verification.status,
        transactionId: transactionId,
        amount: verification.amount,
        paymentMethod: verification.paymentMethod,
        gatewayResponse: verification.gatewayResponse,
      };
    } catch (error) {
      console.error('Error verifying payment:', error);
      return null;
    }
  }

  /**
   * Initiate refund
   */
  async initiateRefund(
    companyId: string,
    request: RefundRequest
  ): Promise<RefundResult | null> {
    try {
      // Get payment transaction
      const { data: transaction, error } = await this.supabase
        .from('payment_transactions')
        .select('*, payment_gateways(*)')
        .eq('id', request.paymentTransactionId)
        .eq('company_id', companyId)
        .single();

      if (error || !transaction) {
        throw new Error('Payment transaction not found');
      }

      if (transaction.status !== 'success') {
        throw new Error('Can only refund successful payments');
      }

      const gateway = transaction.payment_gateways;

      // Initiate refund with gateway
      let refundData: any;
      switch (gateway.provider) {
        case 'razorpay':
          refundData = await this.initiateRazorpayRefund(gateway, transaction, request);
          break;
        case 'paytm':
          refundData = await this.initiatePaytmRefund(gateway, transaction, request);
          break;
        case 'phonepe':
          refundData = await this.initiatePhonePeRefund(gateway, transaction, request);
          break;
        default:
          throw new Error(`Unsupported payment provider: ${gateway.provider}`);
      }

      // Store refund in database
      const { data: refund, error: refundError } = await this.supabase
        .from('payment_refunds')
        .insert({
          company_id: companyId,
          payment_transaction_id: request.paymentTransactionId,
          refund_id: refundData.refundId,
          amount: request.amount,
          currency: transaction.currency,
          status: refundData.status,
          reason: request.reason,
          notes: request.notes,
          gateway_response: refundData.gatewayResponse,
        })
        .select()
        .single();

      if (refundError) {
        console.error('Error storing refund:', refundError);
      }

      return {
        refundId: refundData.refundId,
        status: refundData.status,
        amount: request.amount,
        gatewayResponse: refundData.gatewayResponse,
      };
    } catch (error) {
      console.error('Error initiating refund:', error);
      return null;
    }
  }

  /**
   * Get settlement report
   */
  async getSettlementReport(
    companyId: string,
    date: Date
  ): Promise<Settlement[]> {
    try {
      const { data, error } = await this.supabase
        .from('gateway_settlements')
        .select('*')
        .eq('company_id', companyId)
        .eq('settlement_date', date.toISOString().split('T')[0])
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching settlements:', error);
        return [];
      }

      return data.map((s: any) => ({
        settlementId: s.settlement_id,
        settlementDate: new Date(s.settlement_date),
        grossAmount: parseFloat(s.gross_amount),
        gatewayFees: parseFloat(s.gateway_fees),
        gstOnFees: parseFloat(s.gst_on_fees),
        adjustments: parseFloat(s.adjustments),
        netAmount: parseFloat(s.net_amount),
        transactionCount: s.transaction_count,
        bankReference: s.bank_reference,
        utrNumber: s.utr_number,
      }));
    } catch (error) {
      console.error('Error getting settlement report:', error);
      return [];
    }
  }

  // =====================================================
  // PRIVATE HELPER METHODS
  // =====================================================

  private async updateTransactionStatus(
    transactionId: string,
    status: PaymentStatus,
    verification: any
  ): Promise<void> {
    const updates: any = {
      status,
      gateway_response: verification.gatewayResponse,
    };

    if (status === 'success') {
      updates.completed_at = new Date().toISOString();
    } else if (status === 'failed') {
      updates.failed_at = new Date().toISOString();
    }

    await this.supabase
      .from('payment_transactions')
      .update(updates)
      .eq('id', transactionId);
  }

  // =====================================================
  // RAZORPAY INTEGRATION
  // =====================================================

  private async createRazorpayLink(
    gateway: PaymentGatewayConfig,
    request: PaymentLinkRequest
  ): Promise<any> {
    // TODO: Implement Razorpay payment link creation
    // This is a placeholder - actual implementation requires Razorpay SDK
    return {
      linkId: `rzp_link_${Date.now()}`,
      shortUrl: `https://rzp.io/l/${Date.now()}`,
      longUrl: `https://pages.razorpay.com/pl_${Date.now()}`,
      qrCodeUrl: `https://api.razorpay.com/v1/qr_codes/${Date.now()}`,
    };
  }

  private async verifyRazorpayPayment(gateway: any, transactionId: string): Promise<any> {
    // TODO: Implement Razorpay payment verification
    return {
      isValid: true,
      status: 'success',
      amount: 0,
      gatewayResponse: {},
    };
  }

  private async initiateRazorpayRefund(gateway: any, transaction: any, request: RefundRequest): Promise<any> {
    // TODO: Implement Razorpay refund
    return {
      refundId: `rfnd_${Date.now()}`,
      status: 'processing',
      gatewayResponse: {},
    };
  }

  // =====================================================
  // PAYTM INTEGRATION
  // =====================================================

  private async createPaytmLink(gateway: PaymentGatewayConfig, request: PaymentLinkRequest): Promise<any> {
    // TODO: Implement Paytm payment link creation
    return {
      linkId: `paytm_${Date.now()}`,
      shortUrl: `https://paytm.me/${Date.now()}`,
      longUrl: `https://securegw.paytm.in/order/process/${Date.now()}`,
    };
  }

  private async verifyPaytmPayment(gateway: any, transactionId: string): Promise<any> {
    // TODO: Implement Paytm payment verification
    return {
      isValid: true,
      status: 'success',
      amount: 0,
      gatewayResponse: {},
    };
  }

  private async initiatePaytmRefund(gateway: any, transaction: any, request: RefundRequest): Promise<any> {
    // TODO: Implement Paytm refund
    return {
      refundId: `paytm_rfnd_${Date.now()}`,
      status: 'processing',
      gatewayResponse: {},
    };
  }

  // =====================================================
  // PHONEPE INTEGRATION
  // =====================================================

  private async createPhonePeLink(gateway: PaymentGatewayConfig, request: PaymentLinkRequest): Promise<any> {
    // TODO: Implement PhonePe payment link creation
    return {
      linkId: `phonepe_${Date.now()}`,
      shortUrl: `https://phon.pe/${Date.now()}`,
      longUrl: `https://mercury.phonepe.com/transact/${Date.now()}`,
    };
  }

  private async verifyPhonePePayment(gateway: any, transactionId: string): Promise<any> {
    // TODO: Implement PhonePe payment verification
    return {
      isValid: true,
      status: 'success',
      amount: 0,
      gatewayResponse: {},
    };
  }

  private async initiatePhonePeRefund(gateway: any, transaction: any, request: RefundRequest): Promise<any> {
    // TODO: Implement PhonePe refund
    return {
      refundId: `phonepe_rfnd_${Date.now()}`,
      status: 'processing',
      gatewayResponse: {},
    };
  }

  // =====================================================
  // UPI INTEGRATION
  // =====================================================

  private async createUPILink(gateway: PaymentGatewayConfig, request: PaymentLinkRequest): Promise<any> {
    // Generate UPI deep link and QR code
    const upiId = gateway.config.upiId || 'merchant@upi';
    const amount = request.amount.toFixed(2);
    const note = encodeURIComponent(request.description || 'Payment');
    
    const upiString = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(gateway.displayName)}&am=${amount}&cu=INR&tn=${note}`;
    
    return {
      linkId: `upi_${Date.now()}`,
      shortUrl: upiString,
      longUrl: upiString,
      qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(upiString)}`,
    };
  }
}

// Export singleton instance
export const paymentGatewayAdapter = new PaymentGatewayAdapter();
