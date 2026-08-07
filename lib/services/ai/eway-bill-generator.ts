// @ts-nocheck
/**
 * E-Way Bill Generator
 * 
 * Automated e-way bill generation for Indian GST compliance including:
 * - Auto-generation for invoices >₹50,000 interstate
 * - Distance calculation between pincodes
 * - E-way bill portal API integration
 * - Vehicle tracking and updates
 * - Validity checking and expiry alerts
 * 
 * Requirements: 10.6, 10.7
 */

import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';

// ============================================================================
// Types and Interfaces
// ============================================================================

export type TransportMode = 'road' | 'rail' | 'air' | 'ship';
export type VehicleType = 'regular' | 'over_dimensional_cargo' | 'multi_vehicle';
export type EWayBillType = 'regular' | 'bill_to_ship_to' | 'bill_from_dispatch_from';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: Date;
  invoiceValue: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  fromGSTIN: string;
  toGSTIN?: string;
  fromPincode: string;
  toPincode: string;
  fromState: string;
  toState: string;
  hsnCode: string;
  productDescription: string;
  quantity: number;
  unit: string;
  isInterstate: boolean;
}

export interface EWayBillData {
  invoiceNumber: string;
  invoiceDate: Date;
  invoiceValue: number;
  fromGSTIN: string;
  fromTradeName: string;
  fromAddress: string;
  fromPincode: string;
  fromState: string;
  toGSTIN?: string;
  toTradeName: string;
  toAddress: string;
  toPincode: string;
  toState: string;
  transportMode: TransportMode;
  vehicleNumber?: string;
  vehicleType?: VehicleType;
  transporterId?: string;
  transporterName?: string;
  transporterDocNo?: string;
  transporterDocDate?: Date;
  distance: number;
  hsnCode: string;
  productDescription: string;
  quantity: number;
  unit: string;
  cgstValue: number;
  sgstValue: number;
  igstValue: number;
  cessValue: number;
  transactionType: 'regular' | 'bill_to_ship_to' | 'bill_from_dispatch_from';
  subSupplyType: 'supply' | 'export' | 'job_work' | 'skd_ckd' | 'line_sales' | 'recipient_not_known' | 'exhibition' | 'for_own_use' | 'others';
  documentType: 'tax_invoice' | 'bill_of_supply' | 'delivery_challan' | 'credit_note' | 'others';
}

export interface EWayBillResponse {
  ewbNumber: string;
  ewbDate: Date;
  validUpto: Date;
  status: 'active' | 'cancelled' | 'expired';
  generatedBy: string;
}

export interface EWayBillValidation {
  ewbNumber: string;
  valid: boolean;
  active: boolean;
  expiryDate?: Date;
  remainingHours?: number;
  distance?: number;
  vehicleNumber?: string;
  error?: string;
}

export interface VehicleUpdate {
  ewbNumber: string;
  vehicleNumber: string;
  fromPlace: string;
  fromState: string;
  reasonCode: string;
  reasonRemark: string;
  transMode: TransportMode;
  transDocNo?: string;
  transDocDate?: Date;
  updateDate: Date;
}

export interface EWayBillCancellation {
  ewbNumber: string;
  cancelReason: 'duplicate' | 'data_entry_mistake' | 'order_cancelled' | 'others';
  cancelRemarks: string;
  cancelDate: Date;
}

// ============================================================================
// Pincode Distance Cache
// ============================================================================

interface PincodeLocation {
  pincode: string;
  latitude: number;
  longitude: number;
  city: string;
  state: string;
}

// ============================================================================
// E-Way Bill Generator Service
// ============================================================================

export class EWayBillGenerator extends RuleBasedAIService {
  private pincodeCache: Map<string, PincodeLocation> = new Map();
  private distanceCache: Map<string, number> = new Map();
  private ewayBillRecords: Map<string, EWayBillResponse> = new Map();
  private readonly THRESHOLD_AMOUNT = 50000; // ₹50,000
  private readonly VALIDITY_PER_100KM = 24; // hours
  private readonly EXPIRY_ALERT_HOURS = 12;

  constructor() {
    super({
      serviceName: 'E-Way Bill Generator',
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
   * Check if e-way bill is required for an invoice
   * Requirements: 10.6
   */
  shouldGenerateEWayBill(invoice: Invoice): boolean {
    // E-way bill required if:
    // 1. Invoice value > ₹50,000
    // 2. Interstate movement OR
    // 3. Intrastate movement in states where it's mandatory

    if (invoice.invoiceValue <= this.THRESHOLD_AMOUNT) {
      return false;
    }

    // Interstate movement always requires e-way bill
    if (invoice.isInterstate || invoice.fromState !== invoice.toState) {
      return true;
    }

    // Intrastate movement - check state-specific rules
    // Some states mandate e-way bill for intrastate movement above threshold
    const statesRequiringIntrastate = [
      'Gujarat', 'Karnataka', 'Uttar Pradesh', 'Andhra Pradesh', 
      'Telangana', 'Kerala', 'Rajasthan', 'Haryana'
    ];

    return statesRequiringIntrastate.includes(invoice.fromState);
  }

  /**
   * Generate e-way bill for an invoice
   * Requirements: 10.6, 10.7
   */
  async generateEWayBill(
    invoice: Invoice,
    transportDetails: {
      mode: TransportMode;
      vehicleNumber?: string;
      transporterId?: string;
      transporterName?: string;
    }
  ): Promise<EWayBillResponse> {
    try {
      // Check if e-way bill is required
      if (!this.shouldGenerateEWayBill(invoice)) {
        throw new Error(
          `E-way bill not required. Invoice value ₹${invoice.invoiceValue} is below threshold of ₹${this.THRESHOLD_AMOUNT}`
        );
      }

      // Calculate distance between pincodes
      const distance = await this.calculateDistance(invoice.fromPincode, invoice.toPincode);

      // Prepare e-way bill data
      const ewayBillData: EWayBillData = {
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate,
        invoiceValue: invoice.invoiceValue,
        fromGSTIN: invoice.fromGSTIN,
        fromTradeName: 'Supplier Name', // Would be fetched from database
        fromAddress: 'Supplier Address',
        fromPincode: invoice.fromPincode,
        fromState: invoice.fromState,
        toGSTIN: invoice.toGSTIN,
        toTradeName: 'Customer Name',
        toAddress: 'Customer Address',
        toPincode: invoice.toPincode,
        toState: invoice.toState,
        transportMode: transportDetails.mode,
        vehicleNumber: transportDetails.vehicleNumber,
        transporterId: transportDetails.transporterId,
        transporterName: transportDetails.transporterName,
        distance,
        hsnCode: invoice.hsnCode,
        productDescription: invoice.productDescription,
        quantity: invoice.quantity,
        unit: invoice.unit,
        cgstValue: invoice.cgst,
        sgstValue: invoice.sgst,
        igstValue: invoice.igst,
        cessValue: invoice.cess,
        transactionType: 'regular',
        subSupplyType: 'supply',
        documentType: 'tax_invoice',
      };

      // Validate e-way bill data
      this.validateEWayBillData(ewayBillData);

      // Generate e-way bill through portal API
      const response = await this.submitToPortal(ewayBillData);

      // Store in local records
      this.ewayBillRecords.set(response.ewbNumber, response);

      // Schedule expiry alert
      this.scheduleExpiryAlert(response);

      return response;
    } catch (error) {
      throw error;
    }
  }

  /**
   * Calculate distance between two pincodes
   * Requirements: 10.6
   */
  async calculateDistance(fromPincode: string, toPincode: string): Promise<number> {
    try {
      // Check cache first
      const cacheKey = `${fromPincode}-${toPincode}`;
      if (this.distanceCache.has(cacheKey)) {
        return this.distanceCache.get(cacheKey)!;
      }

      // Get pincode locations
      const fromLocation = await this.getPincodeLocation(fromPincode);
      const toLocation = await this.getPincodeLocation(toPincode);

      // Calculate distance using Haversine formula
      const distance = this.calculateHaversineDistance(
        fromLocation.latitude,
        fromLocation.longitude,
        toLocation.latitude,
        toLocation.longitude
      );

      // Add 10% buffer for actual road distance
      const roadDistance = Math.ceil(distance * 1.1);

      // Cache the result
      this.distanceCache.set(cacheKey, roadDistance);

      return roadDistance;
    } catch (error) {
      // If pincode lookup fails, use default distance
      console.warn('Distance calculation failed, using default', error);
      return 100; // Default 100 km
    }
  }

  /**
   * Get pincode location details
   */
  private async getPincodeLocation(pincode: string): Promise<PincodeLocation> {
    // Check cache
    if (this.pincodeCache.has(pincode)) {
      return this.pincodeCache.get(pincode)!;
    }

    // In production, this would call a pincode API
    // For now, return mock data
    const location: PincodeLocation = {
      pincode,
      latitude: 28.6139 + Math.random() * 10, // Mock coordinates
      longitude: 77.2090 + Math.random() * 10,
      city: 'City',
      state: 'State',
    };

    this.pincodeCache.set(pincode, location);
    return location;
  }

  /**
   * Calculate distance using Haversine formula
   */
  private calculateHaversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    return Math.round(distance);
  }

  /**
   * Convert degrees to radians
   */
  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /**
   * Validate e-way bill data before submission
   */
  private validateEWayBillData(data: EWayBillData): void {
    // Validate required fields
    if (!data.invoiceNumber) {
      throw new Error('Invoice number is required');
    }

    if (!data.fromGSTIN) {
      throw new Error('Supplier GSTIN is required');
    }

    if (!data.fromPincode || !data.toPincode) {
      throw new Error('From and To pincodes are required');
    }

    if (data.invoiceValue <= 0) {
      throw new Error('Invoice value must be greater than 0');
    }

    if (data.distance <= 0) {
      throw new Error('Distance must be greater than 0');
    }

    // Validate vehicle number format if provided
    if (data.vehicleNumber) {
      const vehicleRegex = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,2}[0-9]{4}$/;
      if (!vehicleRegex.test(data.vehicleNumber.replace(/\s/g, ''))) {
        throw new Error('Invalid vehicle number format');
      }
    }

    // Validate pincode format
    const pincodeRegex = /^[1-9][0-9]{5}$/;
    if (!pincodeRegex.test(data.fromPincode) || !pincodeRegex.test(data.toPincode)) {
      throw new Error('Invalid pincode format');
    }
  }

  /**
   * Submit e-way bill to portal
   * Requirements: 10.6
   */
  private async submitToPortal(data: EWayBillData): Promise<EWayBillResponse> {
    try {
      // In production, this would call the actual e-way bill portal API
      // For now, generate mock response

      const ewbNumber = this.generateEWBNumber();
      const ewbDate = new Date();
      const validityHours = this.calculateValidity(data.distance);
      const validUpto = new Date(ewbDate.getTime() + validityHours * 60 * 60 * 1000);

      const response: EWayBillResponse = {
        ewbNumber,
        ewbDate,
        validUpto,
        status: 'active',
        generatedBy: data.fromGSTIN,
      };

      return response;
    } catch (error) {
      throw new Error(`Failed to generate e-way bill: ${error}`);
    }
  }

  /**
   * Generate e-way bill number
   */
  private generateEWBNumber(): string {
    // E-way bill number is 12 digits
    const timestamp = Date.now().toString().slice(-10);
    const random = Math.floor(Math.random() * 100).toString().padStart(2, '0');
    return timestamp + random;
  }

  /**
   * Calculate e-way bill validity based on distance
   * Requirements: 10.7
   */
  calculateValidity(distance: number): number {
    // Validity rules:
    // - Up to 100 km: 1 day (24 hours)
    // - For every additional 100 km or part thereof: 1 additional day
    // - For over-dimensional cargo: 1 day for every 20 km

    const validityDays = Math.ceil(distance / 100);
    return validityDays * this.VALIDITY_PER_100KM;
  }

  /**
   * Check e-way bill validity
   * Requirements: 10.7
   */
  async checkEWayBillValidity(ewbNumber: string): Promise<EWayBillValidation> {
    try {
      // Get e-way bill from records
      const ewayBill = this.ewayBillRecords.get(ewbNumber);

      if (!ewayBill) {
        return {
          ewbNumber,
          valid: false,
          active: false,
          error: 'E-way bill not found',
        };
      }

      const now = new Date();
      const isExpired = now > ewayBill.validUpto;
      const remainingMs = ewayBill.validUpto.getTime() - now.getTime();
      const remainingHours = Math.max(0, Math.floor(remainingMs / (1000 * 60 * 60)));

      return {
        ewbNumber,
        valid: !isExpired,
        active: ewayBill.status === 'active' && !isExpired,
        expiryDate: ewayBill.validUpto,
        remainingHours,
      };
    } catch (error) {
      return {
        ewbNumber,
        valid: false,
        active: false,
        error: error instanceof Error ? error.message : 'Validation failed',
      };
    }
  }

  /**
   * Update vehicle details for e-way bill (Part-B update)
   * Requirements: 10.7
   */
  async updateVehicleDetails(update: VehicleUpdate): Promise<void> {
    try {
      // Validate e-way bill exists and is active
      const validation = await this.checkEWayBillValidity(update.ewbNumber);
      if (!validation.active) {
        throw new Error('E-way bill is not active or has expired');
      }

      // Validate vehicle number format
      const vehicleRegex = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,2}[0-9]{4}$/;
      if (!vehicleRegex.test(update.vehicleNumber.replace(/\s/g, ''))) {
        throw new Error('Invalid vehicle number format');
      }

      // In production, this would call the e-way bill portal API
      // For now, just log the update

      // Update local record
      const ewayBill = this.ewayBillRecords.get(update.ewbNumber);
      if (ewayBill) {
        // Vehicle details would be stored in a separate structure
        console.log('Vehicle updated', { ewbNumber: update.ewbNumber, vehicle: update.vehicleNumber });
      }
    } catch (error) {
      throw error;
    }
  }

  /**
   * Cancel e-way bill
   * Requirements: 10.7
   */
  async cancelEWayBill(cancellation: EWayBillCancellation): Promise<void> {
    try {
      // Validate e-way bill exists
      const ewayBill = this.ewayBillRecords.get(cancellation.ewbNumber);
      if (!ewayBill) {
        throw new Error('E-way bill not found');
      }

      // E-way bill can only be cancelled within 24 hours of generation
      const now = new Date();
      const hoursSinceGeneration = (now.getTime() - ewayBill.ewbDate.getTime()) / (1000 * 60 * 60);
      
      if (hoursSinceGeneration > 24) {
        throw new Error('E-way bill can only be cancelled within 24 hours of generation');
      }

      // In production, this would call the e-way bill portal API
      // Update local record
      ewayBill.status = 'cancelled';
      this.ewayBillRecords.set(cancellation.ewbNumber, ewayBill);

    } catch (error) {
      throw error;
    }
  }

  /**
   * Schedule expiry alert for e-way bill
   * Requirements: 10.7
   */
  private scheduleExpiryAlert(ewayBill: EWayBillResponse): void {
    const alertTime = new Date(
      ewayBill.validUpto.getTime() - this.EXPIRY_ALERT_HOURS * 60 * 60 * 1000
    );

    const now = new Date();
    if (alertTime > now) {
      const delayMs = alertTime.getTime() - now.getTime();
      
      // In production, this would use a job queue or notification service
      setTimeout(() => {
        console.log('E-way bill expiry alert', {
          ewbNumber: ewayBill.ewbNumber,
          expiryDate: ewayBill.validUpto,
          remainingHours: this.EXPIRY_ALERT_HOURS,
        });
      }, delayMs);
    }
  }

  /**
   * Get e-way bills expiring soon
   * Requirements: 10.7
   */
  getExpiringEWayBills(hoursThreshold: number = 12): EWayBillResponse[] {
    const now = new Date();
    const thresholdTime = new Date(now.getTime() + hoursThreshold * 60 * 60 * 1000);

    return Array.from(this.ewayBillRecords.values()).filter(
      (ewb) => ewb.status === 'active' && ewb.validUpto <= thresholdTime && ewb.validUpto > now
    );
  }

  /**
   * Get all e-way bills for a period
   */
  getEWayBills(startDate: Date, endDate: Date): EWayBillResponse[] {
    return Array.from(this.ewayBillRecords.values()).filter(
      (ewb) => ewb.ewbDate >= startDate && ewb.ewbDate <= endDate
    );
  }

  /**
   * Clear e-way bill records (for testing)
   */
  clearRecords(): void {
    this.ewayBillRecords.clear();
    this.distanceCache.clear();
  }
}

// Export singleton instance
export const ewayBillGenerator = new EWayBillGenerator();
