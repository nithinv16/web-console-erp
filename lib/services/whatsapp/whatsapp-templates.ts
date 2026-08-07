// @ts-nocheck
/**
 * WhatsApp Templates Service
 * 
 * Fetches and manages WhatsApp template configurations from the database.
 * Integrates with authkey.io for sending template messages.
 */

import { createClient } from '@/lib/supabase';

// Template configuration from database
export interface TemplateConfig {
    id: string;
    templateKey: string;
    templateName: string;
    authkeyTemplateId: string;
    category: 'order' | 'payment' | 'delivery' | 'marketing' | 'support' | 'ai';
    description: string;
    variableCount: number;
    variableMapping: Record<string, string>;
    isAutomatic: boolean;
    isEnabled: boolean;
    triggerEvent: string | null;
    triggerConditions: Record<string, any>;
    sendTimePreference: 'immediate' | 'morning' | 'evening' | 'scheduled';
    cooldownMinutes: number;
    maxSendsPerDay: number;
    priority: number;
}

// Rate limit check result
export interface RateLimitResult {
    allowed: boolean;
    reason?: string;
    sendsToday?: number;
    maxPerDay?: number;
    cooldownRemainingMinutes?: number;
}

// Template send record
export interface TemplateSendRecord {
    templateKey: string;
    phoneNumber: string;
    userId?: string;
    companyId?: string;
    relatedOrderId?: string;
    variablesUsed: Record<string, string>;
    languageUsed: string;
    status: 'sent' | 'delivered' | 'read' | 'failed';
    authkeyResponse?: any;
    errorMessage?: string;
}

/**
 * WhatsApp Templates Service
 */
class WhatsAppTemplatesService {
    private templateCache: Map<string, TemplateConfig> = new Map();
    private cacheExpiry: number = 0;
    private cacheDuration: number = 5 * 60 * 1000; // 5 minutes

    /**
     * Get all templates from database
     */
    async getAllTemplates(): Promise<TemplateConfig[]> {
        const supabase = createClient();

        const { data, error } = await supabase
            .from('whatsapp_template_config')
            .select('*')
            .order('category', { ascending: true });

        if (error) {
            console.error('[WhatsAppTemplates] Error fetching templates:', error);
            throw error;
        }

        return (data || []).map(this.mapDbToConfig);
    }

    /**
     * Get template by key
     */
    async getTemplate(templateKey: string): Promise<TemplateConfig | null> {
        // Check cache first
        if (this.templateCache.has(templateKey) && Date.now() < this.cacheExpiry) {
            return this.templateCache.get(templateKey) || null;
        }

        const supabase = createClient();

        const { data, error } = await supabase
            .from('whatsapp_template_config')
            .select('*')
            .eq('template_key', templateKey)
            .single();

        if (error || !data) {
            console.warn(`[WhatsAppTemplates] Template not found: ${templateKey}`);
            return null;
        }

        const config = this.mapDbToConfig(data);
        this.templateCache.set(templateKey, config);
        this.cacheExpiry = Date.now() + this.cacheDuration;

        return config;
    }

    /**
     * Get templates by category
     */
    async getTemplatesByCategory(category: string): Promise<TemplateConfig[]> {
        const supabase = createClient();

        const { data, error } = await supabase
            .from('whatsapp_template_config')
            .select('*')
            .eq('category', category)
            .eq('is_enabled', true)
            .order('priority', { ascending: false });

        if (error) {
            console.error('[WhatsAppTemplates] Error fetching templates:', error);
            return [];
        }

        return (data || []).map(this.mapDbToConfig);
    }

    /**
     * Get templates by trigger event
     */
    async getTemplatesByTrigger(triggerEvent: string): Promise<TemplateConfig[]> {
        const supabase = createClient();

        const { data, error } = await supabase
            .from('whatsapp_template_config')
            .select('*')
            .eq('trigger_event', triggerEvent)
            .eq('is_enabled', true)
            .eq('is_automatic', true);

        if (error) {
            console.error('[WhatsAppTemplates] Error fetching templates:', error);
            return [];
        }

        return (data || []).map(this.mapDbToConfig);
    }

    /**
     * Check rate limit for sending template
     */
    async checkRateLimit(phoneNumber: string, templateKey: string): Promise<RateLimitResult> {
        const supabase = createClient();

        const { data, error } = await supabase.rpc('check_whatsapp_rate_limit', {
            p_phone_number: phoneNumber,
            p_template_key: templateKey
        });

        if (error) {
            console.error('[WhatsAppTemplates] Rate limit check error:', error);
            // Allow by default if function not available
            return { allowed: true };
        }

        return {
            allowed: data?.allowed ?? true,
            reason: data?.reason,
            sendsToday: data?.sends_today,
            maxPerDay: data?.max_per_day,
            cooldownRemainingMinutes: data?.cooldown_remaining_minutes
        };
    }

    /**
     * Log template send
     */
    async logTemplateSend(record: TemplateSendRecord): Promise<void> {
        const supabase = createClient();

        await supabase.from('whatsapp_template_sends').insert({
            template_key: record.templateKey,
            phone_number: record.phoneNumber,
            user_id: record.userId,
            company_id: record.companyId,
            related_order_id: record.relatedOrderId,
            variables_used: record.variablesUsed,
            language_used: record.languageUsed,
            status: record.status,
            authkey_response: record.authkeyResponse,
            error_message: record.errorMessage,
            created_at: new Date().toISOString()
        } as any);
    }

    /**
     * Update template configuration
     */
    async updateTemplate(templateKey: string, updates: Partial<TemplateConfig>): Promise<boolean> {
        const supabase = createClient();

        const dbUpdates: Record<string, any> = {
            updated_at: new Date().toISOString()
        };

        if (updates.authkeyTemplateId !== undefined) {
            dbUpdates.authkey_template_id = updates.authkeyTemplateId;
        }
        if (updates.isEnabled !== undefined) {
            dbUpdates.is_enabled = updates.isEnabled;
        }
        if (updates.cooldownMinutes !== undefined) {
            dbUpdates.cooldown_minutes = updates.cooldownMinutes;
        }
        if (updates.maxSendsPerDay !== undefined) {
            dbUpdates.max_sends_per_day = updates.maxSendsPerDay;
        }
        if (updates.isAutomatic !== undefined) {
            dbUpdates.is_automatic = updates.isAutomatic;
        }
        if (updates.triggerEvent !== undefined) {
            dbUpdates.trigger_event = updates.triggerEvent;
        }

        const { error } = await supabase
            .from('whatsapp_template_config')
            .update(dbUpdates)
            .eq('template_key', templateKey);

        if (error) {
            console.error('[WhatsAppTemplates] Error updating template:', error);
            return false;
        }

        // Clear cache
        this.templateCache.delete(templateKey);

        return true;
    }

    /**
     * Get template analytics
     */
    async getTemplateAnalytics(days: number = 7): Promise<any[]> {
        const supabase = createClient();

        const { data, error } = await supabase
            .from('whatsapp_template_sends')
            .select('template_key, status, created_at')
            .gte('created_at', new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString());

        if (error) {
            console.error('[WhatsAppTemplates] Error fetching analytics:', error);
            return [];
        }

        // Aggregate by template
        const analytics: Record<string, any> = {};

        for (const record of data || []) {
            const key = record.template_key;
            if (!analytics[key]) {
                analytics[key] = {
                    templateKey: key,
                    total: 0,
                    sent: 0,
                    delivered: 0,
                    read: 0,
                    failed: 0
                };
            }
            analytics[key].total++;
            analytics[key][record.status]++;
        }

        return Object.values(analytics).map(a => ({
            ...a,
            deliveryRate: a.total > 0 ? ((a.delivered / a.total) * 100).toFixed(2) : 0,
            readRate: a.total > 0 ? ((a.read / a.total) * 100).toFixed(2) : 0
        }));
    }

    /**
     * Map database record to TemplateConfig
     */
    private mapDbToConfig(row: any): TemplateConfig {
        return {
            id: row.id,
            templateKey: row.template_key,
            templateName: row.template_name,
            authkeyTemplateId: row.authkey_template_id,
            category: row.category,
            description: row.description,
            variableCount: row.variable_count,
            variableMapping: row.variable_mapping || {},
            isAutomatic: row.is_automatic,
            isEnabled: row.is_enabled,
            triggerEvent: row.trigger_event,
            triggerConditions: row.trigger_conditions || {},
            sendTimePreference: row.send_time_preference,
            cooldownMinutes: row.cooldown_minutes,
            maxSendsPerDay: row.max_sends_per_day,
            priority: row.priority
        };
    }
}

// Export singleton instance
export const whatsappTemplates = new WhatsAppTemplatesService();

export default whatsappTemplates;
