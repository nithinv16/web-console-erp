// @ts-nocheck
/**
 * API endpoint for AI performance statistics
 */

import { NextRequest, NextResponse } from 'next/server';
import { getPerformanceMonitor } from '@/lib/services/aws/performance-monitor';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const service = searchParams.get('service');
    const operation = searchParams.get('operation');
    
    const monitor = getPerformanceMonitor();
    
    // Get specific service stats
    if (service && operation) {
      const stats = monitor.getStats(service, operation);
      
      if (!stats) {
        return NextResponse.json(
          { error: 'No statistics found for the specified service/operation' },
          { status: 404 }
        );
      }
      
      return NextResponse.json({
        service,
        operation,
        stats: {
          totalCalls: stats.totalCalls,
          successfulCalls: stats.successfulCalls,
          failedCalls: stats.failedCalls,
          averageLatency: Math.round(stats.averageLatency * 100) / 100,
          p50Latency: Math.round(stats.p50Latency * 100) / 100,
          p95Latency: Math.round(stats.p95Latency * 100) / 100,
          p99Latency: Math.round(stats.p99Latency * 100) / 100,
          minLatency: Math.round(stats.minLatency * 100) / 100,
          maxLatency: Math.round(stats.maxLatency * 100) / 100,
          errorRate: Math.round(stats.errorRate * 10000) / 100, // Convert to percentage
          throughput: Math.round(stats.throughput * 100) / 100,
          lastUpdated: stats.lastUpdated,
        },
      });
    }
    
    // Get all stats
    const allStats = monitor.getAllStats();
    const summary = monitor.getSummary();
    
    return NextResponse.json({
      summary: {
        totalServices: summary.totalServices,
        totalCalls: summary.totalCalls,
        averageLatency: Math.round(summary.averageLatency * 100) / 100,
        overallErrorRate: Math.round(summary.overallErrorRate * 10000) / 100,
        activeAlerts: summary.activeAlerts,
      },
      services: allStats.map(stat => ({
        service: stat.service,
        operation: stat.operation,
        totalCalls: stat.totalCalls,
        successfulCalls: stat.successfulCalls,
        failedCalls: stat.failedCalls,
        averageLatency: Math.round(stat.averageLatency * 100) / 100,
        p95Latency: Math.round(stat.p95Latency * 100) / 100,
        errorRate: Math.round(stat.errorRate * 10000) / 100,
        throughput: Math.round(stat.throughput * 100) / 100,
        lastUpdated: stat.lastUpdated,
      })),
    });
  } catch (error) {
    console.error('Error fetching performance stats:', error);
    return NextResponse.json(
      { error: 'Failed to fetch performance statistics' },
      { status: 500 }
    );
  }
}
