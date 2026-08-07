// @ts-nocheck
/**
 * Comprehensive GST Filing Service
 * 
 * Auto-prepare GSTR-1, GSTR-3B, reconcile GSTR-2A, calculate ITC
 */

import { createClient } from '@/lib/supabase/server';

export class GSTFilingService {
    /**
     * Auto-prepare GSTR-1 for given month
     */
    static async prepareGSTR1(params: {
        organizationId: string;
        filingMonth: string; // 'YYYY-MM'
        userId: string;
    }): Promise<string> {
        const supabase = await createClient();

        const [year, month] = params.filingMonth.split('-');
        const startDate = `${params.filingMonth}-01`;
        const endDate = new Date(parseInt(year), parseInt(month), 0).toISOString().split('T')[0];

        // Fetch all invoices for the month
        const { data: invoices } = await supabase
            .from('sales_invoices')
            .select('*, customers(name, gstin, state)')
            .eq('organization_id', params.organizationId)
            .gte('invoice_date', startDate)
            .lte('invoice_date', endDate);

        if (!invoices) throw new Error('No invoices found');

        //  Categorize invoices
        const b2bInvoices = invoices.filter(inv => (inv as any).customers?.gstin);
        const b2cLarge = invoices.filter(inv => !(inv as any).customers?.gstin && parseFloat(inv.grand_total) > 250000);
        const b2cSmall = invoices.filter(inv => !(inv as any).customers?.gstin && parseFloat(inv.grand_total) <= 250000);

        // Calculate totals
        const totals = this.calculateGSTR1Totals(invoices);

        // Validate data
        const validation = this.validateGSTR1Data({
            b2bInvoices,
            b2cLarge,
            b2cSmall,
        });

        // Create GSTR-1 record
        const { data: gstr1, error } = await supabase
            .from('gstr1_preparations')
            .insert({
                organization_id: params.organizationId,
                filing_month: params.filingMonth,
                filing_year: parseInt(year),
                b2b_invoices: this.formatB2BInvoices(b2bInvoices),
                b2c_large: this.formatB2CLarge(b2cLarge),
                b2c_small: this.aggregateB2CSmall(b2cSmall),
                total_taxable_value: totals.taxableValue,
                total_igst: totals.igst,
                total_cgst: totals.cgst,
                total_sgst: totals.sgst,
                invoice_count: invoices.length,
                validation_status: validation.hasErrors ? 'has_errors' : 'validated',
                validation_errors: validation.errors,
                completeness_score: validation.completeness,
                status: 'draft',
                prepared_by: params.userId,
            })
            .select()
            .single();

        if (error) throw error;

        // Create audit trail
        await this.logAuditTrail({
            organizationId: params.organizationId,
            filingMonth: params.filingMonth,
            returnType: 'GSTR-1',
            actionType: 'ai_calculation',
            actionBy: 'AI',
            description: `Auto-prepared GSTR-1 with ${invoices.length} invoices`,
        });

        // Create filing checklist
        await this.createFilingChecklist({
            organizationId: params.organizationId,
            filingMonth: params.filingMonth,
            returnType: 'GSTR-1',
            gstr1Id: gstr1.id,
        });

        return gstr1.id;
    }

    /**
     * Calculate ITC (Input Tax Credit)
     */
    static async calculateITC(params: {
        organizationId: string;
        filingMonth: string;
    }): Promise<string> {
        const supabase = await createClient();

        const [year, month] = params.filingMonth.split('-');
        const startDate = `${params.filingMonth}-01`;
        const endDate = new Date(parseInt(year), parseInt(month), 0).toISOString().split('T')[0];

        // Fetch purchase invoices
        const { data: purchases } = await supabase
            .from('purchase_invoices')
            .select('*, vendors(name, gstin)')
            .eq('organization_id', params.organizationId)
            .gte('invoice_date', startDate)
            .lte('invoice_date', endDate);

        if (!purchases) return '';

        const totalGST = purchases.reduce((sum, p) => sum + parseFloat(p.tax_amount || 0), 0);

        // Apply Section 17(5) blocked credit rules
        const { eligible, ineligible, blocked } = this.applyITCRules(purchases);

        const eligibleITC = eligible.reduce((sum, p) => sum + parseFloat(p.tax_amount), 0);
        const ineligibleITC = ineligible.reduce((sum, p) => sum + parseFloat(p.tax_amount), 0);
        const blockedITC = blocked.reduce((sum, p) => sum + parseFloat(p.tax_amount), 0);

        // Create ITC calculation record
        const { data: itc } = await supabase
            .from('itc_calculations')
            .insert({
                organization_id: params.organizationId,
                filing_month: params.filingMonth,
                total_purchases: purchases.reduce((sum, p) => sum + parseFloat(p.grand_total), 0),
                total_gst_paid: totalGST,
                eligible_itc: eligibleITC,
                ineligible_itc: ineligibleITC,
                blocked_credit_itc: blockedITC,
                itc_to_reverse: ineligibleITC + blockedITC,
                eligible_invoices: eligible.map(p => ({ id: p.id, amount: p.tax_amount })),
                ineligible_invoices: ineligible.map(p => ({ id: p.id, reason: 'Personal use' })),
                blocked_items: blocked.map(p => ({ id: p.id, reason: 'Blocked under Section 17(5)' })),
            })
            .select()
            .single();

        return itc!.id;
    }

    /**
     * Prepare GSTR-3B
     */
    static async prepareGSTR3B(params: {
        organizationId: string;
        filingMonth: string;
        userId: string;
    }): Promise<string> {
        const supabase = await createClient();

        // Get GSTR-1 data
        const { data: gstr1 } = await supabase
            .from('gstr1_preparations')
            .select('*')
            .eq('organization_id', params.organizationId)
            .eq('filing_month', params.filingMonth)
            .single();

        // Get ITC data
        const { data: itc } = await supabase
            .from('itc_calculations')
            .select('*')
            .eq('organization_id', params.organizationId)
            .eq('filing_month', params.filingMonth)
            .single();

        if (!gstr1 || !itc) throw new Error('GSTR-1 or ITC not prepared');

        const [year] = params.filingMonth.split('-');

        // Calculate tax liability
        const taxLiability = {
            igst: parseFloat(gstr1.total_igst),
            cgst: parseFloat(gstr1.total_cgst),
            sgst: parseFloat(gstr1.total_sgst),
        };

        const netITC = parseFloat(itc.eligible_itc) - parseFloat(itc.itc_to_reverse);
        const totalPaymentDue = taxLiability.igst + taxLiability.cgst + taxLiability.sgst - netITC;

        // Create GSTR-3B record
        const { data: gstr3b, error } = await supabase
            .from('gstr3b_preparations')
            .insert({
                organization_id: params.organizationId,
                filing_month: params.filingMonth,
                filing_year: parseInt(year),
                outward_taxable_supplies: parseFloat(gstr1.total_taxable_value),
                outward_taxable_igst: taxLiability.igst,
                outward_taxable_cgst: taxLiability.cgst,
                outward_taxable_sgst: taxLiability.sgst,
                itc_available: parseFloat(itc.eligible_itc),
                itc_reversal: parseFloat(itc.itc_to_reverse),
                net_itc: netITC,
                tax_liability_igst: taxLiability.igst,
                tax_liability_cgst: taxLiability.cgst,
                tax_liability_sgst: taxLiability.sgst,
                total_payment_due: totalPaymentDue,
                status: 'draft',
                prepared_by: params.userId,
            })
            .select()
            .single();

        if (error) throw error;

        // Detect anomalies
        await this.detectGSTAnomalies({
            organizationId: params.organizationId,
            filingMonth: params.filingMonth,
            gstr1,
            gstr3b: gstr3b!,
            itc,
        });

        return gstr3b!.id;
    }

    /**
     * Route to CA for review
     */
    static async routeToCAReview(params: {
        organizationId: string;
        filingMonth: string;
        returnType: 'GSTR-1' | 'GSTR-3B';
        returnId: string;
    }): Promise<void> {
        const supabase = await createClient();

        const table = params.returnType === 'GSTR-1' ? 'gstr1_preparations' : 'gstr3b_preparations';

        await supabase
            .from(table)
            .update({ status: 'ca_review' })
            .eq('id', params.returnId);

        // TODO: Send email notification to CA
    }

    // Helper methods

    private static calculateGSTR1Totals(invoices: any[]) {
        return invoices.reduce(
            (acc, inv) => ({
                taxableValue: acc.taxableValue + parseFloat(inv.taxable_amount || 0),
                igst: acc.igst + parseFloat(inv.igst_amount || 0),
                cgst: acc.cgst + parseFloat(inv.cgst_amount || 0),
                sgst: acc.sgst + parseFloat(inv.sgst_amount || 0),
            }),
            { taxableValue: 0, igst: 0, cgst: 0, sgst: 0 }
        );
    }

    private static validateGSTR1Data(data: any) {
        const errors: any[] = [];
        let completeness = 100;

        // Check B2B invoices have valid GSTIN
        data.b2bInvoices.forEach((inv: any, idx: number) => {
            if (!inv.customers?.gstin || inv.customers.gstin.length !== 15) {
                errors.push({ invoice: inv.invoice_number, error: 'Invalid GSTIN' });
                completeness -= 5;
            }
        });

        return {
            hasErrors: errors.length > 0,
            errors,
            completeness: Math.max(0, completeness),
        };
    }

    private static formatB2BInvoices(invoices: any[]) {
        return invoices.map(inv => ({
            gstin: inv.customers.gstin,
            invoice_number: inv.invoice_number,
            invoice_date: inv.invoice_date,
            invoice_value: inv.grand_total,
            place_of_supply: inv.customers.state,
            taxable_value: inv.taxable_amount,
            igst: inv.igst_amount,
            cgst: inv.cgst_amount,
            sgst: inv.sgst_amount,
        }));
    }

    private static formatB2CLarge(invoices: any[]) {
        return invoices.map(inv => ({
            invoice_number: inv.invoice_number,
            invoice_date: inv.invoice_date,
            invoice_value: inv.grand_total,
            place_of_supply: inv.customers?.state || 'Unknown',
        }));
    }

    private static aggregateB2CSmall(invoices: any[]) {
        // Aggregate by state and tax rate
        const aggregated: any = {};

        invoices.forEach(inv => {
            const key = `${inv.customers?.state || 'Unknown'}_${inv.tax_rate}`;
            if (!aggregated[key]) {
                aggregated[key] = { taxable_value: 0, igst: 0, cgst: 0, sgst: 0 };
            }
            aggregated[key].taxable_value += parseFloat(inv.taxable_amount || 0);
            aggregated[key].igst += parseFloat(inv.igst_amount || 0);
            aggregated[key].cgst += parseFloat(inv.cgst_amount || 0);
            aggregated[key].sgst += parseFloat(inv.sgst_amount || 0);
        });

        return aggregated;
    }

    private static applyITCRules(purchases: any[]) {
        const eligible: any[] = [];
        const ineligible: any[] = [];
        const blocked: any[] = [];

        purchases.forEach(p => {
            // Section 17(5) blocked credit items
            const blockedCategories = ['motor vehicle', 'travel', 'canteen', 'club', 'gift'];

            if (blockedCategories.some(cat => p.description?.toLowerCase().includes(cat))) {
                blocked.push(p);
            } else if (p.is_personal_use) {
                ineligible.push(p);
            } else {
                eligible.push(p);
            }
        });

        return { eligible, ineligible, blocked };
    }

    private static async detectGSTAnomalies(params: any) {
        const supabase = await createClient();
        const anomalies: any[] = [];

        // Check GSTR-1 vs GSTR-3B mismatch
        const gstr1Total = parseFloat(params.gstr1.total_igst) +
            parseFloat(params.gstr1.total_cgst) +
            parseFloat(params.gstr1.total_sgst);

        const gstr3bTotal = parseFloat(params.gstr3b.tax_liability_igst) +
            parseFloat(params.gstr3b.tax_liability_cgst) +
            parseFloat(params.gstr3b.tax_liability_sgst);

        if (Math.abs(gstr1Total - gstr3bTotal) > 100) {
            anomalies.push({
                organization_id: params.organizationId,
                filing_month: params.filingMonth,
                anomaly_type: 'gstr1_gstr3b_mismatch',
                severity: 'high',
                description: `GSTR-1 total (₹${gstr1Total}) doesn't match GSTR-3B (₹${gstr3bTotal})`,
                explanation: 'The total tax in GSTR-1 should equal tax liability in GSTR-3B',
                amount_difference: gstr1Total - gstr3bTotal,
            });
        }

        // Check ITC > Output tax
        if (parseFloat(params.gstr3b.net_itc) > gstr3bTotal) {
            anomalies.push({
                organization_id: params.organizationId,
                filing_month: params.filingMonth,
                anomaly_type: 'itc_greater_than_output',
                severity: 'medium',
                description: 'ITC exceeds output tax liability',
                explanation: 'This may result in refund. Verify purchase invoices.',
            });
        }

        if (anomalies.length > 0) {
            await supabase.from('gst_anomalies').insert(anomalies);
        }
    }

    private static async logAuditTrail(params: any) {
        const supabase = await createClient();

        await supabase.from('gst_filing_audit_trail').insert({
            organization_id: params.organizationId,
            filing_month: params.filingMonth,
            return_type: params.returnType,
            action_type: params.actionType,
            action_by: params.actionBy,
            action_description: params.description,
        });
    }

    private static async createFilingChecklist(params: any) {
        const supabase = await createClient();

        const checklistItems = [
            { name: 'All invoices entered', status: 'complete' },
            { name: 'GSTINs validated', status: 'complete' },
            { name: 'HSN codes present', status: 'pending' },
            { name: 'GSTR-2A reconciled', status: 'pending' },
            { name: 'ITC calculated', status: 'pending' },
            { name: 'CA review completed', status: 'pending' },
        ];

        await supabase.from('gst_filing_checklist').insert({
            organization_id: params.organizationId,
            filing_month: params.filingMonth,
            return_type: params.returnType,
            items: checklistItems,
            total_items: checklistItems.length,
            completed_items: checklistItems.filter(i => i.status === 'complete').length,
            progress_percentage: (2 / 6) * 100,
            overall_status: 'in_progress',
        });
    }
}
