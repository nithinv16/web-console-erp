/**
 * Duplicate Invoice Detector
 * 
 * Detects duplicate invoices based on multiple criteria
 */

import { createClient } from '@/lib/supabase/server';

export interface DuplicateMatch {
    invoice1Id: string;
    invoice2Id: string;
    matchScore: number;
    matchReasons: string[];
}

export class DuplicateInvoiceDetector {
    /**
     * Detect duplicate invoices for organization
     */
    static async detectDuplicates(organizationId: string): Promise<number> {
        const supabase = await createClient();

        // Get all invoices for comparison
        const { data: invoices } = await supabase
            .from('sales_invoices')
            .select('id, invoice_number, invoice_date, vendor_id, grand_total, vendors(name)')
            .eq('organization_id', organizationId)
            .order('invoice_date', { ascending: false })
            .limit(1000); // Last 1000 invoices

        if (!invoices || invoices.length < 2) return 0;

        const duplicates: DuplicateMatch[] = [];

        // Compare each invoice with others
        for (let i = 0; i < invoices.length - 1; i++) {
            for (let j = i + 1; j < invoices.length; j++) {
                const match = this.compareInvoices(invoices[i], invoices[j]);

                if (match.matchScore >= 70) { // 70% threshold
                    duplicates.push(match);
                }
            }
        }

        // Create fraud alerts for duplicates
        let alertsCreated = 0;

        for (const dup of duplicates) {
            await this.createDuplicateAlert({
                organizationId,
                invoice1Id: dup.invoice1Id,
                invoice2Id: dup.invoice2Id,
                matchScore: dup.matchScore,
                matchReasons: dup.matchReasons,
            });
            alertsCreated++;
        }

        return alertsCreated;
    }

    /**
     * Compare two invoices for similarity
     */
    private static compareInvoices(inv1: any, inv2: any): DuplicateMatch {
        let score = 0;
        const reasons: string[] = [];

        // 1. Exact invoice number match (40 points)
        if (inv1.invoice_number === inv2.invoice_number) {
            score += 40;
            reasons.push('Exact invoice number match');
        }

        // 2. Same vendor (20 points)
        if (inv1.vendor_id === inv2.vendor_id) {
            score += 20;
            reasons.push('Same vendor');
        }

        // 3. Amount similarity (30 points)
        const amount1 = parseFloat(inv1.grand_total);
        const amount2 = parseFloat(inv2.grand_total);
        const amountDiff = Math.abs(amount1 - amount2);
        const amountAvg = (amount1 + amount2) / 2;
        const amountDiffPct = (amountDiff / amountAvg) * 100;

        if (amountDiffPct < 1) { // Within 1%
            score += 30;
            reasons.push(`Almost identical amounts (${amountDiffPct.toFixed(2)}% difference)`);
        } else if (amountDiffPct < 10) { // Within 10%
            score += 15;
            reasons.push(`Similar amounts (${amountDiffPct.toFixed(2)}% difference)`);
        }

        // 4. Date proximity (10 points)
        const date1 = new Date(inv1.invoice_date);
        const date2 = new Date(inv2.invoice_date);
        const daysDiff = Math.abs((date1.getTime() - date2.getTime()) / (1000 * 60 * 60 * 24));

        if (daysDiff === 0) {
            score += 10;
            reasons.push('Same date');
        } else if (daysDiff <= 7) {
            score += 5;
            reasons.push(`Within ${Math.round(daysDiff)} days`);
        }

        return {
            invoice1Id: inv1.id,
            invoice2Id: inv2.id,
            matchScore: score,
            matchReasons: reasons,
        };
    }

    /**
     * Create fraud alert for duplicate
     */
    private static async createDuplicateAlert(params: {
        organizationId: string;
        invoice1Id: string;
        invoice2Id: string;
        matchScore: number;
        matchReasons: string[];
    }): Promise<void> {
        const supabase = await createClient();

        const severity = params.matchScore >= 90 ? 'critical' :
            params.matchScore >= 80 ? 'high' : 'medium';

        await supabase.from('fraud_detection_alerts').insert({
            organization_id: params.organizationId,
            alert_type: 'duplicate_invoice',
            severity,
            risk_score: params.matchScore,
            affected_entity_type: 'invoice',
            affected_entity_id: params.invoice1Id,
            description: `Potential duplicate invoice detected (${params.matchScore}% match)`,
            evidence: {
                invoice1_id: params.invoice1Id,
                invoice2_id: params.invoice2Id,
                match_score: params.matchScore,
                match_reasons: params.matchReasons,
            },
            suggested_action: 'Review both invoices and cancel duplicate if confirmed',
            status: 'open',
        });
    }
}
