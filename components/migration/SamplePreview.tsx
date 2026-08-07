'use client';

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, CheckCircle } from 'lucide-react';

export interface SampleRow {
    sourceData: Record<string, any>;
    mappedData?: Record<string, any>;
    warnings?: string[];
    rowNumber: number;
}

export interface SamplePreviewProps {
    rows: SampleRow[];
    sourceColumns: string[];
    targetColumns: string[];
    maxRows?: number;
}

export function SamplePreview({
    rows,
    sourceColumns,
    targetColumns,
    maxRows = 20,
}: SamplePreviewProps) {
    const displayRows = rows.slice(0, maxRows);

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle>Sample Data Preview</CardTitle>
                    <CardDescription>
                        Showing first {displayRows.length} rows of {rows.length} total
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="border-b">
                                    <th className="text-left p-2 text-sm font-medium text-muted-foreground">Row</th>
                                    {sourceColumns.map(col => (
                                        <th key={col} className="text-left p-2 text-sm font-medium">
                                            {col}
                                        </th>
                                    ))}
                                    <th className="text-left p-2 text-sm font-medium text-muted-foreground">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {displayRows.map((row, idx) => {
                                    const hasWarnings = row.warnings && row.warnings.length > 0;
                                    const isMapped = row.mappedData !== undefined;

                                    return (
                                        <React.Fragment key={idx}>
                                            <tr className={`border-b ${hasWarnings ? 'bg-yellow-50' : ''}`}>
                                                <td className="p-2 text-sm text-muted-foreground">{row.rowNumber}</td>
                                                {sourceColumns.map(col => (
                                                    <td key={col} className="p-2 text-sm">
                                                        {row.sourceData[col] || '-'}
                                                    </td>
                                                ))}
                                                <td className="p-2">
                                                    {isMapped ? (
                                                        <CheckCircle className="h-4 w-4 text-green-500" />
                                                    ) : (
                                                        <AlertCircle className="h-4 w-4 text-yellow-500" />
                                                    )}
                                                </td>
                                            </tr>
                                            {hasWarnings && (
                                                <tr>
                                                    <td colSpan={sourceColumns.length + 2} className="p-2 bg-yellow-50">
                                                        <Alert variant="default" className="bg-yellow-100 border-yellow-200">
                                                            <AlertCircle className="h-4 w-4 text-yellow-600" />
                                                            <AlertDescription className="text-yellow-700 text-sm">
                                                                {row.warnings?.join(', ')}
                                                            </AlertDescription>
                                                        </Alert>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
