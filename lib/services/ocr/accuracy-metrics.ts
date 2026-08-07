// @ts-nocheck
/**
 * OCR Accuracy Metrics Service
 * 
 * Tracks OCR accuracy per vendor and identifies vendors needing manual review.
 * Provides detailed accuracy reports and analytics.
 * 
 * Task: 21.11 - Add accuracy metrics
 * Requirements: 22.10
 */

import { createClient } from '@/lib/supabase';

export interface VendorAccuracyMetrics {
  vendorId: string;
  vendorName: string;
  vendorGSTIN?: string;
  totalDocuments: number;
  documentsWithCorrections: number;
  accuracyRate: number;
  averageConfidence: number;
  fieldAccuracy: Record<string, FieldAccuracyMetric>;
  needsManualReview: boolean;
  lastProcessedAt: Date;
  trend: 'improving' | 'stable' | 'declining';
}

export interface FieldAccuracyMetric {
  fieldName: string;
  totalExtractions: number;
  correctExtractions: number;
  accuracyRate: number;
  averageConfidence: number;
}

export interface AccuracyReport {
  generatedAt: Date;
  period: {
    startDate: Date;
    endDate: Date;
  };
  overallMetrics: {
    totalDocuments: number;
    averageAccuracy: number;
    averageConfidence: number;
    documentsNeedingReview: number;
  };
  vendorMetrics: VendorAccuracyMetrics[];
  fieldMetrics: FieldAccuracyMetric[];
  lowPerformingVendors: VendorAccuracyMetrics[];
  recommendations: string[];
}

export interface AccuracyTrend {
  date: Date;
  accuracy: number;
  confidence: number;
  documentsProcessed: number;
}

export class AccuracyMetricsService {
  private supabase = createClient();
  private readonly MANUAL_REVIEW_THRESHOLD = 0.85; // 85% accuracy threshold
  private readonly LOW_CONFIDENCE_THRESHOLD = 0.80; // 80% confidence threshold
  private readonly MIN_DOCUMENTS_FOR_TREND = 10; // Minimum documents to calculate trend

  /**
   * Calculate accuracy metrics for a specific vendor
   */
  async calculateVendorAccuracy(
    vendorId: string,
    startDate: Date,
    endDate: Date
  ): Promise<VendorAccuracyMetrics | null> {
    try {
      // Get vendor details
      const { data: vendor } = await this.supabase
        .from('vendors')
        .select('id, name, gstin')
        .eq('id', vendorId)
        .single();

      if (!vendor) return null;

      // Get all documents from this vendor in the period
      const { data: documents } = await this.supabase
        .from('ocr_documents')
        .select('id, extracted_data, confidence_scores, created_at')
        .eq('vendor_id', vendorId)
        .gte('created_at', startDate.toISOString())
        .lte('created_at', endDate.toISOString());

      if (!documents || documents.length === 0) {
        return {
          vendorId,
          vendorName: vendor.name,
          vendorGSTIN: vendor.gstin,
          totalDocuments: 0,
          documentsWithCorrections: 0,
          accuracyRate: 0,
          averageConfidence: 0,
          fieldAccuracy: {},
          needsManualReview: false,
          lastProcessedAt: new Date(),
          trend: 'stable',
        };
      }

      // Get corrections for these documents
      const documentIds = documents.map(d => d.id);
      const { data: corrections } = await this.supabase
        .from('ocr_corrections')
        .select('document_id, field_name, confidence')
        .in('document_id', documentIds);

      // Calculate metrics
      const documentsWithCorrections = new Set(
        corrections?.map(c => c.document_id) || []
      ).size;

      const accuracyRate = documents.length > 0
        ? (documents.length - documentsWithCorrections) / documents.length
        : 0;

      const averageConfidence = documents.reduce(
        (sum, doc) => sum + (doc.confidence_scores?.overall || 0),
        0
      ) / documents.length;

      // Calculate field-level accuracy
      const fieldAccuracy = await this.calculateFieldAccuracy(
        documentIds,
        corrections || []
      );

      // Determine trend
      const trend = await this.calculateVendorTrend(vendorId, documents.length);

      return {
        vendorId,
        vendorName: vendor.name,
        vendorGSTIN: vendor.gstin,
        totalDocuments: documents.length,
        documentsWithCorrections,
        accuracyRate,
        averageConfidence,
        fieldAccuracy,
        needsManualReview: accuracyRate < this.MANUAL_REVIEW_THRESHOLD ||
                          averageConfidence < this.LOW_CONFIDENCE_THRESHOLD,
        lastProcessedAt: new Date(documents[documents.length - 1].created_at),
        trend,
      };
    } catch (error) {
      console.error('Error calculating vendor accuracy:', error);
      throw error;
    }
  }

  /**
   * Calculate field-level accuracy
   */
  private async calculateFieldAccuracy(
    documentIds: string[],
    corrections: any[]
  ): Promise<Record<string, FieldAccuracyMetric>> {
    const fieldMetrics: Record<string, FieldAccuracyMetric> = {};

    // Get all extracted fields from documents
    const { data: documents } = await this.supabase
      .from('ocr_documents')
      .select('id, extracted_data, confidence_scores')
      .in('id', documentIds);

    if (!documents) return fieldMetrics;

    // Count total extractions per field
    const fieldCounts: Record<string, number> = {};
    const fieldConfidences: Record<string, number[]> = {};

    for (const doc of documents) {
      const data = doc.extracted_data || {};
      const confidences = doc.confidence_scores || {};

      for (const field of Object.keys(data)) {
        fieldCounts[field] = (fieldCounts[field] || 0) + 1;
        if (!fieldConfidences[field]) fieldConfidences[field] = [];
        fieldConfidences[field].push(confidences[field] || 0);
      }
    }

    // Count corrections per field
    const fieldCorrections: Record<string, number> = {};
    for (const correction of corrections) {
      fieldCorrections[correction.field_name] = 
        (fieldCorrections[correction.field_name] || 0) + 1;
    }

    // Calculate accuracy for each field
    for (const field of Object.keys(fieldCounts)) {
      const total = fieldCounts[field];
      const corrected = fieldCorrections[field] || 0;
      const correct = total - corrected;
      const avgConfidence = fieldConfidences[field].reduce((a, b) => a + b, 0) / 
                           fieldConfidences[field].length;

      fieldMetrics[field] = {
        fieldName: field,
        totalExtractions: total,
        correctExtractions: correct,
        accuracyRate: total > 0 ? correct / total : 0,
        averageConfidence: avgConfidence,
      };
    }

    return fieldMetrics;
  }

  /**
   * Calculate vendor accuracy trend
   */
  private async calculateVendorTrend(
    vendorId: string,
    currentDocCount: number
  ): Promise<'improving' | 'stable' | 'declining'> {
    if (currentDocCount < this.MIN_DOCUMENTS_FOR_TREND) {
      return 'stable';
    }

    try {
      // Get historical accuracy data
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const sixtyDaysAgo = new Date();
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

      const recentMetrics = await this.calculateVendorAccuracy(
        vendorId,
        thirtyDaysAgo,
        new Date()
      );

      const olderMetrics = await this.calculateVendorAccuracy(
        vendorId,
        sixtyDaysAgo,
        thirtyDaysAgo
      );

      if (!recentMetrics || !olderMetrics || olderMetrics.totalDocuments < 5) {
        return 'stable';
      }

      const accuracyDiff = recentMetrics.accuracyRate - olderMetrics.accuracyRate;

      if (accuracyDiff > 0.05) return 'improving';
      if (accuracyDiff < -0.05) return 'declining';
      return 'stable';
    } catch (error) {
      console.error('Error calculating trend:', error);
      return 'stable';
    }
  }

  /**
   * Generate comprehensive accuracy report
   */
  async generateAccuracyReport(
    startDate: Date,
    endDate: Date
  ): Promise<AccuracyReport> {
    try {
      // Get all vendors with documents in the period
      const { data: documents } = await this.supabase
        .from('ocr_documents')
        .select('vendor_id')
        .gte('created_at', startDate.toISOString())
        .lte('created_at', endDate.toISOString());

      const vendorIds = [...new Set(documents?.map(d => d.vendor_id) || [])];

      // Calculate metrics for each vendor
      const vendorMetrics: VendorAccuracyMetrics[] = [];
      for (const vendorId of vendorIds) {
        const metrics = await this.calculateVendorAccuracy(
          vendorId,
          startDate,
          endDate
        );
        if (metrics) {
          vendorMetrics.push(metrics);
        }
      }

      // Calculate overall metrics
      const totalDocuments = vendorMetrics.reduce(
        (sum, v) => sum + v.totalDocuments,
        0
      );
      const averageAccuracy = vendorMetrics.length > 0
        ? vendorMetrics.reduce((sum, v) => sum + v.accuracyRate, 0) / vendorMetrics.length
        : 0;
      const averageConfidence = vendorMetrics.length > 0
        ? vendorMetrics.reduce((sum, v) => sum + v.averageConfidence, 0) / vendorMetrics.length
        : 0;
      const documentsNeedingReview = vendorMetrics.filter(
        v => v.needsManualReview
      ).reduce((sum, v) => sum + v.totalDocuments, 0);

      // Aggregate field metrics
      const fieldMetricsMap: Record<string, {
        total: number;
        correct: number;
        confidence: number[];
      }> = {};

      for (const vendor of vendorMetrics) {
        for (const [fieldName, metric] of Object.entries(vendor.fieldAccuracy)) {
          if (!fieldMetricsMap[fieldName]) {
            fieldMetricsMap[fieldName] = {
              total: 0,
              correct: 0,
              confidence: [],
            };
          }
          fieldMetricsMap[fieldName].total += metric.totalExtractions;
          fieldMetricsMap[fieldName].correct += metric.correctExtractions;
          fieldMetricsMap[fieldName].confidence.push(metric.averageConfidence);
        }
      }

      const fieldMetrics: FieldAccuracyMetric[] = Object.entries(fieldMetricsMap).map(
        ([fieldName, data]) => ({
          fieldName,
          totalExtractions: data.total,
          correctExtractions: data.correct,
          accuracyRate: data.total > 0 ? data.correct / data.total : 0,
          averageConfidence: data.confidence.reduce((a, b) => a + b, 0) / data.confidence.length,
        })
      );

      // Identify low-performing vendors
      const lowPerformingVendors = vendorMetrics
        .filter(v => v.needsManualReview)
        .sort((a, b) => a.accuracyRate - b.accuracyRate)
        .slice(0, 10);

      // Generate recommendations
      const recommendations = this.generateRecommendations(
        vendorMetrics,
        fieldMetrics,
        averageAccuracy
      );

      return {
        generatedAt: new Date(),
        period: { startDate, endDate },
        overallMetrics: {
          totalDocuments,
          averageAccuracy,
          averageConfidence,
          documentsNeedingReview,
        },
        vendorMetrics,
        fieldMetrics,
        lowPerformingVendors,
        recommendations,
      };
    } catch (error) {
      console.error('Error generating accuracy report:', error);
      throw error;
    }
  }

  /**
   * Generate recommendations based on metrics
   */
  private generateRecommendations(
    vendorMetrics: VendorAccuracyMetrics[],
    fieldMetrics: FieldAccuracyMetric[],
    averageAccuracy: number
  ): string[] {
    const recommendations: string[] = [];

    // Check overall accuracy
    if (averageAccuracy < 0.90) {
      recommendations.push(
        'Overall OCR accuracy is below 90%. Consider reviewing image quality guidelines with users.'
      );
    }

    // Check for vendors needing review
    const vendorsNeedingReview = vendorMetrics.filter(v => v.needsManualReview);
    if (vendorsNeedingReview.length > 0) {
      recommendations.push(
        `${vendorsNeedingReview.length} vendor(s) have accuracy below threshold. ` +
        'Consider creating vendor-specific templates or manual review workflows.'
      );
    }

    // Check for declining trends
    const decliningVendors = vendorMetrics.filter(v => v.trend === 'declining');
    if (decliningVendors.length > 0) {
      recommendations.push(
        `${decliningVendors.length} vendor(s) show declining accuracy trends. ` +
        'Investigate recent changes in invoice formats or image quality.'
      );
    }

    // Check field-level issues
    const lowAccuracyFields = fieldMetrics.filter(f => f.accuracyRate < 0.85);
    if (lowAccuracyFields.length > 0) {
      const fieldNames = lowAccuracyFields.map(f => f.fieldName).join(', ');
      recommendations.push(
        `Fields with low accuracy: ${fieldNames}. ` +
        'Consider additional training data or field-specific extraction rules.'
      );
    }

    // Check confidence levels
    const lowConfidenceFields = fieldMetrics.filter(f => f.averageConfidence < 0.80);
    if (lowConfidenceFields.length > 0) {
      recommendations.push(
        'Some fields have low confidence scores. Enable manual review for low-confidence extractions.'
      );
    }

    return recommendations;
  }

  /**
   * Get vendors requiring manual review
   */
  async getVendorsNeedingReview(
    startDate: Date,
    endDate: Date
  ): Promise<VendorAccuracyMetrics[]> {
    try {
      const report = await this.generateAccuracyReport(startDate, endDate);
      return report.lowPerformingVendors;
    } catch (error) {
      console.error('Error getting vendors needing review:', error);
      throw error;
    }
  }

  /**
   * Get accuracy trend over time
   */
  async getAccuracyTrend(
    days: number = 30,
    vendorId?: string
  ): Promise<AccuracyTrend[]> {
    try {
      const trends: AccuracyTrend[] = [];
      const endDate = new Date();

      for (let i = days - 1; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const nextDate = new Date(date);
        nextDate.setDate(nextDate.getDate() + 1);

        let metrics;
        if (vendorId) {
          metrics = await this.calculateVendorAccuracy(vendorId, date, nextDate);
        } else {
          const report = await this.generateAccuracyReport(date, nextDate);
          metrics = {
            accuracyRate: report.overallMetrics.averageAccuracy,
            averageConfidence: report.overallMetrics.averageConfidence,
            totalDocuments: report.overallMetrics.totalDocuments,
          };
        }

        if (metrics) {
          trends.push({
            date,
            accuracy: metrics.accuracyRate,
            confidence: metrics.averageConfidence,
            documentsProcessed: metrics.totalDocuments,
          });
        }
      }

      return trends;
    } catch (error) {
      console.error('Error getting accuracy trend:', error);
      throw error;
    }
  }

  /**
   * Export accuracy report to CSV
   */
  async exportReportToCSV(report: AccuracyReport): Promise<string> {
    const lines: string[] = [];

    // Header
    lines.push('OCR Accuracy Report');
    lines.push(`Generated: ${report.generatedAt.toISOString()}`);
    lines.push(`Period: ${report.period.startDate.toISOString()} to ${report.period.endDate.toISOString()}`);
    lines.push('');

    // Overall metrics
    lines.push('Overall Metrics');
    lines.push('Metric,Value');
    lines.push(`Total Documents,${report.overallMetrics.totalDocuments}`);
    lines.push(`Average Accuracy,${(report.overallMetrics.averageAccuracy * 100).toFixed(2)}%`);
    lines.push(`Average Confidence,${(report.overallMetrics.averageConfidence * 100).toFixed(2)}%`);
    lines.push(`Documents Needing Review,${report.overallMetrics.documentsNeedingReview}`);
    lines.push('');

    // Vendor metrics
    lines.push('Vendor Metrics');
    lines.push('Vendor Name,GSTIN,Total Documents,Accuracy Rate,Confidence,Needs Review,Trend');
    for (const vendor of report.vendorMetrics) {
      lines.push(
        `"${vendor.vendorName}",${vendor.vendorGSTIN || 'N/A'},${vendor.totalDocuments},` +
        `${(vendor.accuracyRate * 100).toFixed(2)}%,${(vendor.averageConfidence * 100).toFixed(2)}%,` +
        `${vendor.needsManualReview ? 'Yes' : 'No'},${vendor.trend}`
      );
    }
    lines.push('');

    // Field metrics
    lines.push('Field Metrics');
    lines.push('Field Name,Total Extractions,Correct Extractions,Accuracy Rate,Confidence');
    for (const field of report.fieldMetrics) {
      lines.push(
        `"${field.fieldName}",${field.totalExtractions},${field.correctExtractions},` +
        `${(field.accuracyRate * 100).toFixed(2)}%,${(field.averageConfidence * 100).toFixed(2)}%`
      );
    }
    lines.push('');

    // Recommendations
    lines.push('Recommendations');
    for (const rec of report.recommendations) {
      lines.push(`"${rec}"`);
    }

    return lines.join('\n');
  }
}

export const accuracyMetricsService = new AccuracyMetricsService();
