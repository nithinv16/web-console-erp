// @ts-nocheck
/**
 * E-Waybill Tracking Service
 * 
 * Allows Part-B updates via mobile app with GPS
 * Tracks validity based on distance
 * Alerts 12 hours before expiry
 * 
 * Requirements: 7.8, 7.9
 */

import { createClient } from '@/lib/supabase';
import { getEWaybillGenerator } from './e-waybill-generator';

// E-Waybill tracking status
interface EWaybillTrackingStatus {
  ewaybillNo: string;
  invoiceNumber: string;
  status: 'active' | 'expired' | 'cancelled' | 'expiring_soon';
  validUpto: Date;
  hoursRemaining: number;
  currentVehicle?: string;
  currentLocation?: string;
  lastUpdated?: Date;
  partBUpdates: Array<{
    vehicleNo: string;
    transporterName?: string;
    updateReason?: string;
    gpsLocation?: string;
    updatedAt: Date;
    updatedBy?: string;
  }>;
}

// GPS location data
interface GPSLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp: Date;
}

// E-Waybill alert
interface EWaybillAlert {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  ewaybillNo: string;
  alertType: 'expiring_soon' | 'expired' | 'part_b_required';
  message: string;
  hoursRemaining?: number;
  validUpto: Date;
  createdAt: Date;
  acknowledged: boolean;
}

/**
 * E-Waybill Tracking Service
 */
export class EWaybillTrackingService {
  private supabase = createClient();
  private eWaybillGenerator = getEWaybillGenerator();

  /**
   * Get tracking status for an e-waybill
   */
  async getTrackingStatus(invoiceId: string): Promise<EWaybillTrackingStatus | null> {
    try {
      // Get invoice with e-waybill details
      const { data: invoice, error } = await this.supabase
        .from('invoices')
        .select(`
          ewaybill_no,
          invoice_number,
          ewaybill_valid_upto,
          ewaybill_vehicle_no,
          ewaybill_cancelled_at,
          ewaybill_part_b_updated_at
        `)
        .eq('id', invoiceId)
        .single();

      if (error || !invoice || !invoice.ewaybill_no) {
        return null;
      }

      // Get Part-B updates
      const { data: partBUpdates } = await this.supabase
        .from('ewaybill_part_b_updates')
        .select('*')
        .eq('invoice_id', invoiceId)
        .order('created_at', { ascending: false });

      // Calculate hours remaining
      const validUpto = new Date(invoice.ewaybill_valid_upto);
      const now = new Date();
      const hoursRemaining = Math.max(0, (validUpto.getTime() - now.getTime()) / (1000 * 60 * 60));

      // Determine status
      let status: 'active' | 'expired' | 'cancelled' | 'expiring_soon' = 'active';
      if (invoice.ewaybill_cancelled_at) {
        status = 'cancelled';
      } else if (hoursRemaining <= 0) {
        status = 'expired';
      } else if (hoursRemaining <= 12) {
        status = 'expiring_soon';
      }

      // Get current location from latest Part-B update
      const latestUpdate = partBUpdates?.[0];

      return {
        ewaybillNo: invoice.ewaybill_no,
        invoiceNumber: invoice.invoice_number,
        status,
        validUpto,
        hoursRemaining: Math.round(hoursRemaining * 10) / 10,
        currentVehicle: invoice.ewaybill_vehicle_no,
        currentLocation: latestUpdate?.gps_location,
        lastUpdated: invoice.ewaybill_part_b_updated_at
          ? new Date(invoice.ewaybill_part_b_updated_at)
          : undefined,
        partBUpdates:
          partBUpdates?.map((update) => ({
            vehicleNo: update.vehicle_no,
            transporterName: update.transporter_name,
            updateReason: update.update_reason,
            gpsLocation: update.gps_location,
            updatedAt: new Date(update.created_at),
            updatedBy: update.updated_by,
          })) || [],
      };
    } catch (error) {
      console.error('Error getting tracking status:', error);
      return null;
    }
  }

  /**
   * Update Part-B with GPS location (mobile app)
   */
  async updatePartBWithGPS(
    invoiceId: string,
    vehicleNo: string,
    gpsLocation: GPSLocation,
    transporterId?: string,
    transporterName?: string,
    updateReason?: string,
    updatedBy?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      // Format GPS location
      const gpsString = `${gpsLocation.latitude},${gpsLocation.longitude}`;

      // Update Part-B
      const result = await this.eWaybillGenerator.updatePartB(
        invoiceId,
        {
          vehicleNo,
          fromPlace: '', // Will be filled from invoice
          fromState: '', // Will be filled from invoice
          reasonCode: '1', // Transshipment
          reasonRem: updateReason,
          transporterId,
          transporterName,
          transMode: '1', // Road
        },
        gpsString,
        updatedBy
      );

      if (!result.success) {
        return {
          success: false,
          error: result.error?.message || 'Failed to update Part-B',
        };
      }

      return { success: true };
    } catch (error) {
      console.error('Error updating Part-B with GPS:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update Part-B',
      };
    }
  }

  /**
   * Check for expiring e-waybills and create alerts
   * Should be run periodically (e.g., every hour)
   */
  async checkExpiringEWaybills(): Promise<void> {
    try {
      // Get e-waybills expiring within 12 hours
      const { data: expiringEWaybills, error } = await this.supabase.rpc('check_ewaybill_expiry');

      if (error || !expiringEWaybills) {
        console.error('Failed to check expiring e-waybills:', error);
        return;
      }

      // Create alerts for each expiring e-waybill
      for (const ewaybill of expiringEWaybills) {
        await this.createExpiryAlert(
          ewaybill.invoice_id,
          ewaybill.invoice_number,
          ewaybill.ewaybill_no,
          ewaybill.valid_upto,
          ewaybill.hours_remaining
        );
      }
    } catch (error) {
      console.error('Error checking expiring e-waybills:', error);
    }
  }

  /**
   * Create expiry alert
   */
  private async createExpiryAlert(
    invoiceId: string,
    invoiceNumber: string,
    ewaybillNo: string,
    validUpto: Date,
    hoursRemaining: number
  ): Promise<void> {
    try {
      // Check if alert already exists
      const { data: existingAlert } = await this.supabase
        .from('ewaybill_alerts')
        .select('id')
        .eq('invoice_id', invoiceId)
        .eq('alert_type', 'expiring_soon')
        .eq('acknowledged', false)
        .single();

      if (existingAlert) {
        // Alert already exists
        return;
      }

      // Get company_id from invoice
      const { data: invoice } = await this.supabase
        .from('invoices')
        .select('company_id')
        .eq('id', invoiceId)
        .single();

      if (!invoice) return;

      // Create alert
      await this.supabase.from('ewaybill_alerts').insert({
        invoice_id: invoiceId,
        invoice_number: invoiceNumber,
        ewaybill_no: ewaybillNo,
        alert_type: 'expiring_soon',
        message: `E-Waybill ${ewaybillNo} for invoice ${invoiceNumber} will expire in ${Math.round(hoursRemaining)} hours`,
        hours_remaining: hoursRemaining,
        valid_upto: validUpto,
        acknowledged: false,
        created_at: new Date().toISOString(),
      });

      // Create notification
      await this.supabase.from('notifications').insert({
        company_id: invoice.company_id,
        type: 'warning',
        title: 'E-Waybill Expiring Soon',
        message: `E-Waybill ${ewaybillNo} for invoice ${invoiceNumber} will expire in ${Math.round(hoursRemaining)} hours. Please update Part-B or extend validity.`,
        data: {
          invoice_id: invoiceId,
          invoice_number: invoiceNumber,
          ewaybill_no: ewaybillNo,
          hours_remaining: hoursRemaining,
        },
        created_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Failed to create expiry alert:', error);
    }
  }

  /**
   * Get all active alerts
   */
  async getActiveAlerts(companyId?: string): Promise<EWaybillAlert[]> {
    try {
      let query = this.supabase
        .from('ewaybill_alerts')
        .select(`
          *,
          invoices!inner(company_id)
        `)
        .eq('acknowledged', false)
        .order('created_at', { ascending: false });

      if (companyId) {
        query = query.eq('invoices.company_id', companyId);
      }

      const { data: alerts, error } = await query;

      if (error || !alerts) {
        return [];
      }

      return alerts.map((alert: any) => ({
        id: alert.id,
        invoiceId: alert.invoice_id,
        invoiceNumber: alert.invoice_number,
        ewaybillNo: alert.ewaybill_no,
        alertType: alert.alert_type,
        message: alert.message,
        hoursRemaining: alert.hours_remaining,
        validUpto: new Date(alert.valid_upto),
        createdAt: new Date(alert.created_at),
        acknowledged: alert.acknowledged,
      }));
    } catch (error) {
      console.error('Error getting active alerts:', error);
      return [];
    }
  }

  /**
   * Acknowledge alert
   */
  async acknowledgeAlert(alertId: string): Promise<void> {
    try {
      await this.supabase
        .from('ewaybill_alerts')
        .update({
          acknowledged: true,
          acknowledged_at: new Date().toISOString(),
        })
        .eq('id', alertId);
    } catch (error) {
      console.error('Failed to acknowledge alert:', error);
    }
  }

  /**
   * Get e-waybill statistics
   */
  async getStatistics(startDate?: Date, endDate?: Date): Promise<{
    totalEWaybills: number;
    activeEWaybills: number;
    expiredEWaybills: number;
    cancelledEWaybills: number;
    expiringWithin12Hours: number;
    partBUpdates: number;
  }> {
    try {
      // Get statistics from database function
      const { data, error } = await this.supabase.rpc('get_ewaybill_statistics', {
        p_start_date: startDate?.toISOString().split('T')[0],
        p_end_date: endDate?.toISOString().split('T')[0],
      });

      if (error || !data || data.length === 0) {
        return {
          totalEWaybills: 0,
          activeEWaybills: 0,
          expiredEWaybills: 0,
          cancelledEWaybills: 0,
          expiringWithin12Hours: 0,
          partBUpdates: 0,
        };
      }

      const stats = data[0];

      // Get expiring count
      const { data: expiringData } = await this.supabase.rpc('check_ewaybill_expiry');
      const expiringCount = expiringData?.length || 0;

      // Get Part-B updates count
      let partBQuery = this.supabase.from('ewaybill_part_b_updates').select('id', { count: 'exact' });

      if (startDate) {
        partBQuery = partBQuery.gte('created_at', startDate.toISOString());
      }
      if (endDate) {
        partBQuery = partBQuery.lte('created_at', endDate.toISOString());
      }

      const { count: partBCount } = await partBQuery;

      return {
        totalEWaybills: Number(stats.ewaybills_generated) || 0,
        activeEWaybills: Number(stats.ewaybills_active) || 0,
        expiredEWaybills: Number(stats.ewaybills_expired) || 0,
        cancelledEWaybills: Number(stats.ewaybills_cancelled) || 0,
        expiringWithin12Hours: expiringCount,
        partBUpdates: partBCount || 0,
      };
    } catch (error) {
      console.error('Error getting e-waybill statistics:', error);
      return {
        totalEWaybills: 0,
        activeEWaybills: 0,
        expiredEWaybills: 0,
        cancelledEWaybills: 0,
        expiringWithin12Hours: 0,
        partBUpdates: 0,
      };
    }
  }

  /**
   * Get Part-B update history for an invoice
   */
  async getPartBHistory(invoiceId: string): Promise<Array<{
    vehicleNo: string;
    transporterName?: string;
    updateReason?: string;
    gpsLocation?: string;
    updatedAt: Date;
    updatedBy?: string;
  }>> {
    try {
      const { data: updates, error } = await this.supabase
        .from('ewaybill_part_b_updates')
        .select('*')
        .eq('invoice_id', invoiceId)
        .order('created_at', { ascending: false });

      if (error || !updates) {
        return [];
      }

      return updates.map((update) => ({
        vehicleNo: update.vehicle_no,
        transporterName: update.transporter_name,
        updateReason: update.update_reason,
        gpsLocation: update.gps_location,
        updatedAt: new Date(update.created_at),
        updatedBy: update.updated_by,
      }));
    } catch (error) {
      console.error('Error getting Part-B history:', error);
      return [];
    }
  }

  /**
   * Extend e-waybill validity
   * In production, this would call GSP API to extend validity
   */
  async extendValidity(invoiceId: string, additionalDays: number): Promise<{
    success: boolean;
    newValidUpto?: Date;
    error?: string;
  }> {
    try {
      const { data: invoice, error: fetchError } = await this.supabase
        .from('invoices')
        .select('ewaybill_no, ewaybill_valid_upto, ewaybill_cancelled_at')
        .eq('id', invoiceId)
        .single();

      if (fetchError || !invoice || !invoice.ewaybill_no) {
        return {
          success: false,
          error: 'E-waybill not found',
        };
      }

      if (invoice.ewaybill_cancelled_at) {
        return {
          success: false,
          error: 'Cannot extend cancelled e-waybill',
        };
      }

      // Calculate new validity
      const currentValidity = new Date(invoice.ewaybill_valid_upto);
      const newValidity = new Date(currentValidity.getTime() + additionalDays * 24 * 60 * 60 * 1000);

      // Update invoice
      const { error: updateError } = await this.supabase
        .from('invoices')
        .update({
          ewaybill_valid_upto: newValidity.toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoiceId);

      if (updateError) {
        return {
          success: false,
          error: 'Failed to extend validity',
        };
      }

      return {
        success: true,
        newValidUpto: newValidity,
      };
    } catch (error) {
      console.error('Error extending validity:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to extend validity',
      };
    }
  }
}

// Export singleton instance
let eWaybillTrackingInstance: EWaybillTrackingService | null = null;

export function getEWaybillTracking(): EWaybillTrackingService {
  if (!eWaybillTrackingInstance) {
    eWaybillTrackingInstance = new EWaybillTrackingService();
  }
  return eWaybillTrackingInstance;
}

// Export types
export type { EWaybillTrackingStatus, GPSLocation, EWaybillAlert };
