/**
 * E-Invoice Generator
 * 
 * Automated e-invoice generation for Indian GST compliance including:
 * - E-invoice generation for B2B transactions
 * - Integration with IRP (Invoice Registration Portal)
 * - IRN (Invoice Reference Number) generation
 * - QR code generation
 * - E-invoice cancellation
 * 
 * Requirements: 10.8
 */

import { NotConfiguredError } from '@/lib/utils/errors';
import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';

// ============================================================================
// Types and Interfaces
// ============================================================================

export type DocumentType = 'INV' | 'CRN' | 'DBN'; // Invoice, Credit Note, Debit Note
export type SupplyType = 'B2B' | 'SEZWP' | 'SEZWOP' | 'EXPWP' | 'EXPWOP' | 'DEXP';

export interface EInvoiceData {
  // Transaction details
  documentType: DocumentType;
  documentNumber: string;
  documentDate: string; // DD/MM/YYYY
  
  // Supplier details
  supplierGSTIN: string;
  supplierLegalName: string;
  supplierTradeName: string;
  supplierAddress1: string;
  supplierAddress2?: string;
  supplierLocation: string;
  supplierPincode: string;
  supplierStateCode: string;
  
  // Buyer details
  buyerGSTIN: string;
  buyerLegalName: string;
  buyerTradeName: string;
  buyerAddress1: string;
  buyerAddress2?: string;
  buyerLocation: string;
  buyerPincode: string;
  buyerStateCode: string;
  
  // Dispatch details (if different from supplier)
  dispatchFromGSTIN?: string;
  dispatchFromTradeName?: string;
  dispatchFromAddress1?: string;
  dispatchFromAddress2?: string;
  dispatchFromLocation?: string;
  dispatchFromPincode?: string;
  dispatchFromStateCode?: string;
  
  // Ship to details (if different from buyer)
  shipToGSTIN?: string;
  shipToLegalName?: string;
  shipToTradeName?: string;
  shipToAddress1?: string;
  shipToAddress2?: string;
  shipToLocation?: string;
  shipToPincode?: string;
  shipToStateCode?: string;
  
  // Item details
  items: EInvoiceItem[];
  
  // Value details
  totalAssessableValue: number;
  totalCGST: number;
  totalSGST: number;
  totalIGST: number;
  totalCess: number;
  totalOtherCharges: number;
  totalInvoiceValue: number;
  roundOffAmount: number;
  
  // Additional details
  supplyType: SupplyType;
  reverseCharge: 'Y' | 'N';
  placeOfSupply: string; // State code
  
  // Payment details
  paymentMode?: 'Cash' | 'Credit' | 'Debit Card' | 'UPI' | 'Net Banking' | 'Other';
  paymentTerms?: string;
  paymentDueDate?: string;
  
  // Reference details
  precedingDocumentNumber?: string;
  precedingDocumentDate?: string;
  contractNumber?: string;
  contractDate?: string;
  purchaseOrderNumber?: string;
  purchaseOrderDate?: string;
  
  // Export details (if applicable)
  exportDuty?: number;
  portCode?: string;
  shippingBillNumber?: string;
  shippingBillDate?: string;
  countryCode?: string;
}

export interface EInvoiceItem {
  itemSerialNumber: number;
  productDescription: string;
  isService: 'Y' | 'N';
  hsnCode: string;
  barcode?: string;
  quantity: number;
  freeQuantity?: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  discount?: number;
  preTaxValue: number;
  assessableValue: number;
  gstRate: number;
  igstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  cessRate?: number;
  cessAmount?: number;
  cessNonAdvol?: number;
  stateCessRate?: number;
  stateCessAmount?: number;
  stateCessNonAdvol?: number;
  otherCharges?: number;
  totalItemValue: number;
  orderLineReference?: string;
  originCountry?: string;
  batchName?: string;
  batchExpiryDate?: string;
  warrantyDate?: string;
}

export interface EInvoiceResponse {
  irn: string; // Invoice Reference Number (64 character hash)
  ackNumber: string; // Acknowledgement number
  ackDate: Date;
  signedInvoice: string; // Digitally signed invoice JSON
  signedQRCode: string; // QR code data
  status: 'active' | 'cancelled';
  cancelDate?: Date;
  cancelReason?: string;
  ewbNumber?: string; // If e-way bill was also generated
  ewbDate?: Date;
  ewbValidTill?: Date;
}

export interface IRNValidation {
  irn: string;
  valid: boolean;
  active: boolean;
  invoiceNumber?: string;
  invoiceDate?: string;
  supplierGSTIN?: string;
  buyerGSTIN?: string;
  invoiceValue?: number;
  error?: string;
}

export interface EInvoiceCancellation {
  irn: string;
  cancelReason: 'duplicate' | 'data_entry_mistake' | 'order_cancelled' | 'others';
  cancelRemarks: string;
}

// ============================================================================
// E-Invoice Generator Service
// ============================================================================

export class EInvoiceGenerator extends RuleBasedAIService {
  private einvoiceRecords: Map<string, EInvoiceResponse> = new Map();
  private readonly MANDATORY_THRESHOLD = 500000000; // ₹50 crores turnover
  private readonly CANCELLATION_WINDOW_HOURS = 24;

  constructor() {
    super({
      serviceName: 'E-Invoice Generator',
      enableLogging: true,
      enableMonitoring: true,
    });
  }

  /**
   * Execute method for BaseAIService compatibility
   */
  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    return {
      prediction: null,
      confidence: 1.0,
    };
  }

  /**
   * Check if e-invoice is mandatory for a business
   * Requirements: 10.8
   */
  isEInvoiceMandatory(annualTurnover: number, transactionType: SupplyType): boolean {
    // E-invoicing is mandatory for:
    // 1. All B2B transactions for businesses with turnover > threshold
    // 2. All export transactions
    // 3. SEZ supplies

    if (transactionType === 'EXPWP' || transactionType === 'EXPWOP' || 
        transactionType === 'SEZWP' || transactionType === 'SEZWOP') {
      return true;
    }

    if (transactionType === 'B2B' && annualTurnover >= this.MANDATORY_THRESHOLD) {
      return true;
    }

    return false;
  }

  /**
   * Generate e-invoice and get IRN from IRP
   * Requirements: 10.8
   */
  async generateEInvoice(invoiceData: EInvoiceData): Promise<EInvoiceResponse> {
    try {
      // Validate invoice data
      this.validateEInvoiceData(invoiceData);

      // Prepare JSON payload for IRP
      const irpPayload = this.prepareIRPPayload(invoiceData);

      // Generate IRN through IRP
      const response = await this.submitToIRP(irpPayload);

      // Store in local records
      this.einvoiceRecords.set(response.irn, response);

      return response;
    } catch (error) {
      throw error;
    }
  }

  /**
   * Validate e-invoice data
   */
  private validateEInvoiceData(data: EInvoiceData): void {
    // Validate required fields
    if (!data.documentNumber) {
      throw new Error('Document number is required');
    }

    if (!data.supplierGSTIN || !data.buyerGSTIN) {
      throw new Error('Supplier and buyer GSTIN are required');
    }

    // Validate GSTIN format
    const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    if (!gstinRegex.test(data.supplierGSTIN)) {
      throw new Error('Invalid supplier GSTIN format');
    }
    if (!gstinRegex.test(data.buyerGSTIN)) {
      throw new Error('Invalid buyer GSTIN format');
    }

    // Validate items
    if (!data.items || data.items.length === 0) {
      throw new Error('At least one item is required');
    }

    // Validate value calculations
    const calculatedTotal = data.items.reduce((sum, item) => sum + item.totalItemValue, 0);
    if (Math.abs(calculatedTotal - data.totalInvoiceValue) > 1) {
      throw new Error('Total invoice value does not match sum of item values');
    }

    // Validate date format (DD/MM/YYYY)
    const dateRegex = /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])\/\d{4}$/;
    if (!dateRegex.test(data.documentDate)) {
      throw new Error('Invalid document date format. Expected DD/MM/YYYY');
    }

    // Validate pincode format
    const pincodeRegex = /^[1-9][0-9]{5}$/;
    if (!pincodeRegex.test(data.supplierPincode) || !pincodeRegex.test(data.buyerPincode)) {
      throw new Error('Invalid pincode format');
    }
  }

  /**
   * Prepare IRP payload in standard format
   */
  private prepareIRPPayload(data: EInvoiceData): any {
    return {
      Version: '1.1',
      TranDtls: {
        TaxSch: 'GST',
        SupTyp: data.supplyType,
        RegRev: data.reverseCharge,
        IgstOnIntra: 'N',
      },
      DocDtls: {
        Typ: data.documentType,
        No: data.documentNumber,
        Dt: data.documentDate,
      },
      SellerDtls: {
        Gstin: data.supplierGSTIN,
        LglNm: data.supplierLegalName,
        TrdNm: data.supplierTradeName,
        Addr1: data.supplierAddress1,
        Addr2: data.supplierAddress2 || '',
        Loc: data.supplierLocation,
        Pin: parseInt(data.supplierPincode),
        Stcd: data.supplierStateCode,
      },
      BuyerDtls: {
        Gstin: data.buyerGSTIN,
        LglNm: data.buyerLegalName,
        TrdNm: data.buyerTradeName,
        Pos: data.placeOfSupply,
        Addr1: data.buyerAddress1,
        Addr2: data.buyerAddress2 || '',
        Loc: data.buyerLocation,
        Pin: parseInt(data.buyerPincode),
        Stcd: data.buyerStateCode,
      },
      ItemList: data.items.map((item) => ({
        SlNo: item.itemSerialNumber.toString(),
        PrdDesc: item.productDescription,
        IsServc: item.isService,
        HsnCd: item.hsnCode,
        Barcde: item.barcode,
        Qty: item.quantity,
        FreeQty: item.freeQuantity || 0,
        Unit: item.unit,
        UnitPrice: item.unitPrice,
        TotAmt: item.totalAmount,
        Discount: item.discount || 0,
        PreTaxVal: item.preTaxValue,
        AssAmt: item.assessableValue,
        GstRt: item.gstRate,
        IgstAmt: item.igstAmount,
        CgstAmt: item.cgstAmount,
        SgstAmt: item.sgstAmount,
        CesRt: item.cessRate || 0,
        CesAmt: item.cessAmount || 0,
        CesNonAdvlAmt: item.cessNonAdvol || 0,
        StateCesRt: item.stateCessRate || 0,
        StateCesAmt: item.stateCessAmount || 0,
        StateCesNonAdvlAmt: item.stateCessNonAdvol || 0,
        OthChrg: item.otherCharges || 0,
        TotItemVal: item.totalItemValue,
      })),
      ValDtls: {
        AssVal: data.totalAssessableValue,
        CgstVal: data.totalCGST,
        SgstVal: data.totalSGST,
        IgstVal: data.totalIGST,
        CesVal: data.totalCess,
        StCesVal: 0,
        Discount: 0,
        OthChrg: data.totalOtherCharges,
        RndOffAmt: data.roundOffAmount,
        TotInvVal: data.totalInvoiceValue,
      },
    };
  }

  /**
   * Submit e-invoice to IRP and get IRN
   * Requirements: 10.8
   *
   * The IRN, acknowledgement number/date and signed QR code can only come
   * from the Invoice Registration Portal. No IRP/GSP integration is wired
   * into this service, so it refuses instead of fabricating them.
   */
  private async submitToIRP(payload: any): Promise<EInvoiceResponse> {
    throw new NotConfiguredError(
      'IRP integration not configured; generate the IRN on einvoice1.gst.gov.in',
      { integration: 'irp', documentNumber: payload?.DocDtls?.No }
    );
  }

  /**
   * Validate IRN
   * Requirements: 10.8
   */
  async validateIRN(irn: string): Promise<IRNValidation> {
    try {
      // Get e-invoice from records
      const einvoice = this.einvoiceRecords.get(irn);

      if (!einvoice) {
        return {
          irn,
          valid: false,
          active: false,
          error: 'IRN not found',
        };
      }

      // Parse signed invoice
      const invoiceData = JSON.parse(einvoice.signedInvoice);

      return {
        irn,
        valid: true,
        active: einvoice.status === 'active',
        invoiceNumber: invoiceData.DocDtls.No,
        invoiceDate: invoiceData.DocDtls.Dt,
        supplierGSTIN: invoiceData.SellerDtls.Gstin,
        buyerGSTIN: invoiceData.BuyerDtls.Gstin,
        invoiceValue: invoiceData.ValDtls.TotInvVal,
      };
    } catch (error) {
      return {
        irn,
        valid: false,
        active: false,
        error: error instanceof Error ? error.message : 'Validation failed',
      };
    }
  }

  /**
   * Cancel e-invoice
   * Requirements: 10.8
   */
  async cancelEInvoice(cancellation: EInvoiceCancellation): Promise<void> {
    try {
      // Validate IRN exists
      const einvoice = this.einvoiceRecords.get(cancellation.irn);
      if (!einvoice) {
        throw new Error('IRN not found');
      }

      // E-invoice can only be cancelled within 24 hours of generation
      const now = new Date();
      const hoursSinceGeneration = (now.getTime() - einvoice.ackDate.getTime()) / (1000 * 60 * 60);
      
      if (hoursSinceGeneration > this.CANCELLATION_WINDOW_HOURS) {
        throw new Error(`E-invoice can only be cancelled within ${this.CANCELLATION_WINDOW_HOURS} hours of generation`);
      }

      // Cancellation must be done on the IRP; marking it cancelled locally
      // would diverge from the portal.
      throw new NotConfiguredError(
        'IRP integration not configured; cancel the IRN on einvoice1.gst.gov.in',
        { integration: 'irp', irn: cancellation.irn }
      );


    } catch (error) {
      throw error;
    }
  }

  /**
   * Get e-invoice by IRN
   */
  getEInvoiceByIRN(irn: string): EInvoiceResponse | undefined {
    return this.einvoiceRecords.get(irn);
  }

  /**
   * Get all e-invoices for a period
   */
  getEInvoices(startDate: Date, endDate: Date): EInvoiceResponse[] {
    return Array.from(this.einvoiceRecords.values()).filter(
      (einv) => einv.ackDate >= startDate && einv.ackDate <= endDate
    );
  }

  /**
   * Decode QR code data
   */
  decodeQRCode(qrCode: string): any {
    try {
      const decoded = Buffer.from(qrCode, 'base64').toString('utf-8');
      return JSON.parse(decoded);
    } catch (error) {
      throw new Error('Invalid QR code data');
    }
  }

  /**
   * Generate e-invoice with e-way bill
   * Requirements: 10.8
   */
  async generateEInvoiceWithEWayBill(
    invoiceData: EInvoiceData,
    transportDetails: {
      mode: 'road' | 'rail' | 'air' | 'ship';
      vehicleNumber?: string;
      distance: number;
    }
  ): Promise<EInvoiceResponse> {
    try {
      // Generate e-invoice first
      const einvoice = await this.generateEInvoice(invoiceData);

      // If invoice value > ₹50,000 and interstate, generate e-way bill
      if (invoiceData.totalInvoiceValue > 50000 && 
          invoiceData.supplierStateCode !== invoiceData.buyerStateCode) {
        
        // Never fabricate an EWB number.
        throw new NotConfiguredError(
          'E-way bill integration not configured; generate the e-way bill on ewaybillgst.gov.in',
          { integration: 'ewaybill', irn: einvoice.irn, distance: transportDetails.distance }
        );

      }

      return einvoice;
    } catch (error) {
      throw error;
    }
  }

  /**
   * Clear e-invoice records (for testing)
   */
  clearRecords(): void {
    this.einvoiceRecords.clear();
  }
}

// Export singleton instance
export const einvoiceGenerator = new EInvoiceGenerator();
