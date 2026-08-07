// @ts-nocheck
/**
 * API endpoint for SLA monitoring
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAlertManager } from '@/lib/services/aws/alert-manager';

export async function GET(request: NextRequest) {
  try {
    const alertManager = getAlertManager();
    const slaStatus = alertManager.getSLAStatus();
    
    return NextResponse.json({
      slas: slaStatus.map(status => ({
        name: status.config.name,
        service: status.config.service,
        operation: status.config.operation,
        targets: {
          latency: status.config.latencyTarget,
          availability: status.config.availabilityTarget,
          errorRate: status.config.errorRateTarget,
        },
        current: {
          latency: Math.round(status.currentLatency * 100) / 100,
          availability: Math.round(status.currentAvailability * 100) / 100,
          errorRate: Math.round(status.currentErrorRate * 100) / 100,
        },
        isViolated: status.isViolated,
        violationDetails: status.violationDetails,
      })),
      summary: {
        totalSLAs: slaStatus.length,
        violatedSLAs: slaStatus.filter(s => s.isViolated).length,
        complianceRate: slaStatus.length > 0
          ? Math.round((slaStatus.filter(s => !s.isViolated).length / slaStatus.length) * 10000) / 100
          : 100,
      },
    });
  } catch (error) {
    console.error('Error fetching SLA status:', error);
    return NextResponse.json(
      { error: 'Failed to fetch SLA status' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, service, operation, latencyTarget, availabilityTarget, errorRateTarget } = body;
    
    if (!name || !service || !latencyTarget || !availabilityTarget || !errorRateTarget) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }
    
    const alertManager = getAlertManager();
    
    alertManager.addSLA({
      name,
      service,
      operation,
      latencyTarget,
      availabilityTarget,
      errorRateTarget,
    });
    
    return NextResponse.json({
      success: true,
      message: 'SLA configuration added successfully',
    });
  } catch (error) {
    console.error('Error adding SLA configuration:', error);
    return NextResponse.json(
      { error: 'Failed to add SLA configuration' },
      { status: 500 }
    );
  }
}
