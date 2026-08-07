/**
 * Pagination Hook
 * 
 * Custom hook for managing pagination state and logic
 */

import { useState, useCallback, useMemo } from 'react'

export interface PaginationState {
  page: number
  rowsPerPage: number
  orderBy: string
  order: 'asc' | 'desc'
  search: string
}

export interface UsePaginationOptions {
  initialPage?: number
  initialRowsPerPage?: number
  initialOrderBy?: string
  initialOrder?: 'asc' | 'desc'
  initialSearch?: string
}

export interface UsePaginationReturn {
  page: number
  rowsPerPage: number
  orderBy: string
  order: 'asc' | 'desc'
  search: string
  offset: number
  setPage: (page: number) => void
  setRowsPerPage: (rowsPerPage: number) => void
  setOrderBy: (orderBy: string) => void
  setOrder: (order: 'asc' | 'desc') => void
  setSearch: (search: string) => void
  handlePageChange: (page: number) => void
  handleRowsPerPageChange: (rowsPerPage: number) => void
  handleSortChange: (orderBy: string, order: 'asc' | 'desc') => void
  handleSearchChange: (search: string) => void
  reset: () => void
  getQueryParams: () => Record<string, any>
}

export function usePagination(
  options: UsePaginationOptions = {}
): UsePaginationReturn {
  const {
    initialPage = 0,
    initialRowsPerPage = 25,
    initialOrderBy = '',
    initialOrder = 'asc',
    initialSearch = '',
  } = options

  const [page, setPage] = useState(initialPage)
  const [rowsPerPage, setRowsPerPage] = useState(initialRowsPerPage)
  const [orderBy, setOrderBy] = useState(initialOrderBy)
  const [order, setOrder] = useState<'asc' | 'desc'>(initialOrder)
  const [search, setSearch] = useState(initialSearch)

  const offset = useMemo(() => page * rowsPerPage, [page, rowsPerPage])

  const handlePageChange = useCallback((newPage: number) => {
    setPage(newPage)
  }, [])

  const handleRowsPerPageChange = useCallback((newRowsPerPage: number) => {
    setRowsPerPage(newRowsPerPage)
    setPage(0) // Reset to first page when changing rows per page
  }, [])

  const handleSortChange = useCallback(
    (newOrderBy: string, newOrder: 'asc' | 'desc') => {
      setOrderBy(newOrderBy)
      setOrder(newOrder)
      setPage(0) // Reset to first page when sorting changes
    },
    []
  )

  const handleSearchChange = useCallback((newSearch: string) => {
    setSearch(newSearch)
    setPage(0) // Reset to first page when search changes
  }, [])

  const reset = useCallback(() => {
    setPage(initialPage)
    setRowsPerPage(initialRowsPerPage)
    setOrderBy(initialOrderBy)
    setOrder(initialOrder)
    setSearch(initialSearch)
  }, [initialPage, initialRowsPerPage, initialOrderBy, initialOrder, initialSearch])

  const getQueryParams = useCallback(() => {
    const params: Record<string, any> = {
      offset,
      limit: rowsPerPage,
    }

    if (orderBy) {
      params.orderBy = orderBy
      params.order = order
    }

    if (search) {
      params.search = search
    }

    return params
  }, [offset, rowsPerPage, orderBy, order, search])

  return {
    page,
    rowsPerPage,
    orderBy,
    order,
    search,
    offset,
    setPage,
    setRowsPerPage,
    setOrderBy,
    setOrder,
    setSearch,
    handlePageChange,
    handleRowsPerPageChange,
    handleSortChange,
    handleSearchChange,
    reset,
    getQueryParams,
  }
}

/**
 * Client-side pagination hook for in-memory data
 */

export interface UseClientPaginationOptions<T> {
  data: T[]
  initialRowsPerPage?: number
  filterFn?: (item: T, search: string) => boolean
  sortFn?: (a: T, b: T, orderBy: string, order: 'asc' | 'desc') => number
}

export function useClientPagination<T>({
  data,
  initialRowsPerPage = 25,
  filterFn,
  sortFn,
}: UseClientPaginationOptions<T>) {
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(initialRowsPerPage)
  const [orderBy, setOrderBy] = useState('')
  const [order, setOrder] = useState<'asc' | 'desc'>('asc')
  const [search, setSearch] = useState('')

  // Filter data
  const filteredData = useMemo(() => {
    if (!search || !filterFn) return data
    return data.filter((item) => filterFn(item, search))
  }, [data, search, filterFn])

  // Sort data
  const sortedData = useMemo(() => {
    if (!orderBy || !sortFn) return filteredData
    return [...filteredData].sort((a, b) => sortFn(a, b, orderBy, order))
  }, [filteredData, orderBy, order, sortFn])

  // Paginate data
  const paginatedData = useMemo(() => {
    const start = page * rowsPerPage
    const end = start + rowsPerPage
    return sortedData.slice(start, end)
  }, [sortedData, page, rowsPerPage])

  const handlePageChange = useCallback((newPage: number) => {
    setPage(newPage)
  }, [])

  const handleRowsPerPageChange = useCallback((newRowsPerPage: number) => {
    setRowsPerPage(newRowsPerPage)
    setPage(0)
  }, [])

  const handleSortChange = useCallback(
    (newOrderBy: string, newOrder: 'asc' | 'desc') => {
      setOrderBy(newOrderBy)
      setOrder(newOrder)
    },
    []
  )

  const handleSearchChange = useCallback((newSearch: string) => {
    setSearch(newSearch)
    setPage(0)
  }, [])

  return {
    data: paginatedData,
    totalCount: sortedData.length,
    page,
    rowsPerPage,
    orderBy,
    order,
    search,
    handlePageChange,
    handleRowsPerPageChange,
    handleSortChange,
    handleSearchChange,
  }
}
