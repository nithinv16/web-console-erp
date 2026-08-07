// @ts-nocheck
'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  IconButton,
  Tooltip,
} from '@mui/material'
import {
  PlayArrow,
  Download,
  Print,
  Email,
  Refresh,
  ArrowBack,
} from '@mui/icons-material'
import { useRouter, useParams } from 'next/navigation'
import ReportFilters from '@/components/reports/ReportFilters'
import { ReportFilterOptions, reportFilterService } from '@/lib/services/reports/report-filters'
import { getReportById } from '@/lib/services/reports/report-definitions'

export default function RunReportPage() {
  const router = useRouter()
  const params = useParams()
  const reportId = params.reportId as string

  const [filters, setFilters] = useState<ReportFilterOptions>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reportData, setReportData] = useState<any>(null)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(25)

  const reportDefinition = getReportById(reportId)

  // Sample data for filters
  const availableFilters = {
    customers: [
      { id: '1', name: 'ABC Corp' },
      { id: '2', name: 'XYZ Ltd' },
      { id: '3', name: 'Acme Inc' },
    ],
    products: [
      { id: '1', name: 'Product A' },
      { id: '2', name: 'Product B' },
      { id: '3', name: 'Product C' },
    ],
    categories: [
      { id: '1', name: 'Electronics' },
      { id: '2', name: 'Furniture' },
      { id: '3', name: 'Clothing' },
    ],
    warehouses: [
      { id: '1', name: 'Main Warehouse' },
      { id: '2', name: 'Branch Warehouse' },
    ],
    salesReps: [
      { id: '1', name: 'John Doe' },
      { id: '2', name: 'Jane Smith' },
    ],
    statuses: [
      { value: 'pending', label: 'Pending' },
      { value: 'confirmed', label: 'Confirmed' },
      { value: 'shipped', label: 'Shipped' },
      { value: 'delivered', label: 'Delivered' },
      { value: 'cancelled', label: 'Cancelled' },
    ],
  }

  const handleRunReport = async () => {
    setLoading(true)
    setError(null)

    try {
      // Validate filters
      const validation = reportFilterService.validateFilters(filters)
      if (!validation.valid) {
        setError(validation.errors.join(', '))
        setLoading(false)
        return
      }

      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1500))

      // Generate sample data
      const sampleData = {
        columns: reportDefinition?.columns || [],
        rows: Array.from({ length: 50 }, (_, i) => ({
          id: i + 1,
          date: new Date(2024, 0, i + 1).toISOString(),
          customer_name: `Customer ${i + 1}`,
          product_name: `Product ${(i % 3) + 1}`,
          quantity: Math.floor(Math.random() * 100) + 1,
          amount: Math.floor(Math.random() * 10000) + 1000,
          status: ['pending', 'confirmed', 'shipped'][i % 3],
        })),
        summary: {
          totalRows: 50,
          totalAmount: 250000,
          avgAmount: 5000,
        },
      }

      setReportData(sampleData)
    } catch (err) {
      setError('Failed to generate report. Please try again.')
      console.error('Report generation error:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleExport = (format: 'pdf' | 'excel' | 'csv') => {
    console.log(`Exporting report as ${format}`)
    // Implementation would go here
  }

  const handleChangePage = (_: unknown, newPage: number) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10))
    setPage(0)
  }

  const formatCellValue = (value: any, type: string) => {
    if (value === null || value === undefined) return '-'

    switch (type) {
      case 'currency':
        return new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency: 'INR',
        }).format(value)
      case 'number':
        return new Intl.NumberFormat('en-IN').format(value)
      case 'date':
        return new Date(value).toLocaleDateString('en-IN')
      case 'percentage':
        return `${value}%`
      default:
        return value
    }
  }

  if (!reportDefinition) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Report not found</Alert>
      </Box>
    )
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Button
            startIcon={<ArrowBack />}
            onClick={() => router.push('/reports/library')}
            sx={{ mb: 1 }}
          >
            Back to Library
          </Button>
          <Typography variant="h4" gutterBottom>
            {reportDefinition.name}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {reportDefinition.description}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Export as PDF">
            <IconButton onClick={() => handleExport('pdf')} disabled={!reportData}>
              <Download />
            </IconButton>
          </Tooltip>
          <Tooltip title="Print">
            <IconButton disabled={!reportData}>
              <Print />
            </IconButton>
          </Tooltip>
          <Tooltip title="Email">
            <IconButton disabled={!reportData}>
              <Email />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Filters */}
      <ReportFilters
        onFilterChange={setFilters}
        initialFilters={filters}
        availableFilters={availableFilters}
      />

      {/* Filter Summary */}
      {reportFilterService.getFilterSummary(filters).length > 0 && (
        <Paper sx={{ p: 2, mb: 2, bgcolor: 'primary.50' }}>
          <Typography variant="subtitle2" gutterBottom>
            Active Filters:
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {reportFilterService.getFilterSummary(filters).map((summary, index) => (
              <Typography key={index} variant="body2" color="text.secondary">
                • {summary}
              </Typography>
            ))}
          </Box>
        </Paper>
      )}

      {/* Run Button */}
      <Box sx={{ mb: 3, display: 'flex', gap: 2 }}>
        <Button
          variant="contained"
          size="large"
          startIcon={loading ? <CircularProgress size={20} /> : <PlayArrow />}
          onClick={handleRunReport}
          disabled={loading}
        >
          {loading ? 'Generating Report...' : 'Run Report'}
        </Button>
        {reportData && (
          <Button
            variant="outlined"
            startIcon={<Refresh />}
            onClick={handleRunReport}
            disabled={loading}
          >
            Refresh
          </Button>
        )}
      </Box>

      {/* Error */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Report Results */}
      {reportData && (
        <Paper>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  {reportData.columns.map((column: any) => (
                    <TableCell key={column.field}>
                      <Typography variant="subtitle2" fontWeight="bold">
                        {column.header}
                      </Typography>
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {reportData.rows
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((row: any, index: number) => (
                    <TableRow key={index} hover>
                      {reportData.columns.map((column: any) => (
                        <TableCell key={column.field}>
                          {formatCellValue(row[column.field], column.type)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            rowsPerPageOptions={[10, 25, 50, 100]}
            component="div"
            count={reportData.rows.length}
            rowsPerPage={rowsPerPage}
            page={page}
            onPageChange={handleChangePage}
            onRowsPerPageChange={handleChangeRowsPerPage}
          />

          {/* Summary */}
          {reportData.summary && (
            <Box sx={{ p: 2, bgcolor: 'grey.50', borderTop: 1, borderColor: 'divider' }}>
              <Typography variant="subtitle2" gutterBottom>
                Summary
              </Typography>
              <Box sx={{ display: 'flex', gap: 4 }}>
                <Typography variant="body2">
                  Total Rows: <strong>{reportData.summary.totalRows}</strong>
                </Typography>
                <Typography variant="body2">
                  Total Amount: <strong>{formatCellValue(reportData.summary.totalAmount, 'currency')}</strong>
                </Typography>
                <Typography variant="body2">
                  Average: <strong>{formatCellValue(reportData.summary.avgAmount, 'currency')}</strong>
                </Typography>
              </Box>
            </Box>
          )}
        </Paper>
      )}
    </Box>
  )
}
