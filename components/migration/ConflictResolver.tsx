'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AlertCircle, Check, ChevronRight, Search, X } from 'lucide-react';

export interface Conflict {
    id: string;
    conflictType: 'product_mapping' | 'customer_mapping' | 'account_mapping' | 'duplicate_record' | 'data_mismatch';
    sourceData: any;
    suggestedMapping?: any;
    mappingConfidence?: number;
    severity: 'critical' | 'warning' | 'info';
    status: 'unresolved' | 'resolved' | 'ignored' | 'auto_resolved';
}

export interface ConflictResolverProps {
    conflicts: Conflict[];
    onResolve: (conflictId: string, resolution: any) => Promise<void>;
    onIgnore: (conflictId: string) => Promise<void>;
    onBulkResolve?: (conflictIds: string[], resolution: any) => Promise<void>;
}

const CONFLICT_TYPE_LABELS = {
    product_mapping: 'Product Mapping',
    customer_mapping: 'Customer Mapping',
    account_mapping: 'Account Mapping',
    duplicate_record: 'Duplicate Record',
    data_mismatch: 'Data Mismatch',
};

const SEVERITY_COLORS = {
    critical: 'bg-red-100 text-red-700',
    warning: 'bg-yellow-100 text-yellow-700',
    info: 'bg-blue-100 text-blue-700',
};

export function ConflictResolver({
    conflicts,
    onResolve,
    onIgnore,
    onBulkResolve,
}: ConflictResolverProps) {
    const [selectedConflicts, setSelectedConflicts] = useState<Set<string>>(new Set());
    const [filterType, setFilterType] = useState<string>('all');
    const [filterSeverity, setFilterSeverity] = useState<string>('all');
    const [searchTerm, setSearchTerm] = useState('');

    const filteredConflicts = conflicts.filter(conflict => {
        if (conflict.status !== 'unresolved') return false;
        if (filterType !== 'all' && conflict.conflictType !== filterType) return false;
        if (filterSeverity !== 'all' && conflict.severity !== filterSeverity) return false;
        if (searchTerm && !JSON.stringify(conflict.sourceData).toLowerCase().includes(searchTerm.toLowerCase())) {
            return false;
        }
        return true;
    });

    const toggleSelect = (id: string) => {
        const newSelected = new Set(selectedConflicts);
        if (newSelected.has(id)) {
            newSelected.delete(id);
        } else {
            newSelected.add(id);
        }
        setSelectedConflicts(newSelected);
    };

    const selectAll = () => {
        const allIds = new Set(filteredConflicts.map(c => c.id));
        setSelectedConflicts(allIds);
    };

    const deselectAll = () => {
        setSelectedConflicts(new Set());
    };

    const handleBulkAccept = async () => {
        if (onBulkResolve && selectedConflicts.size > 0) {
            const ids = Array.from(selectedConflicts);
            await onBulkResolve(ids, { action: 'accept_suggested' });
            setSelectedConflicts(new Set());
        }
    };

    const handleBulkIgnore = async () => {
        if (selectedConflicts.size > 0) {
            for (const id of Array.from(selectedConflicts)) {
                await onIgnore(id);
            }
            setSelectedConflicts(new Set());
        }
    };

    return (
        <div className="space-y-4">
            {/* Summary */}
            <Card>
                <CardHeader>
                    <CardTitle>Conflict Resolution</CardTitle>
                    <CardDescription>
                        {filteredConflicts.length} unresolved conflicts
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col md:flex-row gap-4">
                        {/* Filters */}
                        <Select value={filterType} onValueChange={setFilterType}>
                            <SelectTrigger className="w-full md:w-[200px]">
                                <SelectValue placeholder="Filter by type" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Types</SelectItem>
                                {Object.entries(CONFLICT_TYPE_LABELS).map(([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                        {label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select value={filterSeverity} onValueChange={setFilterSeverity}>
                            <SelectTrigger className="w-full md:w-[200px]">
                                <SelectValue placeholder="Filter by severity" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Severities</SelectItem>
                                <SelectItem value="critical">Critical</SelectItem>
                                <SelectItem value="warning">Warning</SelectItem>
                                <SelectItem value="info">Info</SelectItem>
                            </SelectContent>
                        </Select>

                        {/* Bulk Actions */}
                        {selectedConflicts.size > 0 && (
                            <div className="flex gap-2 ml-auto">
                                <Button onClick={handleBulkAccept} size="sm">
                                    <Check className="h-4 w-4 mr-2" />
                                    Accept ({selectedConflicts.size})
                                </Button>
                                <Button onClick={handleBulkIgnore} variant="outline" size="sm">
                                    <X className="h-4 w-4 mr-2" />
                                    Ignore ({selectedConflicts.size})
                                </Button>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Select/Deselect All */}
            {filteredConflicts.length > 0 && (
                <div className="flex gap-2">
                    <Button onClick={selectAll} variant="outline" size="sm">
                        Select All
                    </Button>
                    <Button onClick={deselectAll} variant="outline" size="sm">
                        Deselect All
                    </Button>
                </div>
            )}

            {/* Conflicts List */}
            <div className="space-y-3">
                {filteredConflicts.map(conflict => (
                    <ConflictCard
                        key={conflict.id}
                        conflict={conflict}
                        isSelected={selectedConflicts.has(conflict.id)}
                        onSelect={() => toggleSelect(conflict.id)}
                        onResolve={onResolve}
                        onIgnore={onIgnore}
                    />
                ))}
            </div>

            {filteredConflicts.length === 0 && (
                <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">
                        No unresolved conflicts found
                    </CardContent>
                </Card>
            )}
        </div>
    );
}

interface ConflictCardProps {
    conflict: Conflict;
    isSelected: boolean;
    onSelect: () => void;
    onResolve: (conflictId: string, resolution: any) => Promise<void>;
    onIgnore: (conflictId: string) => Promise<void>;
}

function ConflictCard({ conflict, isSelected, onSelect, onResolve, onIgnore }: ConflictCardProps) {
    const [resolution, setResolution] = useState<string>('');
    const [isResolving, setIsResolving] = useState(false);

    const handleResolve = async (action: string) => {
        setIsResolving(true);
        try {
            await onResolve(conflict.id, { action, customMapping: resolution });
        } finally {
            setIsResolving(false);
        }
    };

    const handleIgnore = async () => {
        setIsResolving(true);
        try {
            await onIgnore(conflict.id);
        } finally {
            setIsResolving(false);
        }
    };

    return (
        <Card className={isSelected ? 'border-blue-500' : ''}>
            <CardHeader>
                <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                        <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={onSelect}
                            className="mt-1"
                        />
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <h4 className="font-semibold">{CONFLICT_TYPE_LABELS[conflict.conflictType]}</h4>
                                <Badge className={SEVERITY_COLORS[conflict.severity]} variant="secondary">
                                    {conflict.severity}
                                </Badge>
                                {conflict.mappingConfidence !== undefined && (
                                    <Badge variant="outline">
                                        {Math.round(conflict.mappingConfidence)}% confidence
                                    </Badge>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                {/* Side-by-side comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <h5 className="text-sm font-medium text-muted-foreground">Source Data</h5>
                        <div className="bg-gray-50 rounded p-3 text-sm">
                            <pre className="whitespace-pre-wrap">{JSON.stringify(conflict.sourceData, null, 2)}</pre>
                        </div>
                    </div>
                    <div className="space-y-2">
                        <h5 className="text-sm font-medium text-muted-foreground">Suggested Mapping</h5>
                        {conflict.suggestedMapping ? (
                            <div className="bg-blue-50 rounded p-3 text-sm">
                                <pre className="whitespace-pre-wrap">
                                    {JSON.stringify(conflict.suggestedMapping, null, 2)}
                                </pre>
                            </div>
                        ) : (
                            <div className="bg-gray-50 rounded p-3 text-sm text-muted-foreground">
                                No suggestion available
                            </div>
                        )}
                    </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap gap-2">
                    {conflict.suggestedMapping && (
                        <Button
                            onClick={() => handleResolve('accept_suggested')}
                            disabled={isResolving}
                            size="sm"
                        >
                            <Check className="h-4 w-4 mr-2" />
                            Accept Suggested
                        </Button>
                    )}
                    <Button
                        onClick={() => handleResolve('create_new')}
                        variant="outline"
                        disabled={isResolving}
                        size="sm"
                    >
                        <ChevronRight className="h-4 w-4 mr-2" />
                        Create New
                    </Button>
                    <Button
                        onClick={handleIgnore}
                        variant="outline"
                        disabled={isResolving}
                        size="sm"
                    >
                        <X className="h-4 w-4 mr-2" />
                        Ignore
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
