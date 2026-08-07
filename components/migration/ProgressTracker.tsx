'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
    CheckCircle2,
    XCircle,
    Clock,
    AlertCircle,
    ArrowRight,
    Download,
    RefreshCw,
} from 'lucide-react';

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
}

export interface ProgressTrackerProps {
    migrationProjectId: string;
    stages: StageProgress[];
    currentStage: MigrationStage;
    overallProgress: number;
    isComplete: boolean;
    onRefresh?: () => void;
}

const STAGE_LABELS: Record<MigrationStage, string> = {
    upload: 'Upload Data',
    validate: 'Validate Data',
    map: 'Map Fields',
    import: 'Import Data',
    reconcile: 'Reconcile',
    signoff: 'Sign-off',
    cutover: 'Cutover',
    monitor: 'Monitor',
};

const STATUS_ICONS: Record<StageStatus, React.ReactNode> = {
    pending: <Clock className="h-5 w-5 text-gray-400" />,
    in_progress: <RefreshCw className="h-5 w-5 text-blue-500 animate-spin" />,
    completed: <CheckCircle2 className="h-5 w-5 text-green-500" />,
    failed: <XCircle className="h-5 w-5 text-red-500" />,
    skipped: <ArrowRight className="h-5 w-5 text-gray-400" />,
};

const STATUS_COLORS: Record<StageStatus, string> = {
    pending: 'bg-gray-100 text-gray-600',
    in_progress: 'bg-blue-100 text-blue-700',
    completed: 'bg-green-100 text-green-700',
    failed: 'bg-red-100 text-red-700',
    skipped: 'bg-gray-100 text-gray-500',
};

export function ProgressTracker({
    migrationProjectId,
    stages,
    currentStage,
    overallProgress,
    isComplete,
    onRefresh,
}: ProgressTrackerProps) {
    const [autoRefresh, setAutoRefresh] = useState(true);

    useEffect(() => {
        if (!autoRefresh || isComplete) return;

        const interval = setInterval(() => {
            onRefresh?.();
        }, 5000); // Refresh every 5 seconds

        return () => clearInterval(interval);
    }, [autoRefresh, isComplete, onRefresh]);

    const formatDuration = (seconds?: number) => {
        if (!seconds) return '-';
        if (seconds < 60) return `${seconds}s`;
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
        return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
    };

    const formatETA = (date?: Date) => {
        if (!date) return '-';
        const now = new Date();
        const diff = date.getTime() - now.getTime();
        if (diff < 0) return 'Completing...';
        const minutes = Math.floor(diff / 60000);
        if (minutes < 60) return `${minutes}m`;
        return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    };

    return (
        <div className="space-y-6">
            {/* Overall Progress */}
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle>Migration Progress</CardTitle>
                            <CardDescription>
                                {isComplete ? 'Migration Complete' : `Current Stage: ${STAGE_LABELS[currentStage]}`}
                            </CardDescription>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={onRefresh}
                            disabled={isComplete}
                        >
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Refresh
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                            <span className="font-medium">Overall Progress</span>
                            <span className="text-muted-foreground">{Math.round(overallProgress)}%</span>
                        </div>
                        <Progress value={overallProgress} className="h-2" />
                    </div>
                </CardContent>
            </Card>

            {/* Stage Timeline */}
            <div className="space-y-4">
                {stages.map((stage, index) => {
                    const isActive = stage.stage === currentStage;
                    const isLast = index === stages.length - 1;

                    return (
                        <div key={stage.stage} className="relative">
                            <Card className={isActive ? 'border-blue-500 shadow-md' : ''}>
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between">
                                        <div className="flex items-center gap-3">
                                            {STATUS_ICONS[stage.status]}
                                            <div>
                                                <h3 className="font-semibold text-lg">{STAGE_LABELS[stage.stage]}</h3>
                                                <Badge className={STATUS_COLORS[stage.status]} variant="secondary">
                                                    {stage.status.replace('_', ' ')}
                                                </Badge>
                                            </div>
                                        </div>
                                        {stage.status === 'in_progress' && (
                                            <div className="text-right text-sm text-muted-foreground">
                                                <div>ETA: {formatETA(stage.estimatedCompletionAt)}</div>
                                            </div>
                                        )}
                                    </div>
                                </CardHeader>

                                {stage.status === 'in_progress' || stage.status === 'completed' ? (
                                    <CardContent className="space-y-3">
                                        {/* Progress Bar */}
                                        {stage.totalItems > 0 && (
                                            <div className="space-y-1">
                                                <div className="flex items-center justify-between text-sm">
                                                    <span>
                                                        {stage.processedItems.toLocaleString()} / {stage.totalItems.toLocaleString()} items
                                                    </span>
                                                    <span className="font-medium">{Math.round(stage.progressPercentage)}%</span>
                                                </div>
                                                <Progress value={stage.progressPercentage} className="h-1.5" />
                                            </div>
                                        )}

                                        {/* Stats Grid */}
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                            {stage.successfulItems > 0 && (
                                                <div className="flex flex-col">
                                                    <span className="text-muted-foreground">Successful</span>
                                                    <span className="font-semibold text-green-600">
                                                        {stage.successfulItems.toLocaleString()}
                                                    </span>
                                                </div>
                                            )}
                                            {stage.failedItems > 0 && (
                                                <div className="flex flex-col">
                                                    <span className="text-muted-foreground">Failed</span>
                                                    <span className="font-semibold text-red-600">
                                                        {stage.failedItems.toLocaleString()}
                                                    </span>
                                                </div>
                                            )}
                                            {stage.warningsCount > 0 && (
                                                <div className="flex flex-col">
                                                    <span className="text-muted-foreground">Warnings</span>
                                                    <span className="font-semibold text-yellow-600">
                                                        {stage.warningsCount.toLocaleString()}
                                                    </span>
                                                </div>
                                            )}
                                            {stage.errorsCount > 0 && (
                                                <div className="flex flex-col">
                                                    <span className="text-muted-foreground">Errors</span>
                                                    <span className="font-semibold text-red-600">
                                                        {stage.errorsCount.toLocaleString()}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {/* Duration */}
                                        {stage.durationSeconds !== undefined && (
                                            <div className="text-sm text-muted-foreground">
                                                Duration: {formatDuration(stage.durationSeconds)}
                                            </div>
                                        )}
                                    </CardContent>
                                ) : null}

                                {stage.status === 'failed' && stage.errorMessage && (
                                    <CardContent>
                                        <Alert variant="destructive">
                                            <AlertCircle className="h-4 w-4" />
                                            <AlertDescription>{stage.errorMessage}</AlertDescription>
                                        </Alert>
                                    </CardContent>
                                )}
                            </Card>

                            {/* Connector Line */}
                            {!isLast && (
                                <div className="absolute left-6 top-full h-4 w-0.5 bg-gray-200" />
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Completion Message */}
            {isComplete && (
                <Alert className="bg-green-50 border-green-200">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <AlertDescription className="text-green-700">
                        Migration completed successfully! All stages have been processed.
                    </AlertDescription>
                </Alert>
            )}
        </div>
    );
}
