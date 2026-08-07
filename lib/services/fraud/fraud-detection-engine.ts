// @ts-nocheck
/**
 * Comprehensive Fraud Detection Engine
 * 
 * Aggregates all fraud detection modules and generates risk scores
 */

import { createClient } from '@/lib/supabase/server';

export interface FraudAlert {
    id: string;
    alertType: string;
    severity: string;
    riskScore: number;
    description: string;
    suggestedAction: string;
}

export class FraudDetectionEngine {
    /**
     * Run all fraud detection checks for organization
     */
    static async runComprehensiveCheck(organizationId: string): Promise<{
        alertsCreated: number;
        highRiskCount: number;
        criticalRiskCount: number;
    }> {
        const supabase = await createClient();

        let alertsCreated = 0;
        let highRiskCount = 0;
        let criticalRiskCount = 0;

        // 1. Detect duplicate invoices
        const duplicates = await this.detectDuplicateInvoices(organizationId);
        alertsCreated += duplicates;

        // 2. Validate GSTINs
        const gstinIssues = await this.validateGSTINs(organizationId);
        alertsCreated += gstinIssues;

        // 3. Detect round-number billing
        const roundNumberIssues = await this.detectRoundNumberBilling(organizationId);
        alertsCreated += roundNumberIssues;

        // 4. Monitor employee behavior
        const employeeIssues = await this.monitorEmployeeBehavior(organizationId);
        alertsCreated += employeeIssues;

        // 5. Detect pricing anomalies
        const pricingIssues = await this.detectPricingAnomalies(organizationId);
        alertsCreated += pricingIssues;

        // 6. Calculate vendor risk scores
        await this.calculateVendorRiskScores(organizationId);

        // Count severity
        const { data: alerts } = await supabase
            .from('fraud_detection_alerts')
            .select('severity')
            .eq('organization_id', organizationId)
            .eq('status', 'open');

        if (alerts) {
            highRiskCount = alerts.filter(a => a.severity === 'high').length;
            criticalRiskCount = alerts.filter(a => a.severity === 'critical').length;
        }

        return { alertsCreated, highRiskCount, criticalRiskCount };
    }

    /**
     * Detect duplicate invoices
     */
    private static async detectDuplicateInvoices(organizationId: string): Promise<number> {
        const supabase = await createClient();

        const { data: invoices } = await supabase
            .from('sales_invoices')
            .select('id, invoice_number, invoice_date, vendor_id, grand_total')
            .eq('organization_id', organizationId)
            .order('invoice_date', { ascending: false })
            .limit(500);

        if (!invoices || invoices.length < 2) return 0;

        let duplicatesFound = 0;

        // Group by invoice number
        const invoiceGroups = new Map<string, any[]>();
        invoices.forEach(inv => {
            const key = inv.invoice_number;
            if (!invoiceGroups.has(key)) {
                invoiceGroups.set(key, []);
            }
            invoiceGroups.get(key)!.push(inv);
        });

        // Find duplicates
        for (const [invoiceNumber, group] of invoiceGroups) {
            if (group.length > 1) {
                // Check if same vendor
                const sameVendor = group.every(inv => inv.vendor_id === group[0].vendor_id);

                if (sameVendor) {
                    await supabase.from('fraud_detection_alerts').insert({
                        organization_id: organizationId,
                        alert_type: 'duplicate_invoice',
                        severity: 'critical',
                        risk_score: 95,
                        affected_entity_type: 'invoice',
                        affected_entity_id: group[0].id,
                        description: `Duplicate invoice number detected: ${invoiceNumber} (${group.length} copies)`,
                        evidence: { invoice_ids: group.map(g => g.id) },
                        suggested_action: 'Review and cancel duplicate entries',
                    });
                    duplicatesFound++;
                }
            }
        }

        return duplicatesFound;
    }

    /**
     * Validate GSTINs
     */
    private static async validateGSTINs(organizationId: string): Promise<number> {
        const supabase = await createClient();

        const { data: vendors } = await supabase
            .from('vendors')
            .select('id, name, gstin')
            .eq('organization_id', organizationId)
            .not('gstin', 'is', null);

        if (!vendors) return 0;

        let issuesFound = 0;

        for (const vendor of vendors) {
            // Basic GSTIN format validation (15 characters)
            if (vendor.gstin.length !== 15) {
                await supabase.from('fraud_detection_alerts').insert({
                    organization_id: organizationId,
                    alert_type: 'invalid_gstin',
                    severity: 'high',
                    risk_score: 80,
                    affected_entity_type: 'vendor',
                    affected_entity_id: vendor.id,
                    affected_entity_name: vendor.name,
                    description: `Invalid GSTIN format: ${vendor.gstin}`,
                    suggested_action: 'Verify GSTIN with vendor and update',
                });
                issuesFound++;
            }

            // Check if GSTIN format matches pattern
            const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
            if (!gstinPattern.test(vendor.gstin)) {
                await supabase.from('fraud_detection_alerts').insert({
                    organization_id: organizationId,
                    alert_type: 'invalid_gstin',
                    severity: 'high',
                    risk_score: 85,
                    affected_entity_type: 'vendor',
                    affected_entity_id: vendor.id,
                    affected_entity_name: vendor.name,
                    description: `GSTIN checksum/format invalid: ${vendor.gstin}`,
                    suggested_action: 'Validate GSTIN on GST portal',
                });
                issuesFound++;
            }
        }

        return issuesFound;
    }

    /**
     * Detect round-number billing patterns
     */
    private static async detectRoundNumberBilling(organizationId: string): Promise<number> {
        const supabase = await createClient();

        const { data: vendors } = await supabase
            .from('vendors')
            .select('id, name')
            .eq('organization_id', organizationId);

        if (!vendors) return 0;

        let issuesFound = 0;

        for (const vendor of vendors) {
            const { data: invoices } = await supabase
                .from('sales_invoices')
                .select('id, grand_total')
                .eq('vendor_id', vendor.id)
                .gte('invoice_date', new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()); // Last 90 days

            if (!invoices || invoices.length < 5) continue;

            const roundNumbers = invoices.filter(inv => {
                const amount = parseFloat(inv.grand_total);
                return amount % 1000 === 0 || amount % 10000 === 0;
            });

            const roundPercentage = (roundNumbers.length / invoices.length) * 100;

            if (roundPercentage > 50) { // >50% round numbers
                await supabase.from('fraud_detection_alerts').insert({
                    organization_id: organizationId,
                    alert_type: 'round_number_billing',
                    severity: 'medium',
                    risk_score: 60 + roundPercentage / 2, // 60-110 score
                    affected_entity_type: 'vendor',
                    affected_entity_id: vendor.id,
                    affected_entity_name: vendor.name,
                    description: `${roundPercentage.toFixed(0)}% of invoices are round numbers - potential fake invoicing`,
                    evidence: {
                        total_invoices: invoices.length,
                        round_invoices: roundNumbers.length,
                        round_percentage: roundPercentage,
                    },
                    suggested_action: 'Review invoice details and verify with vendor',
                });
                issuesFound++;
            }
        }

        return issuesFound;
    }

    /**
     * Monitor employee behavior
     */
    private static async monitorEmployeeBehavior(organizationId: string): Promise<number> {
        const supabase = await createClient();

        const { data: employees } = await supabase
            .from('profiles')
            .select('id, full_name')
            .eq('organization_id', organizationId);

        if (!employees) return 0;

        let issuesFound = 0;
        const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // Last 30 days

        for (const employee of employees) {
            // Check for excessive discounts
            const { data: discountedInvoices } = await supabase
                .from('sales_invoices')
                .select('id, discount_amount, grand_total')
                .eq('created_by', employee.id)
                .gte('invoice_date', startDate.toISOString())
                .gt('discount_amount', 0);

            if (discountedInvoices && discountedInvoices.length > 0) {
                const avgDiscountPct = discountedInvoices.reduce((sum, inv) => {
                    return sum + (parseFloat(inv.discount_amount) / parseFloat(inv.grand_total)) * 100;
                }, 0) / discountedInvoices.length;

                if (avgDiscountPct > 20) { // Average discount > 20%
                    await supabase.from('fraud_detection_alerts').insert({
                        organization_id: organizationId,
                        alert_type: 'employee_behavior',
                        severity: 'medium',
                        risk_score: 50 + avgDiscountPct,
                        affected_entity_type: 'employee',
                        affected_entity_id: employee.id,
                        affected_entity_name: employee.full_name,
                        description: `Employee giving excessive discounts (avg ${avgDiscountPct.toFixed(1)}%)`,
                        evidence: {
                            discount_count: discountedInvoices.length,
                            avg_discount_pct: avgDiscountPct,
                        },
                        suggested_action: 'Review discount policy with employee',
                    });
                    issuesFound++;
                }
            }
        }

        return issuesFound;
    }

    /**
     * Detect pricing anomalies (selling below cost)
     */
    private static async detectPricingAnomalies(organizationId: string): Promise<number> {
        const supabase = await createClient();

        const { data: invoiceItems } = await supabase
            .from('sales_invoice_items')
            .select(`
        id,
        unit_price,
        products!inner(id, name, cost_price),
        sales_invoices!inner(organization_id)
      `)
            .eq('sales_invoices.organization_id', organizationId)
            .gte('sales_invoices.invoice_date', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());

        if (!invoiceItems) return 0;

        let issuesFound = 0;

        const belowCostItems = invoiceItems.filter((item: any) => {
            const sellingPrice = parseFloat(item.unit_price);
            const costPrice = parseFloat(item.products?.cost_price || 0);
            return sellingPrice < costPrice * 0.8; // Selling at <80% of cost
        });

        // Group by product
        const productGroups = new Map<string, any[]>();
        belowCostItems.forEach((item: any) => {
            const productId = item.products?.id;
            if (!productGroups.has(productId)) {
                productGroups.set(productId, []);
            }
            productGroups.get(productId)!.push(item);
        });

        for (const [productId, items] of productGroups) {
            if (items.length >= 3) { // At least 3 instances
                await supabase.from('fraud_detection_alerts').insert({
                    organization_id: organizationId,
                    alert_type: 'pricing_anomaly',
                    severity: 'high',
                    risk_score: 75,
                    affected_entity_type: 'product',
                    affected_entity_id: productId,
                    affected_entity_name: items[0].products?.name,
                    description: `Product consistently sold below cost (${items.length} times in last 30 days)`,
                    evidence: { below_cost_count: items.length },
                    suggested_action: 'Review pricing strategy for this product',
                });
                issuesFound++;
            }
        }

        return issuesFound;
    }

    /**
     * Calculate vendor risk scores
     */
    private static async calculateVendorRiskScores(organizationId: string): Promise<void> {
        const supabase = await createClient();

        const { data: vendors } = await supabase
            .from('vendors')
            .select('id')
            .eq('organization_id', organizationId);

        if (!vendors) return;

        for (const vendor of vendors) {
            // Get all alerts for this vendor
            const { data: alerts } = await supabase
                .from('fraud_detection_alerts')
                .select('alert_type, risk_score, severity')
                .eq('organization_id', organizationId)
                .eq('affected_entity_id', vendor.id)
                .eq('status', 'open');

            if (!alerts || alerts.length === 0) continue;

            // Calculate risk score (weighted average)
            const totalRisk = alerts.reduce((sum, alert) => sum + parseFloat(alert.risk_score || 0), 0);
            const avgRisk = totalRisk / alerts.length;

            // Determine risk level
            let riskLevel: 'low' | 'medium' | 'high' | 'critical';
            if (avgRisk >= 80) riskLevel = 'critical';
            else if (avgRisk >= 60) riskLevel = 'high';
            else if (avgRisk >= 40) riskLevel = 'medium';
            else riskLevel = 'low';

            // Upsert vendor risk score
            await supabase.from('vendor_risk_scores').upsert({
                organization_id: organizationId,
                vendor_id: vendor.id,
                overall_risk_score: avgRisk,
                risk_level: riskLevel,
                last_calculated_at: new Date().toISOString(),
            });
        }
    }

    /**
     * Get active fraud alerts
     */
    static async getActiveAlerts(params: {
        organizationId: string;
        severity?: string;
        alertType?: string;
        limit?: number;
    }): Promise<FraudAlert[]> {
        const supabase = await createClient();

        let query = supabase
            .from('fraud_detection_alerts')
            .select('*')
            .eq('organization_id', params.organizationId)
            .eq('status', 'open');

        if (params.severity) {
            query = query.eq('severity', params.severity);
        }

        if (params.alertType) {
            query = query.eq('alert_type', params.alertType);
        }

        const { data, error } = await query
            .order('risk_score', { ascending: false })
            .limit(params.limit || 50);

        if (error || !data) return [];

        return data.map(alert => ({
            id: alert.id,
            alertType: alert.alert_type,
            severity: alert.severity,
            riskScore: parseFloat(alert.risk_score),
            description: alert.description,
            suggestedAction: alert.suggested_action,
        }));
    }

    /**
     * Get fraud detection dashboard summary
     */
    static async getDashboardSummary(organizationId: string): Promise<{
        totalAlerts: number;
        criticalAlerts: number;
        highRiskVendors: number;
        recentAnomalies: number;
    }> {
        const supabase = await createClient();

        const { data: alerts } = await supabase
            .from('fraud_detection_alerts')
            .select('severity')
            .eq('organization_id', organizationId)
            .eq('status', 'open');

        const { data: vendors } = await supabase
            .from('vendor_risk_scores')
            .select('risk_level')
            .eq('organization_id', organizationId)
            .in('risk_level', ['high', 'critical']);

        const { data: recentAlerts } = await supabase
            .from('fraud_detection_alerts')
            .select('id')
            .eq('organization_id', organizationId)
            .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString());

        return {
            totalAlerts: alerts?.length || 0,
            criticalAlerts: alerts?.filter(a => a.severity === 'critical').length || 0,
            highRiskVendors: vendors?.length || 0,
            recentAnomalies: recentAlerts?.length || 0,
        };
    }
}
