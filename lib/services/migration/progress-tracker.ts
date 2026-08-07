// @ts-nocheck
/**
 * Progress Tracker Service
 * 
 * Real-time migration progress tracking
 */

import { createClient } from '@/lib/supabase/server';

export type MigrationStage =
    | 'upload'
    | 'validate'
    | 'map'
    | 'import'
    | 'reconcile'
    | 'signoff'
    | 'cutover'
    | 'monitor';

export type StageStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'skipped';

export interface StageProgress {
    stage: MigrationStage;
    status: StageStatus;
    totalItems: number;
    processedItems: number;
    successfulItems: number;
    failedItems: number;
    warningsCount: number;
    errorsCount: number;
    progressPercentage: number;
    estimatedCompletionAt?: Date;
    startedAt?: Date;
    completedAt?: Date;
    durationSeconds?: number;
    errorMessage?: string;
    metadata?: any;
}

export interface ProgressOverview {
    migrationProjectId: string;
    currentStage: MigrationStage;
    overallProgress: number;
    stages: StageProgress[];
    isComplete: boolean;
    canProceedToNext: boolean;
}

export class ProgressTracker {
    private static readonly STAGE_ORDER: MigrationStage[] = [
        'upload',
        'validate',
        'map',
        'import',
        'reconcile',
        'signoff',
        'cutover',
        'monitor',
    ];

    /**
     * Initialize progress tracking for migration project
     */
    static async initializeProgress(migrationProjectId: string): Promise<void> {
        const supabase = await createClient();

        // Create progress records for all stages
        const records = this.STAGE_ORDER.map(stage => ({
            migration_project_id: migrationProjectId,
            stage,
            status: 'pending' as StageStatus,
            total_items: 0,
            processed_items: 0,
            successful_items: 0,
            failed_items: 0,
            warnings_count: 0,
            errors_count: 0,
            progress_percentage: 0,
        }));

        await supabase.from('migration_progress').upsert(records, {
            onConflict: 'migration_project_id,stage',
        });
    }

    /**
     * Start a stage
     */
    static async startStage(params: {
        migrationProjectId: string;
        stage: MigrationStage;
        totalItems?: number;
    }): Promise<void> {
        const supabase = await createClient();

        await supabase
            .from('migration_progress')
            .update({
                status: 'in_progress',
                total_items: params.totalItems || 0,
                started_at: new Date().toISOString(),
            })
            .eq('migration_project_id', params.migrationProjectId)
            .eq('stage', params.stage);
    }

    /**
     * Update stage progress
     */
    static async updateProgress(params: {
        migrationProjectId: string;
        stage: MigrationStage;
        processedItems: number;
        successfulItems?: number;
        failedItems?: number;
        warningsCount?: number;
        errorsCount?: number;
        metadata?: any;
    }): Promise<void> {
        const supabase = await createClient();

        // Get current stage data
        const { data: currentStage } = await supabase
            .from('migration_progress')
            .select('*')
            .eq('migration_project_id', params.migrationProjectId)
            .eq('stage', params.stage)
            .single();

        if (!currentStage) return;

        const totalItems = currentStage.total_items || params.processedItems;
        const progressPercentage = totalItems > 0 ? (params.processedItems / totalItems) * 100 : 0;

        // Estimate completion time
        let estimatedCompletionAt: string | undefined;
        if (currentStage.started_at && progressPercentage > 0 && progressPercentage < 100) {
            const startedAt = new Date(currentStage.started_at).getTime();
            const now = new Date().getTime();
            const elapsed = now - startedAt;
            const estimated = (elapsed / progressPercentage) * 100;
            estimatedCompletionAt = new Date(startedAt + estimated).toISOString();
        }

        await supabase
            .from('migration_progress')
            .update({
                processed_items: params.processedItems,
                successful_items: params.successfulItems ?? currentStage.successful_items,
                failed_items: params.failedItems ?? currentStage.failed_items,
                warnings_count: params.warningsCount ?? currentStage.warnings_count,
                errors_count: params.errorsCount ?? currentStage.errors_count,
                progress_percentage: progressPercentage,
                estimated_completion_at: estimatedCompletionAt,
                metadata: params.metadata,
            })
            .eq('migration_project_id', params.migrationProjectId)
            .eq('stage', params.stage);
    }

    /**
     * Complete a stage
     */
    static async completeStage(params: {
        migrationProjectId: string;
        stage: MigrationStage;
        success: boolean;
        errorMessage?: string;
    }): Promise<void> {
        const supabase = await createClient();

        // Get current stage data for duration calculation
        const { data: currentStage } = await supabase
            .from('migration_progress')
            .select('started_at')
            .eq('migration_project_id', params.migrationProjectId)
            .eq('stage', params.stage)
            .single();

        let durationSeconds: number | undefined;
        if (currentStage?.started_at) {
            const startedAt = new Date(currentStage.started_at).getTime();
            const now = new Date().getTime();
            durationSeconds = Math.floor((now - startedAt) / 1000);
        }

        await supabase
            .from('migration_progress')
            .update({
                status: params.success ? 'completed' : 'failed',
                progress_percentage: params.success ? 100 : undefined,
                completed_at: new Date().toISOString(),
                duration_seconds: durationSeconds,
                error_message: params.errorMessage,
            })
            .eq('migration_project_id', params.migrationProjectId)
            .eq('stage', params.stage);

        // Auto-start next stage if current stage completed successfully
        if (params.success) {
            const currentIndex = this.STAGE_ORDER.indexOf(params.stage);
            if (currentIndex < this.STAGE_ORDER.length - 1) {
                const nextStage = this.STAGE_ORDER[currentIndex + 1];
                // Don't auto-start signoff, cutover, or monitor stages
                if (!['signoff', 'cutover', 'monitor'].includes(nextStage)) {
                    await this.startStage({
                        migrationProjectId: params.migrationProjectId,
                        stage: nextStage,
                    });
                }
            }
        }
    }

    /**
     * Get progress overview
     */
    static async getProgressOverview(migrationProjectId: string): Promise<ProgressOverview> {
        const supabase = await createClient();

        const { data: stages, error } = await supabase
            .from('migration_progress')
            .select('*')
            .eq('migration_project_id', migrationProjectId)
            .order('created_at');

        if (error) throw error;

        const stageProgress: StageProgress[] = (stages || []).map(stage => ({
            stage: stage.stage,
            status: stage.status,
            totalItems: stage.total_items || 0,
            processedItems: stage.processed_items || 0,
            successfulItems: stage.successful_items || 0,
            failedItems: stage.failed_items || 0,
            warningsCount: stage.warnings_count || 0,
            errorsCount: stage.errors_count || 0,
            progressPercentage: parseFloat(stage.progress_percentage || 0),
            estimatedCompletionAt: stage.estimated_completion_at
                ? new Date(stage.estimated_completion_at)
                : undefined,
            startedAt: stage.started_at ? new Date(stage.started_at) : undefined,
            completedAt: stage.completed_at ? new Date(stage.completed_at) : undefined,
            durationSeconds: stage.duration_seconds,
            errorMessage: stage.error_message,
            metadata: stage.metadata,
        }));

        // Find current stage
        const currentStage =
            stageProgress.find(s => s.status === 'in_progress')?.stage ||
            stageProgress.find(s => s.status === 'pending')?.stage ||
            'monitor';

        // Calculate overall progress
        const completedStages = stageProgress.filter(s => s.status === 'completed').length;
        const overallProgress = (completedStages / this.STAGE_ORDER.length) * 100;

        // Check if complete
        const isComplete = stageProgress.every(s => s.status === 'completed' || s.status === 'skipped');

        // Check if can proceed to next stage
        const currentStageData = stageProgress.find(s => s.stage === currentStage);
        const canProceedToNext =
            currentStageData?.status === 'completed' || currentStageData?.progressPercentage === 100;

        return {
            migrationProjectId,
            currentStage,
            overallProgress,
            stages: stageProgress,
            isComplete,
            canProceedToNext,
        };
    }

    /**
     * Get real-time progress for a specific stage
     */
    static async getStageProgress(params: {
        migrationProjectId: string;
        stage: MigrationStage;
    }): Promise<StageProgress | null> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('migration_progress')
            .select('*')
            .eq('migration_project_id', params.migrationProjectId)
            .eq('stage', params.stage)
            .single();

        if (error || !data) return null;

        return {
            stage: data.stage,
            status: data.status,
            totalItems: data.total_items || 0,
            processedItems: data.processed_items || 0,
            successfulItems: data.successful_items || 0,
            failedItems: data.failed_items || 0,
            warningsCount: data.warnings_count || 0,
            errorsCount: data.errors_count || 0,
            progressPercentage: parseFloat(data.progress_percentage || 0),
            estimatedCompletionAt: data.estimated_completion_at
                ? new Date(data.estimated_completion_at)
                : undefined,
            startedAt: data.started_at ? new Date(data.started_at) : undefined,
            completedAt: data.completed_at ? new Date(data.completed_at) : undefined,
            durationSeconds: data.duration_seconds,
            errorMessage: data.error_message,
            metadata: data.metadata,
        };
    }

    /**
     * Reset progress (for retry)
     */
    static async resetProgress(params: {
        migrationProjectId: string;
        fromStage: MigrationStage;
    }): Promise<void> {
        const supabase = await createClient();

        const stageIndex = this.STAGE_ORDER.indexOf(params.fromStage);
        const stagesToReset = this.STAGE_ORDER.slice(stageIndex);

        for (const stage of stagesToReset) {
            await supabase
                .from('migration_progress')
                .update({
                    status: 'pending',
                    processed_items: 0,
                    successful_items: 0,
                    failed_items: 0,
                    warnings_count: 0,
                    errors_count: 0,
                    progress_percentage: 0,
                    started_at: null,
                    completed_at: null,
                    duration_seconds: null,
                    error_message: null,
                })
                .eq('migration_project_id', params.migrationProjectId)
                .eq('stage', stage);
        }
    }
}
