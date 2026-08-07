/**
 * Data Table with Pagination Component
 * 
 * Optimized data table with server-side pagination, sorting, and filtering
 * to handle large datasets efficiently.
 */

'use client'

import React, { useState, useCallback, useMemo } from 'react'
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  TableSortLabel,
  Paper,
  TextField,
  InputAdornment,
  CircularProgress,
  Typography,
} from '@mui/material'
import { Search as SearchIcon } from '@mui/icons-material'
import { debounce } from '@/lib/utils/performance'

export interface Column<T> {
  id: keyof T | string
  label: string
  minWidth?: number
  align?: 'left' | 'right' | 'center'
  format?: (value: any, row: T) => React.ReactNode
  sortable?: boolean
  searchable?: boolean
}

interface DataTableWithPaginationProps<T> {
  columns: Column<T>[]
  data: T[]
  totalCount: number
  loading?: boolean
  page: number
  rowsPerPage: number
  onPageChange: (page: number) => void
  onRowsPerPageChange: (rowsPerPage: number) => void
  onSortChange?: (orderBy: string, order: 'asc' | 'desc') => void
  onSearchChange?: (search: string) => void
  searchPlaceholder?: string
  emptyMessage?: string
  rowKey: keyof T
  onRowClick?: (row: T) => void
}

export function DataTableWithPagination<T extends Record<string, any>>({
  columns,
  data,
  totalCount,
  loading = false,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  onSortChange,
  onSearchChange,
  searchPlaceholder = 'Search...',
  emptyMessage = 'No data available',
  rowKey,
  onRowClick,
}: DataTableWithPaginationProps<T>) {
  const [orderBy, setOrderBy] = useState<string>('')
  const [order, setOrder] = useState<'asc' | 'desc'>('asc')
  const [searchTerm, setSearchTerm] = useState('')

  // Debounced search handler
  const debouncedSearch = useMemo(
    () =>
      debounce((value: string) => {
        onSearchChange?.(value)
      }, 500),
    [onSearchChange]
  )

  const handleSearchChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value
      setSearchTerm(value)
      debouncedSearch(value)
    },
    [debouncedSearch]
  )

  const handleSort = useCallback(
    (columnId: string) => {
      const isAsc = orderBy === columnId && order === 'asc'
      const newOrder = isAsc ? 'desc' : 'asc'
      setOrder(newOrder)
      setOrderBy(columnId)
      onSortChange?.(columnId, newOrder)
    },
    [orderBy, order, onSortChange]
  )

  const handleChangePage = useCallback(
    (_event: unknown, newPage: number) => {
      onPageChange(newPage)
    },
    [onPageChange]
  )

  const handleChangeRowsPerPage = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onRowsPerPageChange(parseInt(event.target.value, 10))
      onPageChange(0)
    },
    [onPageChange, onRowsPerPageChange]
  )

  const handleRowClick = useCallback(
    (row: T) => {
      onRowClick?.(row)
    },
    [onRowClick]
  )

  return (
    <Box>
      {onSearchChange && (
        <Box sx={{ mb: 2 }}>
          <TextField
            fullWidth
            placeholder={searchPlaceholder}
            value={searchTerm}
            onChange={handleSearchChange}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
          />
        </Box>
      )}

      <Paper sx={{ width: '100%', overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 600 }}>
          <Table stickyHeader>
            <TableHead>
              <TableRow>
                {columns.map((column) => (
                  <TableCell
                    key={String(column.id)}
                    align={column.align}
                    style={{ minWidth: column.minWidth }}
                  >
                    {column.sortable !== false && onSortChange ? (
                      <TableSortLabel
                        active={orderBy === column.id}
                        direction={orderBy === column.id ? order : 'asc'}
                        onClick={() => handleSort(String(column.id))}
                      >
                        {column.label}
                      </TableSortLabel>
                    ) : (
                      column.label
                    )}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columns.length} align="center">
                    <Box sx={{ py: 4 }}>
                      <CircularProgress />
                    </Box>
                  </TableCell>
                </TableRow>
              ) : data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} align="center">
                    <Box sx={{ py: 4 }}>
                      <Typography color="text.secondary">
                        {emptyMessage}
                      </Typography>
                    </Box>
                  </TableCell>
                </TableRow>
              ) : (
                data.map((row) => (
                  <TableRow
                    hover
                    key={String(row[rowKey])}
                    onClick={() => handleRowClick(row)}
                    sx={{
                      cursor: onRowClick ? 'pointer' : 'default',
                    }}
                  >
                    {columns.map((column) => {
                      const value = row[column.id as keyof T]
                      return (
                        <TableCell key={String(column.id)} align={column.align}>
                          {column.format ? column.format(value, row) : value}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          rowsPerPageOptions={[10, 25, 50, 100]}
          component="div"
          count={totalCount}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
        />
      </Paper>
    </Box>
  )
}
