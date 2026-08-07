// @ts-nocheck
/**
 * API endpoint for AI performance alerts
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAlertManager } from '@/lib/services/aws/alert-manager';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const severity = searchParams.get('severity') as 'info' | 'warning' | 'critical' | null;
    const service = searchParams.get('service');
    const acknowledged = searchParams.get('acknowledged');
    const resolved = searchParams.get('resolved');
    const limit = searchParams.get('limit');
    
    const alertManager = getAlertManager();
    
    const filters: any = {};
    if (severity) filters.severity = severity;
    if (service) filters.service = service;
    if (acknowledged !== null) filters.acknowledged = acknowledged === 'true';
    if (resolved !== null) filters.resolved = resolved === 'true';
    if (limit) filters.limit = parseInt(limit);
    
    const alerts = alertManager.getAlerts(filters);
    const summary = alertManager.getSummary();
    
    return NextResponse.json({
      summary: {
        totalAlerts: summary.totalAlerts,
        criticalAlerts: summary.criticalAlerts,
        warningAlerts: summary.warningAlerts,
        unacknowledgedAlerts: summary.unacknowledgedAlerts,
        unresolvedAlerts: summary.unresolvedAlerts,
        slaViolations: summary.slaViolations,
      },
      alerts: alerts.map(alert => ({
        id: alert.id,
        ruleId: alert.ruleId,
        ruleName: alert.ruleName,
        type: alert.type,
        severity: alert.severity,
        service: alert.service,
        operation: alert.operation,
        message: alert.message,
        threshold: alert.threshold,
        actualValue: alert.actualValue,
        timestamp: alert.timestamp,
        acknowledged: alert.acknowledged,
        acknowledgedBy: alert.acknowledgedBy,
        acknowledgedAt: alert.acknowledgedAt,
        resolved: alert.resolved,
        resolvedAt: alert.resolvedAt,
      })),
    });
  } catch (error) {
    console.error('Error fetching alerts:', error);
    return NextResponse.json(
      { error: 'Failed to fetch alerts' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, alertId, acknowledgedBy } = body;
    
    const alertManager = getAlertManager();
    
    if (action === 'acknowledge') {
      if (!alertId || !acknowledgedBy) {
        return NextResponse.json(
          { error: 'alertId and acknowledgedBy are required' },
          { status: 400 }
        );
      }
      
      alertManager.acknowledgeAlert(alertId, acknowledgedBy);
      
      return NextResponse.json({
        success: true,
        message: 'Alert acknowledged successfully',
      });
    }
    
    if (action === 'resolve') {
      if (!alertId) {
        return NextResponse.json(
          { error: 'alertId is required' },
          { status: 400 }
        );
      }
      
      alertManager.resolveAlert(alertId);
      
      return NextResponse.json({
        success: true,
        message: 'Alert resolved successfully',
      });
    }
    
    return NextResponse.json(
      { error: 'Invalid action. Use "acknowledge" or "resolve"' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error processing alert action:', error);
    return NextResponse.json(
      { error: 'Failed to process alert action' },
      { status: 500 }
    );
  }
}
