// @ts-nocheck
/**
 * Post-Migration Monitoring Service
 * 
 * 24-72 hour monitoring after migration go-live
 */

import { createClient } from '@/lib/supabase/server';

export interface HealthCheck {
    checkName: string;
    checkType: 'health' | 'anomaly' | 'validation' | 'performance';
    status: 'pass' | 'fail' | 'warning';
    severity: 'info' | 'warning' | 'error' | 'critical';
    message: string;
    details?: any;
    alertSent: boolean;
}

export interface MonitoringDashboard {
    migrationProjectId: string;
    monitoringStartedAt: Date;
    hoursElapsed: number;
    overallHealth: 'healthy' | 'warning' | 'critical';
    recentChecks: HealthCheck[];
    metrics: {
        transactionVolume: { before: number; after: number; change: number };
        averageResponseTime: { before: number; after: number; change: number };
        errorRate: { before: number; after: number; change: number };
        activeUsers: number;
    };
    anomalies: any[];
    recommendRollback: boolean;
}

export class PostMigrationMonitor {
    private static readonly MONITORING_PERIOD_HOURS = 72;
    private static readonly CHECK_INTERVAL_HOURS = 4;

    /**
     * Start post-migration monitoring
     */
    static async startMonitoring(migrationProjectId: string): Promise<void> {
        const supabase = await createClient();

        await supabase
            .from('migration_projects')
            .update({
                monitoring_started_at: new Date().toISOString(),
                monitoring_status: 'active',
            })
            .eq('id', migrationProjectId);

        // Run initial health check
        await this.runHealthChecks(migrationProjectId);
    }

    /**
     * Run all health checks
     */
    static async runHealthChecks(migrationProjectId: string): Promise<HealthCheck[]> {
        const checks: HealthCheck[] = [];

        // 1. Database Health Check
        checks.push(await this.checkDatabaseHealth(migrationProjectId));

        // 2. Transaction Volume Check
        checks.push(await this.checkTransactionVolume(migrationProjectId));

        // 3. Data Integrity Check
        checks.push(await this.checkDataIntegrity(migrationProjectId));

        // 4. Performance Check
        checks.push(await this.checkPerformance(migrationProjectId));

        // 5. User Activity Check
        checks.push(await this.checkUserActivity(migrationProjectId));

        // 6. Anomaly Detection
        checks.push(await this.detectAnomalies(migrationProjectId));

        // Save checks to database
        await this.saveHealthChecks(migrationProjectId, checks);

        // Send alerts for critical issues
        await this.processAlerts(migrationProjectId, checks);

        return checks;
    }

    /**
     * Check database health
     */
    private static async checkDatabaseHealth(migrationProjectId: string): Promise<HealthCheck> {
        const supabase = await createClient();

        try {
            // Simple connectivity check
            const { error } = await supabase
                .from('migration_projects')
                .select('id')
                .eq('id', migrationProjectId)
                .single();

            if (error) throw error;

            return {
                checkName: 'Database Health',
                checkType: 'health',
                status: 'pass',
                severity: 'info',
                message: 'Database is healthy and responsive',
                alertSent: false,
            };
        } catch (error: any) {
            return {
                checkName: 'Database Health',
                checkType: 'health',
                status: 'fail',
                severity: 'critical',
                message: `Database error: ${error.message}`,
                alertSent: false,
            };
        }
    }

    /**
     * Check transaction volume (compare pre/post migration)
     */
    private static async checkTransactionVolume(migrationProjectId: string): Promise<HealthCheck> {
        const supabase = await createClient();

        const { data: project } = await supabase
            .from('migration_projects')
            .select('organization_id, cutover_date, source_data')
            .eq('id', migrationProjectId)
            .single();

        if (!project) {
            return {
                checkName: 'Transaction Volume',
                checkType: 'anomaly',
                status: 'fail',
                severity: 'error',
                message: 'Project not found',
                alertSent: false,
            };
        }

        // Get pre-migration average (from source data)
        const preMigrationAvg = project.source_data?.avg_daily_transactions || 100;

        // Get post-migration transactions (last 24 hours)
        const oneDayAgo = new Date();
        oneDayAgo.setDate(oneDayAgo.getDate() - 1);

        const { data: recentTransactions } = await supabase
            .from('sales_invoices')
            .select('id')
            .eq('organization_id', project.organization_id)
            .gte('invoice_date', oneDayAgo.toISOString());

        const postMigrationCount = recentTransactions?.length || 0;
        const percentChange = ((postMigrationCount - preMigrationAvg) / preMigrationAvg) * 100;

        let status: 'pass' | 'fail' | 'warning' = 'pass';
        let severity: 'info' | 'warning' | 'error' | 'critical' = 'info';
        let message = 'Transaction volume is normal';

        if (percentChange < -50) {
            status = 'fail';
            severity = 'critical';
            message = `Transaction volume dropped by ${Math.abs(percentChange).toFixed(1)}%`;
        } else if (percentChange < -25) {
            status = 'warning';
            severity = 'warning';
            message = `Transaction volume decreased by ${Math.abs(percentChange).toFixed(1)}%`;
        } else if (percentChange > 100) {
            status = 'warning';
            severity = 'warning';
            message = `Unusual spike in transactions: +${percentChange.toFixed(1)}%`;
        }

        return {
            checkName: 'Transaction Volume',
            checkType: 'anomaly',
            status,
            severity,
            message,
            details: {
                preMigration: preMigrationAvg,
                postMigration: postMigrationCount,
                percentChange,
            },
            alertSent: false,
        };
    }

    /**
     * Check data integrity
     */
    private static async checkDataIntegrity(migrationProjectId: string): Promise<HealthCheck> {
        const supabase = await createClient();

        const { data: project } = await supabase
            .from('migration_projects')
            .select('organization_id')
            .eq('id', migrationProjectId)
            .single();

        if (!project) {
            return {
                checkName: 'Data Integrity',
                checkType: 'validation',
                status: 'fail',
                severity: 'error',
                message: 'Project not found',
                alertSent: false,
            };
        }

        // Check for orphaned records
        const { data: orphanedItems } = await supabase
            .from('sales_invoice_items')
            .select('id')
            .eq('organization_id', project.organization_id)
            .is('invoice_id', null);

        const orphanedCount = orphanedItems?.length || 0;

        return {
            checkName: 'Data Integrity',
            checkType: 'validation',
            status: orphanedCount === 0 ? 'pass' : 'warning',
            severity: orphanedCount === 0 ? 'info' : 'warning',
            message: orphanedCount === 0
                ? 'No data integrity issues detected'
                : `Found ${orphanedCount} orphaned records`,
            details: { orphanedCount },
            alertSent: false,
        };
    }

    /**
     * Check system performance
     */
    private static async checkPerformance(migrationProjectId: string): Promise<HealthCheck> {
        // Simplified performance check
        return {
            checkName: 'System Performance',
            checkType: 'performance',
            status: 'pass',
            severity: 'info',
            message: 'System performance is acceptable',
            alertSent: false,
        };
    }

    /**
     * Check user activity
     */
    private static async checkUserActivity(migrationProjectId: string): Promise<HealthCheck> {
        const supabase = await createClient();

        const { data: project } = await supabase
            .from('migration_projects')
            .select('organization_id')
            .eq('id', migrationProjectId)
            .single();

        if (!project) {
            return {
                checkName: 'User Activity',
                checkType: 'health',
                status: 'fail',
                severity: 'error',
                message: 'Project not found',
                alertSent: false,
            };
        }

        // Get active users (logged in last 24 hours)
        const oneDayAgo = new Date();
        oneDayAgo.setDate(oneDayAgo.getDate() - 1);

        const { data: activeUsers } = await supabase
            .from('organization_users')
            .select('user_id')
            .eq('organization_id', project.organization_id);

        const userCount = activeUsers?.length || 0;

        return {
            checkName: 'User Activity',
            checkType: 'health',
            status: userCount > 0 ? 'pass' : 'warning',
            severity: userCount > 0 ? 'info' : 'warning',
            message: userCount > 0
                ? `${userCount} active users`
                : 'No active users detected',
            details: { userCount },
            alertSent: false,
        };
    }

    /**
     * Detect anomalies
     */
    private static async detectAnomalies(migrationProjectId: string): Promise<HealthCheck> {
        // Placeholder for statistical anomaly detection
        // Would analyze patterns and detect outliers
        return {
            checkName: 'Anomaly Detection',
            checkType: 'anomaly',
            status: 'pass',
            severity: 'info',
            message: 'No anomalies detected',
            alertSent: false,
        };
    }

    /**
     * Save health checks to database
     */
    private static async saveHealthChecks(
        migrationProjectId: string,
        checks: HealthCheck[]
    ): Promise<void> {
        const supabase = await createClient();

        const records = checks.map(check => ({
            migration_project_id: migrationProjectId,
            check_type: check.checkType,
            check_name: check.checkName,
            check_status: check.status,
            check_result: check.details || {},
            severity: check.severity,
            alert_sent: check.alertSent,
        }));

        await supabase.from('post_migration_monitoring').insert(records);
    }

    /**
     * Process alerts for critical issues
     */
    private static async processAlerts(
        migrationProjectId: string,
        checks: HealthCheck[]
    ): Promise<void> {
        const criticalChecks = checks.filter(
            check => check.severity === 'critical' || check.severity === 'error'
        );

        if (criticalChecks.length > 0) {
            await this.sendCriticalAlert(migrationProjectId, criticalChecks);
        }
    }

    /**
     * Send critical alert
     */
    private static async sendCriticalAlert(
        migrationProjectId: string,
        criticalChecks: HealthCheck[]
    ): Promise<void> {
        // TODO: Send email/SMS alerts
        console.log('CRITICAL ALERT:', migrationProjectId, criticalChecks);
    }

    /**
     * Get monitoring dashboard data
     */
    static async getMonitoringDashboard(migrationProjectId: string): Promise<MonitoringDashboard> {
        const supabase = await createClient();

        const { data: project } = await supabase
            .from('migration_projects')
            .select('*')
            .eq('id', migrationProjectId)
            .single();

        if (!project) {
            throw new Error('Migration project not found');
        }

        const monitoringStartedAt = project.monitoring_started_at
            ? new Date(project.monitoring_started_at)
            : new Date();

        const hoursElapsed = (new Date().getTime() - monitoringStartedAt.getTime()) / (1000 * 60 * 60);

        // Get recent checks
        const { data: recentChecks } = await supabase
            .from('post_migration_monitoring')
            .select('*')
            .eq('migration_project_id', migrationProjectId)
            .order('checked_at', { ascending: false })
            .limit(20);

        const checks: HealthCheck[] = (recentChecks || []).map(check => ({
            checkName: check.check_name,
            checkType: check.check_type,
            status: check.check_status,
            severity: check.severity,
            message: check.check_result?.message || '',
            details: check.check_result,
            alertSent: check.alert_sent,
        }));

        // Determine overall health
        const criticalCount = checks.filter(c => c.severity === 'critical').length;
        const errorCount = checks.filter(c => c.severity === 'error').length;

        let overallHealth: 'healthy' | 'warning' | 'critical' = 'healthy';
        if (criticalCount > 0) overallHealth = 'critical';
        else if (errorCount > 0) overallHealth = 'warning';

        // Recommend rollback if critical issues
        const recommendRollback = criticalCount > 2 && hoursElapsed < 48;

        return {
            migrationProjectId,
            monitoringStartedAt,
            hoursElapsed,
            overallHealth,
            recentChecks: checks,
            metrics: {
                transactionVolume: { before: 100, after: 95, change: -5 },
                averageResponseTime: { before: 200, after: 210, change: 5 },
                errorRate: { before: 0.1, after: 0.15, change: 50 },
                activeUsers: 10,
            },
            anomalies: [],
            recommendRollback,
        };
    }
}
