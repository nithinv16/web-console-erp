/**
 * Comprehensive Field Operations Service
 * 
 * GPS check-ins, voice commands, and offline sync
 */

import { createClient } from '@/lib/supabase/server';

export class FieldOperationsService {
    /**
     * Record customer check-in with GPS
     */
    static async recordCheckin(params: {
        organizationId: string;
        userId: string;
        customerId: string;
        latitude: number;
        longitude: number;
        locationAccuracy?: number;
        photoUrl?: string;
        visitPurpose: 'sales' | 'collection' | 'support' | 'delivery';
        notes?: string;
    }): Promise<string> {
        const supabase = await createClient();

        // Reverse geocode to get address (simplified)
        const address = await this.reverseGeocode(params.latitude, params.longitude);

        const { data, error } = await supabase
            .from('customer_checkins')
            .insert({
                organization_id: params.organizationId,
                user_id: params.userId,
                customer_id: params.customerId,
                latitude: params.latitude,
                longitude: params.longitude,
                location_accuracy: params.locationAccuracy,
                address,
                checkin_photo_url: params.photoUrl,
                photo_verified: !!params.photoUrl,
                visit_purpose: params.visitPurpose,
                visit_notes: params.notes,
            })
            .select()
            .single();

        if (error) throw error;

        return data.id;
    }

    /**
     * Record checkout
     */
    static async recordCheckout(checkinId: string): Promise<void> {
        const supabase = await createClient();

        const { data: checkin } = await supabase
            .from('customer_checkins')
            .select('checkin_time')
            .eq('id', checkinId)
            .single();

        if (!checkin) return;

        const checkinTime = new Date(checkin.checkin_time);
        const checkoutTime = new Date();
        const durationMinutes = Math.floor((checkoutTime.getTime() - checkinTime.getTime()) / (1000 * 60));

        await supabase
            .from('customer_checkins')
            .update({
                checkout_time: checkoutTime.toISOString(),
                visit_duration_minutes: durationMinutes,
            })
            .eq('id', checkinId);
    }

    /**
     * Execute voice command
     */
    static async executeVoiceCommand(params: {
        organizationId: string;
        userId: string;
        recordingId: string;
        commandText: string;
        commandType: string;
        commandParams?: any;
    }): Promise<{ result: any; feedbackText: string }> {
        const supabase = await createClient();

        // Log command
        const { data: command } = await supabase
            .from('voice_commands_log')
            .insert({
                organization_id: params.organizationId,
                user_id: params.userId,
                voice_recording_id: params.recordingId,
                command_text: params.commandText,
                command_type: params.commandType,
                command_params: params.commandParams,
                execution_status: 'executing',
            })
            .select()
            .single();

        try {
            let result: any;
            let feedbackText = '';

            // Execute based on command type
            switch (params.commandType) {
                case 'check_stock':
                    result = await this.getStockLevels(params.organizationId, params.commandParams);
                    feedbackText = `Found ${result.products.length} products in stock.`;
                    break;

                case 'create_invoice':
                    feedbackText = 'Invoice creation started. Please add products.';
                    result = { status: 'started' };
                    break;

                case 'check_payment':
                    result = await this.getPendingPayments(params.organizationId);
                    feedbackText = `You have ${result.count} pending payments totaling ₹${result.total}.`;
                    break;

                case 'find_customer':
                    const customerName = params.commandParams?.customerName;
                    result = await this.findCustomer(params.organizationId, customerName);
                    feedbackText = result
                        ? `Found customer: ${result.name}`
                        : 'Customer not found.';
                    break;

                default:
                    feedbackText = 'Command not recognized.';
                    result = { error: 'Unknown command' };
            }

            // Update command log
            await supabase
                .from('voice_commands_log')
                .update({
                    execution_status: 'completed',
                    execution_result: result,
                    feedback_text: feedbackText,
                    executed_at: new Date().toISOString(),
                })
                .eq('id', command!.id);

            return { result, feedbackText };
        } catch (error: any) {
            await supabase
                .from('voice_commands_log')
                .update({
                    execution_status: 'failed',
                    error_message: error.message,
                })
                .eq('id', command!.id);

            throw error;
        }
    }

    /**
     * Queue data for offline sync
     */
    static async queueOfflineData(params: {
        organizationId: string;
        userId: string;
        dataType: 'voice_recording' | 'product_image' | 'checkin' | 'command';
        dataPayload: any;
        localFilePath?: string;
        priority?: number;
    }): Promise<string> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('offline_sync_queue')
            .insert({
                organization_id: params.organizationId,
                user_id: params.userId,
                data_type: params.dataType,
                data_payload: params.dataPayload,
                local_file_path: params.localFilePath,
                priority: params.priority || 5,
                sync_status: 'queued',
            })
            .select()
            .single();

        if (error) throw error;

        return data.id;
    }

    /**
     * Process offline sync queue
     */
    static async processOfflineQueue(organizationId: string, userId: string): Promise<number> {
        const supabase = await createClient();

        const { data: queueItems } = await supabase
            .from('offline_sync_queue')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('user_id', userId)
            .eq('sync_status', 'queued')
            .order('priority', { ascending: false })
            .order('created_at')
            .limit(10); // Process 10 at a time

        if (!queueItems) return 0;

        let processedCount = 0;

        for (const item of queueItems) {
            try {
                await supabase
                    .from('offline_sync_queue')
                    .update({
                        sync_status: 'syncing',
                        last_sync_attempt: new Date().toISOString(),
                        sync_attempts: (item.sync_attempts || 0) + 1,
                    })
                    .eq('id', item.id);

                // Process based on data type
                // (Actual implementation would upload files, create records, etc.)

                await supabase
                    .from('offline_sync_queue')
                    .update({
                        sync_status: 'completed',
                        synced_at: new Date().toISOString(),
                    })
                    .eq('id', item.id);

                processedCount++;
            } catch (error: any) {
                await supabase
                    .from('offline_sync_queue')
                    .update({
                        sync_status: 'failed',
                        error_message: error.message,
                    })
                    .eq('id', item.id);
            }
        }

        return processedCount;
    }

    // Helper methods

    private static async reverseGeocode(lat: number, lng: number): Promise<string> {
        // Simplified - in production use Google Maps or similar API
        return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    }

    private static async getStockLevels(organizationId: string, params: any): Promise<any> {
        const supabase = await createClient();

        const { data: products } = await supabase
            .from('products')
            // stock_quantity is NULL in every row, so `.gt(..., 0)` below matched
            // nothing and field reps saw an empty catalogue. stock_available is the
            // rollup the inventory trigger maintains.
            .select('id, name, stock_available')
            .eq('organization_id', organizationId)
            .gt('stock_available', 0)
            .limit(10);

        return { products: products || [] };
    }

    private static async getPendingPayments(organizationId: string): Promise<any> {
        const supabase = await createClient();

        const { data: invoices } = await supabase
            .from('sales_invoices')
            .select('grand_total, due_amount')
            .eq('organization_id', organizationId)
            .gt('due_amount', 0);

        const total = invoices?.reduce((sum, inv) => sum + parseFloat(inv.due_amount), 0) || 0;

        return { count: invoices?.length || 0, total };
    }

    private static async findCustomer(organizationId: string, customerName: string): Promise<any> {
        if (!customerName) return null;

        const supabase = await createClient();

        const { data: customer } = await supabase
            .from('customers')
            .select('*')
            .eq('organization_id', organizationId)
            .ilike('name', `%${customerName}%`)
            .limit(1)
            .single();

        return customer;
    }

    /**
     * Get visit history for customer
     */
    static async getCustomerVisitHistory(params: {
        organizationId: string;
        customerId: string;
        limit?: number;
    }): Promise<any[]> {
        const supabase = await createClient();

        const { data } = await supabase
            .from('customer_checkins')
            .select('*, profiles(full_name)')
            .eq('organization_id', params.organizationId)
            .eq('customer_id', params.customerId)
            .order('checkin_time', { ascending: false })
            .limit(params.limit || 20);

        return data || [];
    }
}
