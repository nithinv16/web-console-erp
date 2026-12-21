/**
 * Automated Health Check Service
 * 
 * Runs every 5 minutes to check database connectivity, API availability, and disk space
 * Requirements: 12.9
 */

import { createClient } from '@/lib/supabase';
import { safeOutboundFetch } from '@/lib/utils/outbound-url';

export type HealthCheckType = 'DATABASE' | 'API' | 'DISK_SPACE' | 'MEMORY' | 'EXTERNAL_SERVICE';
export type HealthStatus = 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY';

export interface HealthCheckResult {
  check_type: HealthCheckType;
  status: HealthStatus;
  response_time_ms: number;
  details: Record<string, any>;
  error_message?: string;
}

/**
 * Memory this process is actually allowed to use, in MB.
 *
 * Resolution order:
 *  1. MEMORY_LIMIT_MB — explicit override for platforms that expose a limit but no
 *     cgroup file (Amplify / Lambda-style environments).
 *  2. The cgroup v2 then v1 limit, which is what a container is really capped at.
 *  3. Total system memory, for bare-metal and local runs.
 *
 * Returns 0 when no limit can be determined, in which case the caller treats memory
 * as HEALTHY rather than inventing a denominator.
 */
function getMemoryLimitMB(): number {
  const MB = 1024 * 1024;

  const explicit = Number(process.env.MEMORY_LIMIT_MB);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;

  // AWS Lambda (and Amplify SSR compute) publishes its allocation here.
  const lambdaMB = Number(process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE);
  if (Number.isFinite(lambdaMB) && lambdaMB > 0) return lambdaMB;

  try {
    const fs = require('fs') as typeof import('fs');

    for (const cgroupPath of [
      '/sys/fs/cgroup/memory.max',                    // cgroup v2
      '/sys/fs/cgroup/memory/memory.limit_in_bytes',  // cgroup v1
    ]) {
      try {
        const raw = fs.readFileSync(cgroupPath, 'utf8').trim();
        if (raw && raw !== 'max') {
          const bytes = Number(raw);
          // cgroup v1 reports an enormous sentinel when unlimited; ignore it.
          if (Number.isFinite(bytes) && bytes > 0 && bytes < Number.MAX_SAFE_INTEGER / 2) {
            return bytes / MB;
          }
        }
      } catch {
        // path absent on this platform; try the next one
      }
    }
    const os = require('os') as typeof import('os');
    const total = os.totalmem();
    if (Number.isFinite(total) && total > 0) return total / MB;
  } catch {
    // fs/os unavailable (edge runtime) — fall through
  }

  return 0;
}

export class HealthChecker {
  private static instance: HealthChecker;
  private supabase = createClient();
  private checkInterval: NodeJS.Timeout | null = null;
  private readonly CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes

  private constructor() {}

  static getInstance(): HealthChecker {
    if (!HealthChecker.instance) {
      HealthChecker.instance = new HealthChecker();
    }
    return HealthChecker.instance;
  }

  /**
   * Start automated health checks
   */
  start(): void {
    if (this.checkInterval) {
      console.log('Health checks already running');
      return;
    }

    console.log('Starting automated health checks (every 5 minutes)');
    
    // Run immediately
    this.runAllChecks();

    // Schedule periodic checks
    this.checkInterval = setInterval(() => {
      this.runAllChecks();
    }, this.CHECK_INTERVAL);
  }

  /**
   * Stop automated health checks
   */
  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      console.log('Stopped automated health checks');
    }
  }

  /**
   * Run all health checks
   */
  async runAllChecks(): Promise<HealthCheckResult[]> {
    console.log('[HealthCheck] Running all health checks...');

    // NOTE: checkAPIAvailability() was removed from this set. It fetched
    // '/api/health', i.e. the very endpoint that invokes this method, so it was a
    // self-referential check that proved nothing and could recurse.
    const checks = [
      this.checkDatabase(),
      this.checkMemory(),
      this.checkExternalServices(),
    ];

    const results = await Promise.allSettled(checks);

    const healthResults: HealthCheckResult[] = results.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      } else {
        return {
          check_type: ['DATABASE', 'MEMORY', 'EXTERNAL_SERVICE'][index] as HealthCheckType,
          status: 'UNHEALTHY' as HealthStatus,
          response_time_ms: 0,
          details: {},
          error_message: result.reason?.message || 'Unknown error',
        };
      }
    });

    // Log results to database
    await this.logResults(healthResults);

    // Send alerts for unhealthy checks
    await this.sendAlertsIfNeeded(healthResults);

    return healthResults;
  }

  /**
   * Check database connectivity
   */
  private async checkDatabase(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    
    try {
      // Simple query to check connectivity
      const { data, error } = await this.supabase
        .from('profiles')
        .select('id')
        .limit(1);

      const responseTime = Date.now() - startTime;

      if (error) {
        return {
          check_type: 'DATABASE',
          status: 'UNHEALTHY',
          response_time_ms: responseTime,
          details: {},
          error_message: error.message,
        };
      }

      // Check response time
      const status: HealthStatus = responseTime < 1000 ? 'HEALTHY' : 
                                   responseTime < 3000 ? 'DEGRADED' : 'UNHEALTHY';

      return {
        check_type: 'DATABASE',
        status,
        response_time_ms: responseTime,
        details: {
          connected: true,
          responseTime: `${responseTime}ms`,
        },
      };
    } catch (error) {
      return {
        check_type: 'DATABASE',
        status: 'UNHEALTHY',
        response_time_ms: Date.now() - startTime,
        details: {},
        error_message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Check API availability
   */
  private async checkAPIAvailability(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    
    try {
      // Check if API is responding
      const response = await fetch('/api/health', {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      const responseTime = Date.now() - startTime;

      if (!response.ok) {
        return {
          check_type: 'API',
          status: 'UNHEALTHY',
          response_time_ms: responseTime,
          details: { statusCode: response.status },
          error_message: `API returned status ${response.status}`,
        };
      }

      const status: HealthStatus = responseTime < 500 ? 'HEALTHY' : 
                                   responseTime < 2000 ? 'DEGRADED' : 'UNHEALTHY';

      return {
        check_type: 'API',
        status,
        response_time_ms: responseTime,
        details: {
          available: true,
          responseTime: `${responseTime}ms`,
        },
      };
    } catch (error) {
      return {
        check_type: 'API',
        status: 'UNHEALTHY',
        response_time_ms: Date.now() - startTime,
        details: {},
        error_message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Check disk space (server-side only)
   */
  private async checkDiskSpace(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    
    try {
      // This would need to be implemented server-side
      // For now, return a placeholder
      const responseTime = Date.now() - startTime;

      return {
        check_type: 'DISK_SPACE',
        status: 'HEALTHY',
        response_time_ms: responseTime,
        details: {
          note: 'Disk space check requires server-side implementation',
        },
      };
    } catch (error) {
      return {
        check_type: 'DISK_SPACE',
        status: 'UNHEALTHY',
        response_time_ms: Date.now() - startTime,
        details: {},
        error_message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Check memory usage
   */
  private async checkMemory(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    
    try {
      // Check memory usage (browser only)
      // Server-side: report real process memory instead of claiming HEALTHY.
      if (typeof process !== 'undefined' && typeof process.memoryUsage === 'function') {
        const usage = process.memoryUsage();
        const MB = 1024 * 1024;
        const rssMB = usage.rss / MB;
        const heapUsedMB = usage.heapUsed / MB;
        const heapTotalMB = usage.heapTotal / MB;

        /*
         * Measure resident set size against the memory this process is actually
         * allowed to use.
         *
         * This previously compared heapUsed against heapTotal. V8 grows heapTotal on
         * demand and keeps it only slightly above heapUsed, so that ratio sits near
         * 100% on a perfectly healthy process — it reports how full the *current*
         * heap allocation is, not how close the process is to its limit. The check
         * therefore latched UNHEALTHY permanently (measured 97% at 299MB/307MB while
         * RSS was only 470MB), and any load balancer or container health probe
         * pointed at /api/health would pull every instance out of service.
         */
        const limitMB = getMemoryLimitMB();
        const usagePercent = limitMB > 0 ? (rssMB / limitMB) * 100 : 0;

        const status: HealthStatus =
          limitMB <= 0 ? 'HEALTHY' :
          usagePercent < 80 ? 'HEALTHY' :
          usagePercent < 92 ? 'DEGRADED' : 'UNHEALTHY';

        return {
          check_type: 'MEMORY',
          status,
          response_time_ms: Date.now() - startTime,
          details: {
            runtime: 'server',
            rssMB: rssMB.toFixed(2),
            limitMB: limitMB > 0 ? limitMB.toFixed(2) : 'unknown',
            usagePercent: limitMB > 0 ? usagePercent.toFixed(2) : 'n/a',
            // Heap figures are still reported for diagnostics, but deliberately do
            // not drive the status.
            heapUsedMB: heapUsedMB.toFixed(2),
            heapTotalMB: heapTotalMB.toFixed(2),
          },
        };
      }

      if (typeof window !== 'undefined' && 'performance' in window && 'memory' in (performance as any)) {
        const memory = (performance as any).memory;
        const usedMemoryMB = memory.usedJSHeapSize / (1024 * 1024);
        const totalMemoryMB = memory.totalJSHeapSize / (1024 * 1024);
        const usagePercent = (usedMemoryMB / totalMemoryMB) * 100;

        const status: HealthStatus = usagePercent < 70 ? 'HEALTHY' : 
                                     usagePercent < 85 ? 'DEGRADED' : 'UNHEALTHY';

        return {
          check_type: 'MEMORY',
          status,
          response_time_ms: Date.now() - startTime,
          details: {
            usedMemoryMB: usedMemoryMB.toFixed(2),
            totalMemoryMB: totalMemoryMB.toFixed(2),
            usagePercent: usagePercent.toFixed(2),
          },
        };
      }

      return {
        check_type: 'MEMORY',
        status: 'HEALTHY',
        response_time_ms: Date.now() - startTime,
        details: {
          note: 'Memory check not available in this environment',
        },
      };
    } catch (error) {
      return {
        check_type: 'MEMORY',
        status: 'UNHEALTHY',
        response_time_ms: Date.now() - startTime,
        details: {},
        error_message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Check external services
   */
  private async checkExternalServices(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    
    try {
      // Check critical external services
      const services = [
        { name: 'GST Portal', url: process.env.GST_PORTAL_URL },
        { name: 'Payment Gateway', url: process.env.PAYMENT_GATEWAY_URL },
      ];

      const results = await Promise.allSettled(
        services
          .filter(s => s.url)
          .map(async (service) => {
            try {
              // SSRF-safe: validated URL, no redirects followed.
              const response = await safeOutboundFetch(
                service.url!,
                { method: 'HEAD' },
                { timeoutMs: 5000 }
              );
              return { name: service.name, available: response.ok };
            } catch {
              return { name: service.name, available: false };
            }
          })
      );

      const serviceStatuses = results.map(r => 
        r.status === 'fulfilled' ? r.value : { name: 'Unknown', available: false }
      );

      // When nothing is configured, `every()` on an empty array returns true, which
      // previously reported HEALTHY for checks that never ran. Report that state
      // explicitly instead of implying a successful check.
      if (serviceStatuses.length === 0) {
        return {
          check_type: 'EXTERNAL_SERVICE',
          status: 'HEALTHY',
          response_time_ms: Date.now() - startTime,
          details: {
            checked: false,
            note: 'No external services configured; nothing was verified',
          },
        };
      }

      const allHealthy = serviceStatuses.every(s => s.available);
      const someHealthy = serviceStatuses.some(s => s.available);

      const status: HealthStatus = allHealthy ? 'HEALTHY' : 
                                   someHealthy ? 'DEGRADED' : 'UNHEALTHY';

      return {
        check_type: 'EXTERNAL_SERVICE',
        status,
        response_time_ms: Date.now() - startTime,
        details: {
          checked: true,
          services: serviceStatuses,
        },
      };
    } catch (error) {
      return {
        check_type: 'EXTERNAL_SERVICE',
        status: 'UNHEALTHY',
        response_time_ms: Date.now() - startTime,
        details: {},
        error_message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Log results to database
   */
  private async logResults(results: HealthCheckResult[]): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('health_check_logs')
        .insert(
          results.map(result => ({
            timestamp: new Date().toISOString(),
            check_type: result.check_type,
            status: result.status,
            response_time_ms: result.response_time_ms,
            details: result.details,
            error_message: result.error_message,
          }))
        );

      if (error) {
        console.error('Failed to log health check results:', error);
      }
    } catch (err) {
      console.error('Error logging health check results:', err);
    }
  }

  /**
   * Send alerts if needed
   */
  private async sendAlertsIfNeeded(results: HealthCheckResult[]): Promise<void> {
    const unhealthyChecks = results.filter(r => r.status === 'UNHEALTHY');

    if (unhealthyChecks.length > 0) {
      console.error('[HealthCheck] Unhealthy checks detected:', unhealthyChecks);

      // Send alert
      try {
        await fetch('/api/alerts/critical', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            severity: 'CRITICAL',
            message: `Health check failed: ${unhealthyChecks.map(c => c.check_type).join(', ')}`,
            errorMessage: unhealthyChecks.map(c => 
              `${c.check_type}: ${c.error_message || 'Check failed'}`
            ).join('\n'),
            timestamp: new Date().toISOString(),
          }),
        });
      } catch (err) {
        console.error('Failed to send health check alert:', err);
      }
    }
  }

  /**
   * Get latest health status
   */
  async getLatestStatus(): Promise<Record<HealthCheckType, HealthCheckResult | null>> {
    try {
      const { data, error } = await this.supabase
        .from('health_check_logs')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(5);

      if (error || !data) {
        console.error('Failed to fetch health status:', error);
        return {} as any;
      }

      // Get latest result for each check type
      const latestResults: Record<string, HealthCheckResult> = {};
      data.forEach(log => {
        if (!latestResults[log.check_type]) {
          latestResults[log.check_type] = {
            check_type: log.check_type,
            status: log.status,
            response_time_ms: log.response_time_ms,
            details: log.details,
            error_message: log.error_message,
          };
        }
      });

      return latestResults as any;
    } catch (err) {
      console.error('Error fetching health status:', err);
      return {} as any;
    }
  }
}

// Export singleton instance
export const healthChecker = HealthChecker.getInstance();

// Auto-start health checks in production
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
  healthChecker.start();
}
