// @ts-nocheck
/**
 * GSP (GST Suvidha Provider) Connector Service
 * 
 * Integrates with NIC e-invoice portal via GSP API for IRN generation
 * Handles authentication, API calls, and error handling
 * 
 * Requirements: 7.1, 7.2
 */

import { createClient } from '@/lib/supabase';

// GSP API Configuration
interface GSPConfig {
  apiUrl: string;
  username: string;
  password: string;
  gstin: string;
  timeout: number;
}

// Authentication Response
interface GSPAuthResponse {
  status: 'success' | 'error';
  authToken?: string;
  tokenExpiry?: Date;
  error?: string;
}

// E-Invoice Generation Request
interface EInvoiceRequest {
  version: string;
  tranDtls: {
    taxSch: string;
    supTyp: string;
    regRev?: string;
    ecmGstin?: string;
    igstOnIntra?: string;
  };
  docDtls: {
    typ: string;
    no: string;
    dt: string;
  };
  sellerDtls: {
    gstin: string;
    lglNm: string;
    trdNm?: string;
    addr1: string;
    addr2?: string;
    loc: string;
    pin: number;
    stcd: string;
    ph?: string;
    em?: string;
  };
  buyerDtls: {
    gstin: string;
    lglNm: string;
    trdNm?: string;
    pos: string;
    addr1: string;
    addr2?: string;
    loc: string;
    pin: number;
    stcd: string;
    ph?: string;
    em?: string;
  };
  itemList: Array<{
    slNo: string;
    prdDesc: string;
    isServc: string;
    hsnCd: string;
    qty?: number;
    unit?: string;
    unitPrice: number;
    totAmt: number;
    discount?: number;
    preTaxVal?: number;
    assAmt: number;
    gstRt: number;
    igstAmt?: number;
    cgstAmt?: number;
    sgstAmt?: number;
    cesRt?: number;
    cesAmt?: number;
    cesNonAdvlAmt?: number;
    stateCesRt?: number;
    stateCesAmt?: number;
    stateCesNonAdvlAmt?: number;
    othChrg?: number;
    totItemVal: number;
  }>;
  valDtls: {
    assVal: number;
    cgstVal?: number;
    sgstVal?: number;
    igstVal?: number;
    cesVal?: number;
    stCesVal?: number;
    discount?: number;
    othChrg?: number;
    rndOffAmt?: number;
    totInvVal: number;
  };
}

// E-Invoice Generation Response
interface EInvoiceResponse {
  status: 'success' | 'error';
  irn?: string;
  ackNo?: string;
  ackDt?: string;
  signedInvoice?: string;
  signedQRCode?: string;
  error?: {
    code: string;
    message: string;
    details?: string;
  };
}

// E-Invoice Cancellation Request
interface CancelEInvoiceRequest {
  irn: string;
  cnlRsn: string; // 1-Duplicate, 2-Data Entry Mistake, 3-Order Cancelled, 4-Others
  cnlRem: string;
}

// E-Invoice Cancellation Response
interface CancelEInvoiceResponse {
  status: 'success' | 'error';
  irn?: string;
  cancelDate?: string;
  error?: {
    code: string;
    message: string;
  };
}

/**
 * GSP Connector Service
 * Handles all communication with GSP API
 */
export class GSPConnectorService {
  private config: GSPConfig;
  private authToken: string | null = null;
  private tokenExpiry: Date | null = null;

  constructor(config?: Partial<GSPConfig>) {
    // Load configuration from environment or provided config
    this.config = {
      apiUrl: config?.apiUrl || process.env.GSP_API_URL || 'https://gsp.adaequare.com/gsp/authenticate',
      username: config?.username || process.env.GSP_USERNAME || '',
      password: config?.password || process.env.GSP_PASSWORD || '',
      gstin: config?.gstin || process.env.GSP_GSTIN || '',
      timeout: config?.timeout || 30000, // 30 seconds
    };
  }

  /**
   * Authenticate with GSP API
   * Returns authentication token valid for 6 hours
   */
  /** True when GSP credentials are present (env or constructor config). */
  isConfigured(): boolean {
    return Boolean(this.config.username && this.config.password && this.config.gstin);
  }

  async authenticate(): Promise<GSPAuthResponse> {
    // Do not send empty credentials to a third-party endpoint.
    if (!this.isConfigured()) {
      return {
        status: 'error',
        error: 'NOT_CONFIGURED: IRP/GSP integration not configured (set GSP_USERNAME, GSP_PASSWORD, GSP_GSTIN); generate the IRN on einvoice1.gst.gov.in',
      };
    }
    try {
      // Check if we have a valid token
      if (this.authToken && this.tokenExpiry && new Date() < this.tokenExpiry) {
        return {
          status: 'success',
          authToken: this.authToken,
          tokenExpiry: this.tokenExpiry,
        };
      }

      // Make authentication request
      const response = await fetch(`${this.config.apiUrl}/authenticate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: this.config.username,
          password: this.config.password,
          gstin: this.config.gstin,
        }),
        signal: AbortSignal.timeout(this.config.timeout),
      });

      if (!response.ok) {
        throw new Error(`Authentication failed: ${response.statusText}`);
      }

      const data = await response.json();

      if (data.status === 'success' && data.authToken) {
        this.authToken = data.authToken;
        // Token valid for 6 hours
        this.tokenExpiry = new Date(Date.now() + 6 * 60 * 60 * 1000);

        return {
          status: 'success',
          authToken: this.authToken,
          tokenExpiry: this.tokenExpiry,
        };
      }

      return {
        status: 'error',
        error: data.error || 'Authentication failed',
      };
    } catch (error) {
      console.error('GSP authentication error:', error);
      return {
        status: 'error',
        error: error instanceof Error ? error.message : 'Authentication failed',
      };
    }
  }

  /**
   * Generate E-Invoice (IRN)
   * Submits invoice data to GSP and receives IRN, QR code, and signed invoice
   */
  async generateEInvoice(request: EInvoiceRequest): Promise<EInvoiceResponse> {
    if (!this.isConfigured()) {
      return {
        status: 'error',
        error: {
          code: 'NOT_CONFIGURED',
          message: 'IRP integration not configured; generate the IRN on einvoice1.gst.gov.in',
        },
      };
    }
    try {
      // Ensure we have a valid auth token
      const authResult = await this.authenticate();
      if (authResult.status === 'error') {
        return {
          status: 'error',
          error: {
            code: 'AUTH_FAILED',
            message: authResult.error || 'Authentication failed',
          },
        };
      }

      // Make e-invoice generation request
      const response = await fetch(`${this.config.apiUrl}/einvoice/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.authToken}`,
        },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(this.config.timeout),
      });

      if (!response.ok) {
        throw new Error(`E-Invoice generation failed: ${response.statusText}`);
      }

      const data = await response.json();

      if (data.status === 'success') {
        return {
          status: 'success',
          irn: data.irn,
          ackNo: data.ackNo,
          ackDt: data.ackDt,
          signedInvoice: data.signedInvoice,
          signedQRCode: data.signedQRCode,
        };
      }

      return {
        status: 'error',
        error: {
          code: data.errorCode || 'GENERATION_FAILED',
          message: data.errorMessage || 'E-Invoice generation failed',
          details: data.errorDetails,
        },
      };
    } catch (error) {
      console.error('E-Invoice generation error:', error);
      return {
        status: 'error',
        error: {
          code: 'SYSTEM_ERROR',
          message: error instanceof Error ? error.message : 'E-Invoice generation failed',
        },
      };
    }
  }

  /**
   * Cancel E-Invoice
   * Cancels a previously generated IRN
   */
  async cancelEInvoice(request: CancelEInvoiceRequest): Promise<CancelEInvoiceResponse> {
    try {
      // Ensure we have a valid auth token
      const authResult = await this.authenticate();
      if (authResult.status === 'error') {
        return {
          status: 'error',
          error: {
            code: 'AUTH_FAILED',
            message: authResult.error || 'Authentication failed',
          },
        };
      }

      // Make cancellation request
      const response = await fetch(`${this.config.apiUrl}/einvoice/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.authToken}`,
        },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(this.config.timeout),
      });

      if (!response.ok) {
        throw new Error(`E-Invoice cancellation failed: ${response.statusText}`);
      }

      const data = await response.json();

      if (data.status === 'success') {
        return {
          status: 'success',
          irn: data.irn,
          cancelDate: data.cancelDate,
        };
      }

      return {
        status: 'error',
        error: {
          code: data.errorCode || 'CANCELLATION_FAILED',
          message: data.errorMessage || 'E-Invoice cancellation failed',
        },
      };
    } catch (error) {
      console.error('E-Invoice cancellation error:', error);
      return {
        status: 'error',
        error: {
          code: 'SYSTEM_ERROR',
          message: error instanceof Error ? error.message : 'E-Invoice cancellation failed',
        },
      };
    }
  }

  /**
   * Get E-Invoice by IRN
   * Retrieves e-invoice details using IRN
   */
  async getEInvoiceByIRN(irn: string): Promise<EInvoiceResponse> {
    try {
      // Ensure we have a valid auth token
      const authResult = await this.authenticate();
      if (authResult.status === 'error') {
        return {
          status: 'error',
          error: {
            code: 'AUTH_FAILED',
            message: authResult.error || 'Authentication failed',
          },
        };
      }

      // Make get request
      const response = await fetch(`${this.config.apiUrl}/einvoice/get?irn=${irn}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.authToken}`,
        },
        signal: AbortSignal.timeout(this.config.timeout),
      });

      if (!response.ok) {
        throw new Error(`Failed to retrieve e-invoice: ${response.statusText}`);
      }

      const data = await response.json();

      if (data.status === 'success') {
        return {
          status: 'success',
          irn: data.irn,
          ackNo: data.ackNo,
          ackDt: data.ackDt,
          signedInvoice: data.signedInvoice,
          signedQRCode: data.signedQRCode,
        };
      }

      return {
        status: 'error',
        error: {
          code: data.errorCode || 'RETRIEVAL_FAILED',
          message: data.errorMessage || 'Failed to retrieve e-invoice',
        },
      };
    } catch (error) {
      console.error('E-Invoice retrieval error:', error);
      return {
        status: 'error',
        error: {
          code: 'SYSTEM_ERROR',
          message: error instanceof Error ? error.message : 'Failed to retrieve e-invoice',
        },
      };
    }
  }

  /**
   * Test GSP connection
   * Verifies that GSP API is accessible and credentials are valid
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      const authResult = await this.authenticate();
      
      if (authResult.status === 'success') {
        return {
          success: true,
          message: 'GSP connection successful',
        };
      }

      return {
        success: false,
        message: authResult.error || 'GSP connection failed',
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'GSP connection failed',
      };
    }
  }
}

// Export types
export type {
  GSPConfig,
  GSPAuthResponse,
  EInvoiceRequest,
  EInvoiceResponse,
  CancelEInvoiceRequest,
  CancelEInvoiceResponse,
};

// Export singleton instance
let gspConnectorInstance: GSPConnectorService | null = null;

export function getGSPConnector(config?: Partial<GSPConfig>): GSPConnectorService {
  if (!gspConnectorInstance) {
    gspConnectorInstance = new GSPConnectorService(config);
  }
  return gspConnectorInstance;
}
