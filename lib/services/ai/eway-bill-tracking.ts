// @ts-nocheck
/**
 * E-Way Bill Vehicle Tracking Service
 * 
 * Comprehensive vehicle tracking and monitoring for e-way bills including:
 * - Vehicle number updates (Part-B updates)
 * - Expiry alerts for long-distance shipments
 * - E-way bill validity checking
 * - Multi-vehicle tracking for consolidated shipments
 * - Real-time status monitoring
 * 
 * Requirements: 10.7
 */

import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';
import { EWayBillResponse, TransportMode } from './eway-bill-generator';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface VehicleTrackingRecord {
  ewbNumber: string;
  vehicleNumber: string;
  transportMode: TransportMode;
  fromPlace: string;
  fromState: string;
  toPlace: string;
  toState: string;
  distance: number;
  startDate: Date;
  expectedArrivalDate: Date;
  actualArrivalDate?: Date;
  currentLocation?: string;
  status: 'in_transit' | 'delivered' | 'delayed' | 'cancelled';
  updates: VehicleUpdateHistory[];
}

export interface VehicleUpdateHistory {
  updateDate: Date;
  oldVehicleNumber?: string;
  newVehicleNumber: string;
  reasonCode: string;
  reasonRemark: string;
  updatedBy: string;
  transDocNo?: string;
  transDocDate?: Date;
}

export interface ExpiryAlert {
  ewbNumber: string;
  vehicleNumber: string;
  expiryDate: Date;
  remainingHours: number;
  distance: number;
  currentLocation?: string;
  alertLevel: 'info' | 'warning' | 'critical';
  alertMessage: string;
  suggestedAction: string;
}

export interface ValidityCheckResult {
  ewbNumber: string;
  isValid: boolean;
  isActive: boolean;
  expiryDate: Date;
  remainingHours: number;
  remainingDays: number;
  status: 'valid' | 'expiring_soon' | 'expired' | 'cancelled';
  canExtend: boolean;
  extensionRequired: boolean;
  details: string;
}

export interface ConsolidatedShipment {
  consolidatedEWBNumber: string;
  mainVehicleNumber: string;
  transportMode: TransportMode;
  ewayBills: string[];
  totalValue: number;
  totalDistance: number;
  startDate: Date;
  validUpto: Date;
  status: 'active' | 'completed' | 'cancelled';
}

export interface VehicleChangeRequest {
  ewbNumber: string;
  newVehicleNumber: string;
  fromPlace: string;
  fromState: string;
  reasonCode: 'BREAKDOWN' | 'TRANSHIPMENT' | 'FIRST_TIME' | 'OTHERS';
  reasonRemark: string;
  transMode: TransportMode;
  transDocNo?: string;
  transDocDate?: Date;
}

// ============================================================================
// E-Way Bill Vehicle Tracking Service
// ============================================================================

export class EWayBillTracking extends RuleBasedAIService {
  private trackingRecords: Map<string, VehicleTrackingRecord> = new Map();
  private consolidatedShipments: Map<string, ConsolidatedShipment> = new Map();
  private expiryAlerts: Map<string, ExpiryAlert[]> = new Map();
  
  private readonly ALERT_THRESHOLDS = {
    INFO: 48, // 48 hours before expiry
    WARNING: 24, // 24 hours before expiry
    CRITICAL: 12, // 12 hours before expiry
  };

  private readonly VALIDITY_PER_100KM = 24; // hours
  private readonly MAX_UPDATES_PER_DAY = 3;

  constructor() {
    super({
      serviceName: 'E-Way Bill Vehicle Tracking',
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
   * Start tracking a vehicle for an e-way bill
   * Requirements: 10.7
   */
  async startTracking(
    ewbNumber: string,
    ewayBill: EWayBillResponse,
    vehicleDetails: {
      vehicleNumber: string;
      transportMode: TransportMode;
      fromPlace: string;
      fromState: string;
      toPlace: string;
      toState: string;
      distance: number;
    }
  ): Promise<VehicleTrackingRecord> {
    try {
      // Calculate expected arrival
      const travelTimeHours = this.calculateTravelTime(
        vehicleDetails.distance,
        vehicleDetails.transportMode
      );
      const expectedArrivalDate = new Date(
        ewayBill.ewbDate.getTime() + travelTimeHours * 60 * 60 * 1000
      );

      const trackingRecord: VehicleTrackingRecord = {
        ewbNumber,
        vehicleNumber: vehicleDetails.vehicleNumber,
        transportMode: vehicleDetails.transportMode,
        fromPlace: vehicleDetails.fromPlace,
        fromState: vehicleDetails.fromState,
        toPlace: vehicleDetails.toPlace,
        toState: vehicleDetails.toState,
        distance: vehicleDetails.distance,
        startDate: ewayBill.ewbDate,
        expectedArrivalDate,
        status: 'in_transit',
        updates: [],
      };

      this.trackingRecords.set(ewbNumber, trackingRecord);

      // Schedule expiry alerts
      this.scheduleExpiryAlerts(ewbNumber, ewayBill.validUpto);

      return trackingRecord;
    } catch (error) {
      throw error;
    }
  }

  /**
   * Update vehicle number for an e-way bill (Part-B update)
   * Requirements: 10.7
   */
  async updateVehicleNumber(request: VehicleChangeRequest): Promise<void> {
    try {
      // Get tracking record
      const trackingRecord = this.trackingRecords.get(request.ewbNumber);
      if (!trackingRecord) {
        throw new Error('E-way bill tracking record not found');
      }

      // Check if e-way bill is still valid
      const validityCheck = await this.checkValidity(request.ewbNumber);
      if (!validityCheck.isValid) {
        throw new Error('E-way bill has expired. Cannot update vehicle number.');
      }

      // Check update frequency (max 3 updates per day)
      const todayUpdates = trackingRecord.updates.filter((update) => {
        const updateDate = new Date(update.updateDate);
        const today = new Date();
        return (
          updateDate.getDate() === today.getDate() &&
          updateDate.getMonth() === today.getMonth() &&
          updateDate.getFullYear() === today.getFullYear()
        );
      });

      if (todayUpdates.length >= this.MAX_UPDATES_PER_DAY) {
        throw new Error(
          `Maximum ${this.MAX_UPDATES_PER_DAY} vehicle updates per day exceeded`
        );
      }

      // Validate new vehicle number format
      this.validateVehicleNumber(request.newVehicleNumber);

      // Create update history entry
      const updateHistory: VehicleUpdateHistory = {
        updateDate: new Date(),
        oldVehicleNumber: trackingRecord.vehicleNumber,
        newVehicleNumber: request.newVehicleNumber,
        reasonCode: request.reasonCode,
        reasonRemark: request.reasonRemark,
        updatedBy: 'system', // Would be actual user ID in production
        transDocNo: request.transDocNo,
        transDocDate: request.transDocDate,
      };

      // Update tracking record
      trackingRecord.vehicleNumber = request.newVehicleNumber;
      trackingRecord.updates.push(updateHistory);
      trackingRecord.currentLocation = request.fromPlace;

      this.trackingRecords.set(request.ewbNumber, trackingRecord);

      // In production, this would call the e-way bill portal API
    } catch (error) {
      throw error;
    }
  }

  /**
   * Check e-way bill validity
   * Requirements: 10.7
   */
  async checkValidity(ewbNumber: string): Promise<ValidityCheckResult> {
    try {
      const trackingRecord = this.trackingRecords.get(ewbNumber);
      if (!trackingRecord) {
        throw new Error('E-way bill tracking record not found');
      }

      // Calculate validity based on distance
      const validityHours = Math.ceil(trackingRecord.distance / 100) * this.VALIDITY_PER_100KM;
      const expiryDate = new Date(
        trackingRecord.startDate.getTime() + validityHours * 60 * 60 * 1000
      );

      const now = new Date();
      const remainingMs = expiryDate.getTime() - now.getTime();
      const remainingHours = Math.max(0, Math.floor(remainingMs / (1000 * 60 * 60)));
      const remainingDays = Math.max(0, Math.floor(remainingHours / 24));

      const isExpired = now > expiryDate;
      const isExpiringSoon = remainingHours <= this.ALERT_THRESHOLDS.WARNING;

      let status: 'valid' | 'expiring_soon' | 'expired' | 'cancelled';
      if (trackingRecord.status === 'cancelled') {
        status = 'cancelled';
      } else if (isExpired) {
        status = 'expired';
      } else if (isExpiringSoon) {
        status = 'expiring_soon';
      } else {
        status = 'valid';
      }

      const canExtend = !isExpired && trackingRecord.status === 'in_transit';
      const extensionRequired = isExpiringSoon && trackingRecord.status === 'in_transit';

      let details = '';
      if (status === 'expired') {
        details = `E-way bill expired ${Math.abs(remainingHours)} hours ago`;
      } else if (status === 'expiring_soon') {
        details = `E-way bill expiring in ${remainingHours} hours`;
      } else if (status === 'valid') {
        details = `E-way bill valid for ${remainingDays} days (${remainingHours} hours)`;
      } else {
        details = 'E-way bill has been cancelled';
      }

      return {
        ewbNumber,
        isValid: !isExpired && trackingRecord.status !== 'cancelled',
        isActive: trackingRecord.status === 'in_transit',
        expiryDate,
        remainingHours,
        remainingDays,
        status,
        canExtend,
        extensionRequired,
        details,
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Schedule expiry alerts for an e-way bill
   * Requirements: 10.7
   */
  private scheduleExpiryAlerts(ewbNumber: string, expiryDate: Date): void {
    const alerts: ExpiryAlert[] = [];
    const now = new Date();

    // Schedule alerts at different thresholds
    const thresholds = [
      { hours: this.ALERT_THRESHOLDS.INFO, level: 'info' as const },
      { hours: this.ALERT_THRESHOLDS.WARNING, level: 'warning' as const },
      { hours: this.ALERT_THRESHOLDS.CRITICAL, level: 'critical' as const },
    ];

    thresholds.forEach(({ hours, level }) => {
      const alertTime = new Date(expiryDate.getTime() - hours * 60 * 60 * 1000);

      if (alertTime > now) {
        const trackingRecord = this.trackingRecords.get(ewbNumber);
        if (trackingRecord) {
          const alert: ExpiryAlert = {
            ewbNumber,
            vehicleNumber: trackingRecord.vehicleNumber,
            expiryDate,
            remainingHours: hours,
            distance: trackingRecord.distance,
            currentLocation: trackingRecord.currentLocation,
            alertLevel: level,
            alertMessage: this.getAlertMessage(level, hours),
            suggestedAction: this.getSuggestedAction(level),
          };

          alerts.push(alert);

          // In production, this would use a job queue or notification service
          const delayMs = alertTime.getTime() - now.getTime();
          setTimeout(() => {
            this.sendExpiryAlert(alert);
          }, delayMs);
        }
      }
    });

    this.expiryAlerts.set(ewbNumber, alerts);
  }

  /**
   * Get alert message based on level
   */
  private getAlertMessage(level: 'info' | 'warning' | 'critical', hours: number): string {
    switch (level) {
      case 'info':
        return `E-way bill will expire in ${hours} hours. Please monitor the shipment.`;
      case 'warning':
        return `E-way bill expiring in ${hours} hours. Consider extending if delivery is delayed.`;
      case 'critical':
        return `URGENT: E-way bill expiring in ${hours} hours! Immediate action required.`;
    }
  }

  /**
   * Get suggested action based on alert level
   */
  private getSuggestedAction(level: 'info' | 'warning' | 'critical'): string {
    switch (level) {
      case 'info':
        return 'Monitor shipment progress and ensure timely delivery.';
      case 'warning':
        return 'Contact transporter to confirm delivery timeline. Extend e-way bill if needed.';
      case 'critical':
        return 'Extend e-way bill immediately or ensure delivery within validity period.';
    }
  }

  /**
   * Send expiry alert
   */
  private sendExpiryAlert(alert: ExpiryAlert): void {
    // In production, this would send notifications via SMS, email, WhatsApp, etc.
    console.log('E-way bill expiry alert', alert);
  }

  /**
   * Get expiring e-way bills
   * Requirements: 10.7
   */
  async getExpiringEWayBills(hoursThreshold: number = 24): Promise<ExpiryAlert[]> {
    const alerts: ExpiryAlert[] = [];
    const now = new Date();

    const entries = Array.from(this.trackingRecords.entries());
    for (const [ewbNumber, trackingRecord] of entries) {
      if (trackingRecord.status !== 'in_transit') {
        continue;
      }

      const validityCheck = await this.checkValidity(ewbNumber);
      
      if (validityCheck.remainingHours <= hoursThreshold && validityCheck.remainingHours > 0) {
        const alertLevel =
          validityCheck.remainingHours <= this.ALERT_THRESHOLDS.CRITICAL
            ? 'critical'
            : validityCheck.remainingHours <= this.ALERT_THRESHOLDS.WARNING
            ? 'warning'
            : 'info';

        alerts.push({
          ewbNumber,
          vehicleNumber: trackingRecord.vehicleNumber,
          expiryDate: validityCheck.expiryDate,
          remainingHours: validityCheck.remainingHours,
          distance: trackingRecord.distance,
          currentLocation: trackingRecord.currentLocation,
          alertLevel,
          alertMessage: this.getAlertMessage(alertLevel, validityCheck.remainingHours),
          suggestedAction: this.getSuggestedAction(alertLevel),
        });
      }
    }

    return alerts.sort((a, b) => a.remainingHours - b.remainingHours);
  }

  /**
   * Mark shipment as delivered
   */
  async markDelivered(ewbNumber: string, actualArrivalDate?: Date): Promise<void> {
    const trackingRecord = this.trackingRecords.get(ewbNumber);
    if (!trackingRecord) {
      throw new Error('E-way bill tracking record not found');
    }

    trackingRecord.status = 'delivered';
    trackingRecord.actualArrivalDate = actualArrivalDate || new Date();
    this.trackingRecords.set(ewbNumber, trackingRecord);
  }

  /**
   * Mark shipment as delayed
   */
  async markDelayed(ewbNumber: string, reason: string): Promise<void> {
    const trackingRecord = this.trackingRecords.get(ewbNumber);
    if (!trackingRecord) {
      throw new Error('E-way bill tracking record not found');
    }

    trackingRecord.status = 'delayed';
    this.trackingRecords.set(ewbNumber, trackingRecord);
  }

  /**
   * Create consolidated shipment
   */
  async createConsolidatedShipment(
    ewayBills: string[],
    mainVehicleNumber: string,
    transportMode: TransportMode
  ): Promise<ConsolidatedShipment> {
    try {
      // Validate all e-way bills exist and are valid
      const trackingRecords = ewayBills.map((ewb) => {
        const record = this.trackingRecords.get(ewb);
        if (!record) {
          throw new Error(`E-way bill ${ewb} not found`);
        }
        return record;
      });

      // Calculate total value and distance
      const totalValue = 0; // Would be calculated from actual invoice values
      const totalDistance = Math.max(...trackingRecords.map((r) => r.distance));

      // Calculate validity
      const validityHours = Math.ceil(totalDistance / 100) * this.VALIDITY_PER_100KM;
      const startDate = new Date();
      const validUpto = new Date(startDate.getTime() + validityHours * 60 * 60 * 1000);

      const consolidatedEWBNumber = `CEWB${Date.now()}`;

      const consolidatedShipment: ConsolidatedShipment = {
        consolidatedEWBNumber,
        mainVehicleNumber,
        transportMode,
        ewayBills,
        totalValue,
        totalDistance,
        startDate,
        validUpto,
        status: 'active',
      };

      this.consolidatedShipments.set(consolidatedEWBNumber, consolidatedShipment);

      return consolidatedShipment;
    } catch (error) {
      throw error;
    }
  }

  /**
   * Get tracking record
   */
  getTrackingRecord(ewbNumber: string): VehicleTrackingRecord | undefined {
    return this.trackingRecords.get(ewbNumber);
  }

  /**
   * Get all tracking records
   */
  getAllTrackingRecords(): VehicleTrackingRecord[] {
    return Array.from(this.trackingRecords.values());
  }

  /**
   * Get active shipments
   */
  getActiveShipments(): VehicleTrackingRecord[] {
    return Array.from(this.trackingRecords.values()).filter(
      (record) => record.status === 'in_transit'
    );
  }

  /**
   * Get shipments by vehicle number
   */
  getShipmentsByVehicle(vehicleNumber: string): VehicleTrackingRecord[] {
    return Array.from(this.trackingRecords.values()).filter(
      (record) => record.vehicleNumber === vehicleNumber
    );
  }

  /**
   * Calculate travel time based on distance and transport mode
   */
  private calculateTravelTime(distance: number, mode: TransportMode): number {
    // Average speeds (km/h)
    const speeds = {
      road: 50,
      rail: 60,
      air: 500,
      ship: 30,
    };

    const speed = speeds[mode];
    return Math.ceil(distance / speed);
  }

  /**
   * Validate vehicle number format
   */
  private validateVehicleNumber(vehicleNumber: string): void {
    // Indian vehicle number format: XX00XX0000 or XX00XXX0000
    const vehicleRegex = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/;
    const normalized = vehicleNumber.replace(/\s/g, '').toUpperCase();

    if (!vehicleRegex.test(normalized)) {
      throw new Error(
        'Invalid vehicle number format. Expected format: XX00XX0000 (e.g., DL01AB1234)'
      );
    }
  }

  /**
   * Get vehicle update history
   */
  getVehicleUpdateHistory(ewbNumber: string): VehicleUpdateHistory[] {
    const trackingRecord = this.trackingRecords.get(ewbNumber);
    return trackingRecord?.updates || [];
  }

  /**
   * Clear tracking records (for testing)
   */
  clearRecords(): void {
    this.trackingRecords.clear();
    this.consolidatedShipments.clear();
    this.expiryAlerts.clear();
  }
}

// Export singleton instance
export const ewayBillTracking = new EWayBillTracking();
