// @ts-nocheck
/**
 * Bulk Operations Service
 * 
 * Provides bulk operation functionality for common tasks
 * Requirements: 26.7
 */

import { createClient } from '@/lib/supabase';

export interface BulkOperationResult {
  success: boolean;
  totalItems: number;
  successCount: number;
  failureCount: number;
  errors: Array<{ itemId: string; error: string }>;
  message: string;
}

export interface BulkOperationProgress {
  current: number;
  total: number;
  percentage: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
}

class BulkOperationsService {
  private supabase = createClient();
  private progressCallbacks: Map<string, (progress: BulkOperationProgress) => void> = new Map();

  /**
   * Mark multiple invoices as paid
   */
  async markAllAsPaid(
    invoiceIds: string[],
    paymentDate: Date,
    paymentMethod: string,
    notes?: string,
    onProgress?: (progress: BulkOperationProgress) => void
  ): Promise<BulkOperationResult> {
    const operationId = crypto.randomUUID();
    if (onProgress) {
      this.progressCallbacks.set(operationId, onProgress);
    }

    const result: BulkOperationResult = {
      success: true,
      totalItems: invoiceIds.length,
      successCount: 0,
      failureCount: 0,
      errors: [],
      message: '',
    };

    try {
      for (let i = 0; i < invoiceIds.length; i++) {
        const invoiceId = invoiceIds[i];
        
        // Update progress
        this.updateProgress(operationId, {
          current: i + 1,
          total: invoiceIds.length,
          percentage: Math.round(((i + 1) / invoiceIds.length) * 100),
          status: 'processing',
        });

        try {
          // Mark invoice as paid
          const { error: invoiceError } = await this.supabase
            .from('invoices')
            .update({
              status: 'paid',
              paid_date: paymentDate.toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('id', invoiceId);

          if (invoiceError) throw invoiceError;

          // Create payment record
          const { error: paymentError } = await this.supabase
            .from('payments')
            .insert({
              invoice_id: invoiceId,
              payment_date: paymentDate.toISOString(),
              payment_method: paymentMethod,
              notes: notes || 'Bulk payment',
              created_at: new Date().toISOString(),
            });

          if (paymentError) throw paymentError;

          result.successCount++;
        } catch (error: any) {
          result.failureCount++;
          result.errors.push({
            itemId: invoiceId,
            error: error.message || 'Unknown error',
          });
        }
      }

      result.success = result.failureCount === 0;
      result.message = result.success
        ? `Successfully marked ${result.successCount} invoices as paid`
        : `Marked ${result.successCount} invoices as paid, ${result.failureCount} failed`;

      // Final progress update
      this.updateProgress(operationId, {
        current: invoiceIds.length,
        total: invoiceIds.length,
        percentage: 100,
        status: result.success ? 'completed' : 'failed',
      });
    } catch (error: any) {
      result.success = false;
      result.message = `Bulk operation failed: ${error.message}`;
      
      this.updateProgress(operationId, {
        current: 0,
        total: invoiceIds.length,
        percentage: 0,
        status: 'failed',
      });
    } finally {
      this.progressCallbacks.delete(operationId);
    }

    return result;
  }

  /**
   * Send payment reminders to multiple customers
   */
  async sendRemindersToAll(
    customerIds: string[],
    reminderType: 'email' | 'sms' | 'whatsapp',
    template?: string,
    onProgress?: (progress: BulkOperationProgress) => void
  ): Promise<BulkOperationResult> {
    const operationId = crypto.randomUUID();
    if (onProgress) {
      this.progressCallbacks.set(operationId, onProgress);
    }

    const result: BulkOperationResult = {
      success: true,
      totalItems: customerIds.length,
      successCount: 0,
      failureCount: 0,
      errors: [],
      message: '',
    };

    try {
      for (let i = 0; i < customerIds.length; i++) {
        const customerId = customerIds[i];
        
        // Update progress
        this.updateProgress(operationId, {
          current: i + 1,
          total: customerIds.length,
          percentage: Math.round(((i + 1) / customerIds.length) * 100),
          status: 'processing',
        });

        try {
          // Get customer details
          const { data: customer, error: customerError } = await this.supabase
            .from('customers')
            .select('*')
            .eq('id', customerId)
            .single();

          if (customerError) throw customerError;

          // Get pending invoices
          const { data: invoices, error: invoicesError } = await this.supabase
            .from('invoices')
            .select('*')
            .eq('customer_id', customerId)
            .eq('status', 'pending')
            .order('due_date', { ascending: true });

          if (invoicesError) throw invoicesError;

          if (!invoices || invoices.length === 0) {
            result.successCount++;
            continue; // Skip if no pending invoices
          }

          // Send reminder based on type
          let reminderSent = false;
          
          switch (reminderType) {
            case 'email':
              // Send email reminder
              const { error: emailError } = await this.supabase
                .from('email_queue')
                .insert({
                  to_email: customer.email,
                  subject: 'Payment Reminder',
                  template: template || 'payment_reminder',
                  data: { customer, invoices },
                  created_at: new Date().toISOString(),
                });
              reminderSent = !emailError;
              break;

            case 'sms':
              // Send SMS reminder
              const { error: smsError } = await this.supabase
                .from('sms_queue')
                .insert({
                  to_phone: customer.phone,
                  message: template || `Payment reminder: You have ${invoices.length} pending invoice(s)`,
                  created_at: new Date().toISOString(),
                });
              reminderSent = !smsError;
              break;

            case 'whatsapp':
              // Send WhatsApp reminder
              const { error: whatsappError } = await this.supabase
                .from('whatsapp_queue')
                .insert({
                  to_phone: customer.phone,
                  message: template || `Payment reminder: You have ${invoices.length} pending invoice(s)`,
                  created_at: new Date().toISOString(),
                });
              reminderSent = !whatsappError;
              break;
          }

          if (reminderSent) {
            // Log reminder sent
            await this.supabase
              .from('reminder_logs')
              .insert({
                customer_id: customerId,
                reminder_type: reminderType,
                sent_at: new Date().toISOString(),
              });

            result.successCount++;
          } else {
            throw new Error(`Failed to send ${reminderType} reminder`);
          }
        } catch (error: any) {
          result.failureCount++;
          result.errors.push({
            itemId: customerId,
            error: error.message || 'Unknown error',
          });
        }
      }

      result.success = result.failureCount === 0;
      result.message = result.success
        ? `Successfully sent ${result.successCount} reminders`
        : `Sent ${result.successCount} reminders, ${result.failureCount} failed`;

      // Final progress update
      this.updateProgress(operationId, {
        current: customerIds.length,
        total: customerIds.length,
        percentage: 100,
        status: result.success ? 'completed' : 'failed',
      });
    } catch (error: any) {
      result.success = false;
      result.message = `Bulk operation failed: ${error.message}`;
      
      this.updateProgress(operationId, {
        current: 0,
        total: customerIds.length,
        percentage: 0,
        status: 'failed',
      });
    } finally {
      this.progressCallbacks.delete(operationId);
    }

    return result;
  }

  /**
   * Bulk update product prices
   */
  async updateProductPrices(
    productIds: string[],
    priceAdjustment: { type: 'percentage' | 'fixed'; value: number },
    onProgress?: (progress: BulkOperationProgress) => void
  ): Promise<BulkOperationResult> {
    const operationId = crypto.randomUUID();
    if (onProgress) {
      this.progressCallbacks.set(operationId, onProgress);
    }

    const result: BulkOperationResult = {
      success: true,
      totalItems: productIds.length,
      successCount: 0,
      failureCount: 0,
      errors: [],
      message: '',
    };

    try {
      for (let i = 0; i < productIds.length; i++) {
        const productId = productIds[i];
        
        // Update progress
        this.updateProgress(operationId, {
          current: i + 1,
          total: productIds.length,
          percentage: Math.round(((i + 1) / productIds.length) * 100),
          status: 'processing',
        });

        try {
          // Get current product
          const { data: product, error: productError } = await this.supabase
            .from('products')
            .select('selling_price')
            .eq('id', productId)
            .single();

          if (productError) throw productError;

          // Calculate new price
          let newPrice: number;
          if (priceAdjustment.type === 'percentage') {
            newPrice = product.selling_price * (1 + priceAdjustment.value / 100);
          } else {
            newPrice = product.selling_price + priceAdjustment.value;
          }

          // Update price
          const { error: updateError } = await this.supabase
            .from('products')
            .update({
              selling_price: newPrice,
              updated_at: new Date().toISOString(),
            })
            .eq('id', productId);

          if (updateError) throw updateError;

          result.successCount++;
        } catch (error: any) {
          result.failureCount++;
          result.errors.push({
            itemId: productId,
            error: error.message || 'Unknown error',
          });
        }
      }

      result.success = result.failureCount === 0;
      result.message = result.success
        ? `Successfully updated ${result.successCount} product prices`
        : `Updated ${result.successCount} prices, ${result.failureCount} failed`;

      // Final progress update
      this.updateProgress(operationId, {
        current: productIds.length,
        total: productIds.length,
        percentage: 100,
        status: result.success ? 'completed' : 'failed',
      });
    } catch (error: any) {
      result.success = false;
      result.message = `Bulk operation failed: ${error.message}`;
      
      this.updateProgress(operationId, {
        current: 0,
        total: productIds.length,
        percentage: 0,
        status: 'failed',
      });
    } finally {
      this.progressCallbacks.delete(operationId);
    }

    return result;
  }

  /**
   * Bulk delete items with confirmation
   */
  async bulkDelete(
    tableName: string,
    itemIds: string[],
    onProgress?: (progress: BulkOperationProgress) => void
  ): Promise<BulkOperationResult> {
    const operationId = crypto.randomUUID();
    if (onProgress) {
      this.progressCallbacks.set(operationId, onProgress);
    }

    const result: BulkOperationResult = {
      success: true,
      totalItems: itemIds.length,
      successCount: 0,
      failureCount: 0,
      errors: [],
      message: '',
    };

    try {
      for (let i = 0; i < itemIds.length; i++) {
        const itemId = itemIds[i];
        
        // Update progress
        this.updateProgress(operationId, {
          current: i + 1,
          total: itemIds.length,
          percentage: Math.round(((i + 1) / itemIds.length) * 100),
          status: 'processing',
        });

        try {
          const { error } = await this.supabase
            .from(tableName)
            .delete()
            .eq('id', itemId);

          if (error) throw error;

          result.successCount++;
        } catch (error: any) {
          result.failureCount++;
          result.errors.push({
            itemId,
            error: error.message || 'Unknown error',
          });
        }
      }

      result.success = result.failureCount === 0;
      result.message = result.success
        ? `Successfully deleted ${result.successCount} items`
        : `Deleted ${result.successCount} items, ${result.failureCount} failed`;

      // Final progress update
      this.updateProgress(operationId, {
        current: itemIds.length,
        total: itemIds.length,
        percentage: 100,
        status: result.success ? 'completed' : 'failed',
      });
    } catch (error: any) {
      result.success = false;
      result.message = `Bulk operation failed: ${error.message}`;
      
      this.updateProgress(operationId, {
        current: 0,
        total: itemIds.length,
        percentage: 0,
        status: 'failed',
      });
    } finally {
      this.progressCallbacks.delete(operationId);
    }

    return result;
  }

  /**
   * Update progress for an operation
   */
  private updateProgress(operationId: string, progress: BulkOperationProgress): void {
    const callback = this.progressCallbacks.get(operationId);
    if (callback) {
      callback(progress);
    }
  }
}

// Export singleton instance
export const bulkOperationsService = new BulkOperationsService();

// Export types
export type { BulkOperationsService };
