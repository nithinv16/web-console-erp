'use client';

import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableContainer,
  Paper,
  Button,
  IconButton,
  Box,
  Typography,
} from '@mui/material';
import {
  ChevronRight,
  OpenInNew as ExternalLink,
} from '@mui/icons-material';
import { formatCurrency, formatDate } from '@/lib/utils/formatting';

interface Column {
  key: string;
  label: string;
  format?: 'currency' | 'date' | 'number' | 'percentage' | 'text';
  align?: 'left' | 'center' | 'right';
}

interface DrillDownTableProps {
  data: any[];
  columns: Column[];
  onRowClick?: (row: any) => void;
  onViewDetails?: (row: any) => void;
  clickableRows?: boolean;
  showActions?: boolean;
}

export function DrillDownTable({
  data,
  columns,
  onRowClick,
  onViewDetails,
  clickableRows = true,
  showActions = true,
}: DrillDownTableProps) {
  const formatValue = (value: any, format?: string) => {
    if (value === null || value === undefined) return '-';

    switch (format) {
      case 'currency':
        return formatCurrency(value);
      case 'date':
        return formatDate(value);
      case 'number':
        return typeof value === 'number' ? value.toLocaleString('en-IN') : value;
      case 'percentage':
        return `${value}%`;
      default:
        return value;
    }
  };


  if (!data || data.length === 0) {
    return (
      <Box sx={{ textAlign: 'center', py: 4 }}>
        <Typography color="text.secondary">No data available</Typography>
      </Box>
    );
  }

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table>
        <TableHead>
          <TableRow>
            {columns.map((column) => (
              <TableCell
                key={column.key}
                align={column.align === 'right' ? 'right' : column.align === 'center' ? 'center' : 'left'}
              >
                {column.label}
              </TableCell>
            ))}
            {showActions && <TableCell align="right">Actions</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {data.map((row, index) => (
            <TableRow
              key={index}
              sx={{
                cursor: clickableRows ? 'pointer' : 'default',
                '&:hover': clickableRows ? { bgcolor: 'action.hover' } : {},
              }}
              onClick={() => clickableRows && onRowClick?.(row)}
            >
              {columns.map((column) => (
                <TableCell
                  key={column.key}
                  align={column.align === 'right' ? 'right' : column.align === 'center' ? 'center' : 'left'}
                >
                  {formatValue(row[column.key], column.format)}
                </TableCell>
              ))}
              {showActions && (
                <TableCell align="right">
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                    {clickableRows && (
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRowClick?.(row);
                        }}
                      >
                        <ChevronRight fontSize="small" />
                      </IconButton>
                    )}
                    {onViewDetails && (
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewDetails(row);
                        }}
                      >
                        <ExternalLink fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

// Summary Row Component
interface SummaryRowProps {
  columns: Column[];
  data: any[];
  summaryFields: string[];
}

export function SummaryRow({ columns, data, summaryFields }: SummaryRowProps) {
  const calculateSum = (field: string) => {
    return data.reduce((sum, row) => sum + (Number(row[field]) || 0), 0);
  };

  const formatValue = (value: any, format?: string) => {
    switch (format) {
      case 'currency':
        return formatCurrency(value);
      case 'number':
        return value.toLocaleString('en-IN');
      default:
        return value;
    }
  };

  return (
    <TableRow sx={{ bgcolor: 'action.selected', fontWeight: 'bold' }}>
      {columns.map((column) => {
        const isSummaryField = summaryFields.includes(column.key);
        const value = isSummaryField ? calculateSum(column.key) : column.key === columns[0].key ? 'Total' : '';

        return (
          <TableCell
            key={column.key}
            align={column.align === 'right' ? 'right' : column.align === 'center' ? 'center' : 'left'}
          >
            {isSummaryField ? formatValue(value, column.format) : value}
          </TableCell>
        );
      })}
      <TableCell /> {/* Actions column */}
    </TableRow>
  );
}
