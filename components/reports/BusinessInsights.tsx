'use client'

/**
 * Business Intelligence Insights Component
 * 
 * Displays actionable business insights:
 * - Top customers by revenue
 * - Slow-moving products
 * - Category profitability analysis
 * 
 * Requirements: 16.9
 */

import { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  Button,
} from '@mui/material'
import {
  TrendingUp,
  TrendingDown,
  People,
  Inventory,
  Category,
  Refresh,
} from '@mui/icons-material'

interface TopCustomer {
  customerId: string
  customerName: string
  totalRevenue: number
  orderCount: number
  averageOrderValue: number
  lastOrderDate: Date
  profitMargin: number
  growthRate: number
  segment: 'platinum' | 'gold' | 'silver' | 'bronze'
}

interface SlowMovingProduct {
  productId: string
  productName: string
  category: string
  currentStock: number
  stockValue: number
  lastSaleDate: Date | null
  daysSinceLastSale: number
  turnoverRate: number
  recommendedAction: 'discount' | 'bundle' | 'clearance' | 'discontinue'
}

interface CategoryProfitability {
  categoryId: string
  categoryName: string
  totalRevenue: number
  totalCost: number
  grossProfit: number
  profitMargin: number
  productCount: number
  salesVolume: number
  averagePrice: number
  trend: 'increasing' | 'stable' | 'decreasing'
}

interface BusinessInsightsProps {
  companyId: string
  startDate?: Date
  endDate?: Date
}

export default function BusinessInsights({
  companyId,
  startDate,
  endDate,
}: BusinessInsightsProps) {
  const [activeTab, setActiveTab] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [topCustomers, setTopCustomers] = useState<TopCustomer[]>([])
  const [slowMovingProducts, setSlowMovingProducts] = useState<SlowMovingProduct[]>([])
  const [categoryProfitability, setCategoryProfitability] = useState<CategoryProfitability[]>([])

  const fetchInsights = async () => {
    setLoading(true)
    setError(null)

    try {
      const params = new URLSearchParams({
        companyId,
        ...(startDate && { startDate: startDate.toISOString() }),
        ...(endDate && { endDate: endDate.toISOString() }),
      })

      const response = await fetch(`/api/reports/insights?${params}`)
      const result = await response.json()

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to fetch insights')
      }

      setTopCustomers(result.data.topCustomers || [])
      setSlowMovingProducts(result.data.slowMovingProducts || [])
      setCategoryProfitability(result.data.categoryProfitability || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchInsights()
  }, [companyId, startDate, endDate])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const formatPercentage = (value: number) => {
    return `${value.toFixed(1)}%`
  }

  const getSegmentColor = (segment: string) => {
    switch (segment) {
      case 'platinum': return 'primary'
      case 'gold': return 'warning'
      case 'silver': return 'info'
      case 'bronze': return 'default'
      default: return 'default'
    }
  }

  const getActionColor = (action: string) => {
    switch (action) {
      case 'discount': return 'info'
      case 'bundle': return 'warning'
      case 'clearance': return 'error'
      case 'discontinue': return 'error'
      default: return 'default'
    }
  }

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'increasing': return <TrendingUp color="success" />
      case 'decreasing': return <TrendingDown color="error" />
      default: return null
    }
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={400}>
        <CircularProgress />
      </Box>
    )
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {error}
      </Alert>
    )
  }

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h5">Business Intelligence Insights</Typography>
        <Button
          startIcon={<Refresh />}
          onClick={fetchInsights}
          variant="outlined"
        >
          Refresh
        </Button>
      </Box>

      <Tabs value={activeTab} onChange={(_, newValue) => setActiveTab(newValue)} sx={{ mb: 3 }}>
        <Tab icon={<People />} label="Top Customers" />
        <Tab icon={<Inventory />} label="Slow-Moving Products" />
        <Tab icon={<Category />} label="Category Profitability" />
      </Tabs>

      {/* Top Customers Tab */}
      {activeTab === 0 && (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Top Customers by Revenue
            </Typography>
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Customer</TableCell>
                    <TableCell>Segment</TableCell>
                    <TableCell align="right">Revenue</TableCell>
                    <TableCell align="right">Orders</TableCell>
                    <TableCell align="right">Avg Order</TableCell>
                    <TableCell align="right">Margin</TableCell>
                    <TableCell align="right">Growth</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {topCustomers.map((customer) => (
                    <TableRow key={customer.customerId}>
                      <TableCell>{customer.customerName}</TableCell>
                      <TableCell>
                        <Chip
                          label={customer.segment.toUpperCase()}
                          color={getSegmentColor(customer.segment) as any}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        {formatCurrency(customer.totalRevenue)}
                      </TableCell>
                      <TableCell align="right">{customer.orderCount}</TableCell>
                      <TableCell align="right">
                        {formatCurrency(customer.averageOrderValue)}
                      </TableCell>
                      <TableCell align="right">
                        {formatPercentage(customer.profitMargin)}
                      </TableCell>
                      <TableCell align="right">
                        <Box display="flex" alignItems="center" justifyContent="flex-end">
                          {customer.growthRate > 0 ? (
                            <TrendingUp color="success" fontSize="small" />
                          ) : (
                            <TrendingDown color="error" fontSize="small" />
                          )}
                          <Typography variant="body2" ml={0.5}>
                            {formatPercentage(Math.abs(customer.growthRate))}
                          </Typography>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* Slow-Moving Products Tab */}
      {activeTab === 1 && (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Slow-Moving Products
            </Typography>
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell>Category</TableCell>
                    <TableCell align="right">Stock</TableCell>
                    <TableCell align="right">Value</TableCell>
                    <TableCell align="right">Days Since Sale</TableCell>
                    <TableCell align="right">Turnover</TableCell>
                    <TableCell>Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {slowMovingProducts.map((product) => (
                    <TableRow key={product.productId}>
                      <TableCell>{product.productName}</TableCell>
                      <TableCell>{product.category}</TableCell>
                      <TableCell align="right">{product.currentStock}</TableCell>
                      <TableCell align="right">
                        {formatCurrency(product.stockValue)}
                      </TableCell>
                      <TableCell align="right">{product.daysSinceLastSale}</TableCell>
                      <TableCell align="right">
                        {product.turnoverRate.toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={product.recommendedAction.toUpperCase()}
                          color={getActionColor(product.recommendedAction) as any}
                          size="small"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* Category Profitability Tab */}
      {activeTab === 2 && (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Profitability by Category
            </Typography>
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Category</TableCell>
                    <TableCell align="right">Revenue</TableCell>
                    <TableCell align="right">Cost</TableCell>
                    <TableCell align="right">Profit</TableCell>
                    <TableCell align="right">Margin</TableCell>
                    <TableCell align="right">Products</TableCell>
                    <TableCell align="right">Volume</TableCell>
                    <TableCell>Trend</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {categoryProfitability.map((category) => (
                    <TableRow key={category.categoryId}>
                      <TableCell>{category.categoryName}</TableCell>
                      <TableCell align="right">
                        {formatCurrency(category.totalRevenue)}
                      </TableCell>
                      <TableCell align="right">
                        {formatCurrency(category.totalCost)}
                      </TableCell>
                      <TableCell align="right">
                        {formatCurrency(category.grossProfit)}
                      </TableCell>
                      <TableCell align="right">
                        {formatPercentage(category.profitMargin)}
                      </TableCell>
                      <TableCell align="right">{category.productCount}</TableCell>
                      <TableCell align="right">{category.salesVolume}</TableCell>
                      <TableCell>
                        <Box display="flex" alignItems="center">
                          {getTrendIcon(category.trend)}
                          <Typography variant="body2" ml={0.5}>
                            {category.trend}
                          </Typography>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}
    </Box>
  )
}
