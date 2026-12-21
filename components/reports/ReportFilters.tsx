// @ts-nocheck
'use client'

import React, { useState } from 'react'
import {
  Box,
  Paper,
  Typography,
  Grid,
  TextField,
  Autocomplete,
  Button,
  Chip,
  IconButton,
  Collapse,
  Divider,
} from '@mui/material'
import {
  FilterList,
  Clear,
  ExpandMore,
  ExpandLess,
  CalendarToday,
} from '@mui/icons-material'
import { DatePicker } from '@mui/x-date-pickers/DatePicker'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import dayjs from 'dayjs'
import { ReportFilterOptions } from '@/lib/services/reports/report-filters'

interface ReportFiltersProps {
  onFilterChange: (filters: ReportFilterOptions) => void
  initialFilters?: ReportFilterOptions
  availableFilters?: {
    customers?: Array<{ id: string; name: string }>
    products?: Array<{ id: string; name: string }>
    categories?: Array<{ id: string; name: string }>
    warehouses?: Array<{ id: string; name: string }>
    salesReps?: Array<{ id: string; name: string }>
    statuses?: Array<{ value: string; label: string }>
  }
}

export default function ReportFilters({
  onFilterChange,
  initialFilters,
  availableFilters = {},
}: ReportFiltersProps) {
  const [expanded, setExpanded] = useState(true)
  const [filters, setFilters] = useState<ReportFilterOptions>(initialFilters || {})

  const handleDateRangeChange = (field: 'startDate' | 'endDate', value: Date | null) => {
    const newFilters = {
      ...filters,
      dateRange: {
        ...filters.dateRange,
        [field]: value,
      },
    }
    setFilters(newFilters)
    onFilterChange(newFilters)
  }

  const handleFilterChange = (field: keyof ReportFilterOptions, value: any) => {
    const newFilters = {
      ...filters,
      [field]: value,
    }
    setFilters(newFilters)
    onFilterChange(newFilters)
  }

  const handleClearFilters = () => {
    const emptyFilters: ReportFilterOptions = {}
    setFilters(emptyFilters)
    onFilterChange(emptyFilters)
  }

  const getActiveFilterCount = () => {
    let count = 0
    if (filters.dateRange?.startDate || filters.dateRange?.endDate) count++
    if (filters.customerId) count++
    if (filters.productId) count++
    if (filters.categoryId) count++
    if (filters.warehouseId) count++
    if (filters.salesRepId) count++
    if (filters.status) count++
    return count
  }

  const activeFilterCount = getActiveFilterCount()

  return (
    <Paper sx={{ p: 2, mb: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <FilterList />
          <Typography variant="h6">
            Filters
          </Typography>
          {activeFilterCount > 0 && (
            <Chip
              label={`${activeFilterCount} active`}
              size="small"
              color="primary"
            />
          )}
        </Box>
        <Box>
          {activeFilterCount > 0 && (
            <Button
              size="small"
              startIcon={<Clear />}
              onClick={handleClearFilters}
              sx={{ mr: 1 }}
            >
              Clear All
            </Button>
          )}
          <IconButton
            size="small"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ExpandLess /> : <ExpandMore />}
          </IconButton>
        </Box>
      </Box>

      <Collapse in={expanded}>
        <Divider sx={{ mb: 2 }} />
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <Grid container spacing={2}>
            {/* Date Range Filter */}
            <Grid item xs={12} sm={6} md={3}>
              {/* AdapterDayjs values must be Dayjs instances; the filter model
                  stores Date, so convert in both directions. */}
              <DatePicker
                label="Start Date"
                value={filters.dateRange?.startDate ? dayjs(filters.dateRange.startDate) : null}
                onChange={(value) => handleDateRangeChange('startDate', value ? value.toDate() : null)}
                slotProps={{
                  textField: {
                    fullWidth: true,
                    size: 'small',
                    InputProps: {
                      startAdornment: <CalendarToday sx={{ mr: 1, fontSize: 20 }} />,
                    },
                  },
                }}
              />
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <DatePicker
                label="End Date"
                value={filters.dateRange?.endDate ? dayjs(filters.dateRange.endDate) : null}
                onChange={(value) => handleDateRangeChange('endDate', value ? value.toDate() : null)}
                slotProps={{
                  textField: {
                    fullWidth: true,
                    size: 'small',
                    InputProps: {
                      startAdornment: <CalendarToday sx={{ mr: 1, fontSize: 20 }} />,
                    },
                  },
                }}
              />
            </Grid>

            {/* Customer Filter */}
            {availableFilters.customers && (
              <Grid item xs={12} sm={6} md={3}>
                <Autocomplete
                  multiple
                  options={availableFilters.customers}
                  getOptionLabel={(option) => option.name}
                  value={
                    availableFilters.customers.filter(c =>
                      Array.isArray(filters.customerId)
                        ? filters.customerId.includes(c.id)
                        : filters.customerId === c.id
                    )
                  }
                  onChange={(_, value) => {
                    handleFilterChange('customerId', value.map(v => v.id))
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Customer"
                      size="small"
                      placeholder="Select customers"
                    />
                  )}
                  size="small"
                />
              </Grid>
            )}

            {/* Product Filter */}
            {availableFilters.products && (
              <Grid item xs={12} sm={6} md={3}>
                <Autocomplete
                  multiple
                  options={availableFilters.products}
                  getOptionLabel={(option) => option.name}
                  value={
                    availableFilters.products.filter(p =>
                      Array.isArray(filters.productId)
                        ? filters.productId.includes(p.id)
                        : filters.productId === p.id
                    )
                  }
                  onChange={(_, value) => {
                    handleFilterChange('productId', value.map(v => v.id))
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Product"
                      size="small"
                      placeholder="Select products"
                    />
                  )}
                  size="small"
                />
              </Grid>
            )}

            {/* Category Filter */}
            {availableFilters.categories && (
              <Grid item xs={12} sm={6} md={3}>
                <Autocomplete
                  multiple
                  options={availableFilters.categories}
                  getOptionLabel={(option) => option.name}
                  value={
                    availableFilters.categories.filter(c =>
                      Array.isArray(filters.categoryId)
                        ? filters.categoryId.includes(c.id)
                        : filters.categoryId === c.id
                    )
                  }
                  onChange={(_, value) => {
                    handleFilterChange('categoryId', value.map(v => v.id))
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Category"
                      size="small"
                      placeholder="Select categories"
                    />
                  )}
                  size="small"
                />
              </Grid>
            )}

            {/* Warehouse Filter */}
            {availableFilters.warehouses && (
              <Grid item xs={12} sm={6} md={3}>
                <Autocomplete
                  multiple
                  options={availableFilters.warehouses}
                  getOptionLabel={(option) => option.name}
                  value={
                    availableFilters.warehouses.filter(w =>
                      Array.isArray(filters.warehouseId)
                        ? filters.warehouseId.includes(w.id)
                        : filters.warehouseId === w.id
                    )
                  }
                  onChange={(_, value) => {
                    handleFilterChange('warehouseId', value.map(v => v.id))
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Warehouse"
                      size="small"
                      placeholder="Select warehouses"
                    />
                  )}
                  size="small"
                />
              </Grid>
            )}

            {/* Sales Representative Filter */}
            {availableFilters.salesReps && (
              <Grid item xs={12} sm={6} md={3}>
                <Autocomplete
                  multiple
                  options={availableFilters.salesReps}
                  getOptionLabel={(option) => option.name}
                  value={
                    availableFilters.salesReps.filter(s =>
                      Array.isArray(filters.salesRepId)
                        ? filters.salesRepId.includes(s.id)
                        : filters.salesRepId === s.id
                    )
                  }
                  onChange={(_, value) => {
                    handleFilterChange('salesRepId', value.map(v => v.id))
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Sales Representative"
                      size="small"
                      placeholder="Select sales reps"
                    />
                  )}
                  size="small"
                />
              </Grid>
            )}

            {/* Status Filter */}
            {availableFilters.statuses && (
              <Grid item xs={12} sm={6} md={3}>
                <Autocomplete
                  multiple
                  options={availableFilters.statuses}
                  getOptionLabel={(option) => option.label}
                  value={
                    availableFilters.statuses.filter(s =>
                      Array.isArray(filters.status)
                        ? filters.status.includes(s.value)
                        : filters.status === s.value
                    )
                  }
                  onChange={(_, value) => {
                    handleFilterChange('status', value.map(v => v.value))
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Status"
                      size="small"
                      placeholder="Select statuses"
                    />
                  )}
                  size="small"
                />
              </Grid>
            )}
          </Grid>
        </LocalizationProvider>
      </Collapse>
    </Paper>
  )
}
