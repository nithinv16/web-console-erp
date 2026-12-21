'use client'

/**
 * Financial Analytics Dashboard
 * 
 * Displays comprehensive financial analytics including:
 * - Profitability by product
 * - Profitability by customer
 * - Expense analysis
 * - Budget vs actual comparison
 * - Financial ratio calculations
 * 
 * Requirements: 11.4, 11.5
 */

import { useState, useEffect } from 'react'
import {
  Box,
  Container,
  Grid,
  Paper,
  Typography,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tab,
  CircularProgress,
  Alert,
  Chip,
  LinearProgress,
} from '@mui/material'
import {
  TrendingUp,
  TrendingDown,
  AccountBalance,
  Assessment,
  PieChart,
  ShowChart,
} from '@mui/icons-material'
import { BarChart, Bar, LineChart, Line, PieChart as RechartsPie, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { createClient } from '@/lib/supabase'
import { FinancialAnalyticsService } from '@/lib/services/financial-analytics'
import type {
  ProductProfitability,
  CustomerProfitability,
  ExpenseAnalysis,
  BudgetComparison,
  FinancialRatios,
} from '@/lib/services/financial-analytics'

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D']

export default function FinancialAnalyticsDashboard() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState(0)

  // State for analytics data
  const [productProfitability, setProductProfitability] = useState<ProductProfitability[]>([])
  const [customerProfitability, setCustomerProfitability] = useState<CustomerProfitability[]>([])
  const [expenseAnalysis, setExpenseAnalysis] = useState<ExpenseAnalysis | null>(null)
  const [budgetComparison, setBudgetComparison] = useState<BudgetComparison[]>([])
  const [financialRatios, setFinancialRatios] = useState<FinancialRatios | null>(null)

  // Date filters
  const [startDate, setStartDate] = useState(() => {
    const date = new Date()
    date.setMonth(date.getMonth() - 3)
    return date.toISOString().split('T')[0]
  })
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0])

  useEffect(() => {
    if (sellerId) {
      loadAnalytics()
    }
  }, [user, startDate, endDate])

  const loadAnalytics = async () => {
    if (!sellerId) return

    setLoading(true)
    setError(null)

    try {
      const supabase = createClient()
      const service = new FinancialAnalyticsService(supabase)

      // Load all analytics data
      const [products, customers, expenses, budgets, ratios] = await Promise.all([
        service.getProductProfitability(sellerId, startDate, endDate, 10),
        service.getCustomerProfitability(sellerId, startDate, endDate, 10),
        service.getExpenseAnalysis(sellerId, startDate, endDate),
        service.getBudgetComparison(sellerId, new Date().getFullYear()),
        service.getFinancialRatios(sellerId, endDate),
      ])

      setProductProfitability(products)
      setCustomerProfitability(customers)
      setExpenseAnalysis(expenses)
      setBudgetComparison(budgets)
      setFinancialRatios(ratios)
    } catch (err: any) {
      console.error('Error loading financial analytics:', err)
      setError(err.message || 'Failed to load financial analytics')
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value)
  }

  const formatPercentage = (value: number) => {
    return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  if (error) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Alert severity="error">{error}</Alert>
      </Container>
    )
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Typography variant="h4" gutterBottom>
        Financial Analytics Dashboard
      </Typography>

      {/* Financial Ratios Summary Cards */}
      {financialRatios && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <TrendingUp color="primary" sx={{ mr: 1 }} />
                  <Typography variant="subtitle2" color="text.secondary">
                    Gross Profit Margin
                  </Typography>
                </Box>
                <Typography variant="h4">
                  {financialRatios.profitability.gross_profit_margin.toFixed(1)}%
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <Assessment color="success" sx={{ mr: 1 }} />
                  <Typography variant="subtitle2" color="text.secondary">
                    Net Profit Margin
                  </Typography>
                </Box>
                <Typography variant="h4">
                  {financialRatios.profitability.net_profit_margin.toFixed(1)}%
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <AccountBalance color="info" sx={{ mr: 1 }} />
                  <Typography variant="subtitle2" color="text.secondary">
                    Current Ratio
                  </Typography>
                </Box>
                <Typography variant="h4">
                  {financialRatios.liquidity.current_ratio.toFixed(2)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <ShowChart color="warning" sx={{ mr: 1 }} />
                  <Typography variant="subtitle2" color="text.secondary">
                    ROE
                  </Typography>
                </Box>
                <Typography variant="h4">
                  {financialRatios.profitability.return_on_equity.toFixed(1)}%
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Tabs for different analytics views */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={activeTab} onChange={(_, newValue) => setActiveTab(newValue)}>
          <Tab label="Product Profitability" />
          <Tab label="Customer Profitability" />
          <Tab label="Expense Analysis" />
          <Tab label="Budget vs Actual" />
          <Tab label="Financial Ratios" />
        </Tabs>
      </Paper>

      {/* Product Profitability Tab */}
      {activeTab === 0 && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Top Products by Profitability
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={productProfitability.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="product_name" angle={-45} textAnchor="end" height={100} />
                  <YAxis />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Legend />
                  <Bar dataKey="revenue" fill="#0088FE" name="Revenue" />
                  <Bar dataKey="gross_profit" fill="#00C49F" name="Gross Profit" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Profit Margin Distribution
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <RechartsPie>
                  <Pie
                    data={productProfitability.slice(0, 5)}
                    dataKey="gross_profit"
                    nameKey="product_name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {productProfitability.slice(0, 5).map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                </RechartsPie>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12}>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell>SKU</TableCell>
                    <TableCell align="right">Revenue</TableCell>
                    <TableCell align="right">Cost</TableCell>
                    <TableCell align="right">Gross Profit</TableCell>
                    <TableCell align="right">Margin %</TableCell>
                    <TableCell align="right">Units Sold</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {productProfitability.map((product) => (
                    <TableRow key={product.product_id}>
                      <TableCell>{product.product_name}</TableCell>
                      <TableCell>{product.sku}</TableCell>
                      <TableCell align="right">{formatCurrency(product.revenue)}</TableCell>
                      <TableCell align="right">{formatCurrency(product.cost)}</TableCell>
                      <TableCell align="right">{formatCurrency(product.gross_profit)}</TableCell>
                      <TableCell align="right">
                        <Chip
                          label={`${product.gross_margin_percentage}%`}
                          color={product.gross_margin_percentage > 30 ? 'success' : 'warning'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">{product.units_sold}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>
        </Grid>
      )}

      {/* Customer Profitability Tab */}
      {activeTab === 1 && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Top Customers by Profitability
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={customerProfitability.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="customer_name" angle={-45} textAnchor="end" height={100} />
                  <YAxis />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Legend />
                  <Bar dataKey="revenue" fill="#8884D8" name="Revenue" />
                  <Bar dataKey="gross_profit" fill="#82CA9D" name="Gross Profit" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Customer Value Distribution
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <RechartsPie>
                  <Pie
                    data={customerProfitability.slice(0, 5)}
                    dataKey="lifetime_value"
                    nameKey="customer_name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {customerProfitability.slice(0, 5).map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                </RechartsPie>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12}>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Customer</TableCell>
                    <TableCell align="right">Revenue</TableCell>
                    <TableCell align="right">Cost</TableCell>
                    <TableCell align="right">Gross Profit</TableCell>
                    <TableCell align="right">Margin %</TableCell>
                    <TableCell align="right">Orders</TableCell>
                    <TableCell align="right">Avg Order Value</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {customerProfitability.map((customer) => (
                    <TableRow key={customer.customer_id}>
                      <TableCell>{customer.customer_name}</TableCell>
                      <TableCell align="right">{formatCurrency(customer.revenue)}</TableCell>
                      <TableCell align="right">{formatCurrency(customer.cost)}</TableCell>
                      <TableCell align="right">{formatCurrency(customer.gross_profit)}</TableCell>
                      <TableCell align="right">
                        <Chip
                          label={`${customer.gross_margin_percentage}%`}
                          color={customer.gross_margin_percentage > 25 ? 'success' : 'warning'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">{customer.order_count}</TableCell>
                      <TableCell align="right">{formatCurrency(customer.average_order_value)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>
        </Grid>
      )}

      {/* Expense Analysis Tab */}
      {activeTab === 2 && expenseAnalysis && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Expense by Category
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <RechartsPie>
                  <Pie
                    data={expenseAnalysis.categories}
                    dataKey="total_amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={(entry) => `${entry.category}: ${entry.percentage_of_total.toFixed(1)}%`}
                  >
                    {expenseAnalysis.categories.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                </RechartsPie>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Expense Trend
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={expenseAnalysis.trend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Legend />
                  <Line type="monotone" dataKey="amount" stroke="#FF8042" name="Expenses" />
                </LineChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Category</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell align="right">% of Total</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {expenseAnalysis.categories.map((category) => (
                    <TableRow key={category.category}>
                      <TableCell>{category.category}</TableCell>
                      <TableCell align="right">{formatCurrency(category.total_amount)}</TableCell>
                      <TableCell align="right">{category.percentage_of_total.toFixed(1)}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Top 10 Expenses
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Account</TableCell>
                      <TableCell align="right">Amount</TableCell>
                      <TableCell align="right">%</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {expenseAnalysis.top_expenses.map((expense, index) => (
                      <TableRow key={index}>
                        <TableCell>{expense.account_name}</TableCell>
                        <TableCell align="right">{formatCurrency(expense.amount)}</TableCell>
                        <TableCell align="right">{expense.percentage.toFixed(1)}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </Grid>
        </Grid>
      )}

      {/* Budget vs Actual Tab */}
      {activeTab === 3 && (
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Budget vs Actual Comparison
              </Typography>
              {budgetComparison.length === 0 ? (
                <Alert severity="info">No budget data available for the current fiscal year.</Alert>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={budgetComparison.slice(0, 10)}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="account_name" angle={-45} textAnchor="end" height={100} />
                      <YAxis />
                      <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                      <Legend />
                      <Bar dataKey="budgeted_amount" fill="#8884D8" name="Budgeted" />
                      <Bar dataKey="actual_amount" fill="#82CA9D" name="Actual" />
                    </BarChart>
                  </ResponsiveContainer>

                  <TableContainer sx={{ mt: 3 }}>
                    <Table>
                      <TableHead>
                        <TableRow>
                          <TableCell>Account</TableCell>
                          <TableCell align="right">Budgeted</TableCell>
                          <TableCell align="right">Actual</TableCell>
                          <TableCell align="right">Variance</TableCell>
                          <TableCell align="right">Variance %</TableCell>
                          <TableCell>Status</TableCell>
                          <TableCell>Progress</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {budgetComparison.map((budget) => (
                          <TableRow key={budget.account_id}>
                            <TableCell>{budget.account_name}</TableCell>
                            <TableCell align="right">{formatCurrency(budget.budgeted_amount)}</TableCell>
                            <TableCell align="right">{formatCurrency(budget.actual_amount)}</TableCell>
                            <TableCell align="right">
                              <Typography
                                color={budget.variance > 0 ? 'error' : 'success'}
                              >
                                {formatCurrency(Math.abs(budget.variance))}
                              </Typography>
                            </TableCell>
                            <TableCell align="right">
                              <Chip
                                label={formatPercentage(budget.variance_percentage)}
                                color={
                                  budget.status === 'on_track'
                                    ? 'success'
                                    : budget.status === 'over'
                                    ? 'error'
                                    : 'warning'
                                }
                                size="small"
                              />
                            </TableCell>
                            <TableCell>
                              <Chip
                                label={budget.status.replace('_', ' ').toUpperCase()}
                                color={
                                  budget.status === 'on_track'
                                    ? 'success'
                                    : budget.status === 'over'
                                    ? 'error'
                                    : 'info'
                                }
                                size="small"
                              />
                            </TableCell>
                            <TableCell>
                              <Box sx={{ width: '100%', mr: 1 }}>
                                <LinearProgress
                                  variant="determinate"
                                  value={Math.min(
                                    (budget.actual_amount / budget.budgeted_amount) * 100,
                                    100
                                  )}
                                  color={
                                    budget.status === 'on_track'
                                      ? 'success'
                                      : budget.status === 'over'
                                      ? 'error'
                                      : 'warning'
                                  }
                                />
                              </Box>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </>
              )}
            </Paper>
          </Grid>
        </Grid>
      )}

      {/* Financial Ratios Tab */}
      {activeTab === 4 && financialRatios && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Profitability Ratios
              </Typography>
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell>Gross Profit Margin</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={`${financialRatios.profitability.gross_profit_margin}%`}
                        color="primary"
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Net Profit Margin</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={`${financialRatios.profitability.net_profit_margin}%`}
                        color="primary"
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Return on Assets (ROA)</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={`${financialRatios.profitability.return_on_assets}%`}
                        color="primary"
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Return on Equity (ROE)</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={`${financialRatios.profitability.return_on_equity}%`}
                        color="primary"
                      />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Liquidity Ratios
              </Typography>
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell>Current Ratio</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.liquidity.current_ratio.toFixed(2)}
                        color={financialRatios.liquidity.current_ratio >= 1.5 ? 'success' : 'warning'}
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Quick Ratio</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.liquidity.quick_ratio.toFixed(2)}
                        color={financialRatios.liquidity.quick_ratio >= 1.0 ? 'success' : 'warning'}
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Cash Ratio</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.liquidity.cash_ratio.toFixed(2)}
                        color={financialRatios.liquidity.cash_ratio >= 0.5 ? 'success' : 'warning'}
                      />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Efficiency Ratios
              </Typography>
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell>Asset Turnover</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.efficiency.asset_turnover.toFixed(2)}
                        color="info"
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Inventory Turnover</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.efficiency.inventory_turnover.toFixed(2)}
                        color="info"
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Receivables Turnover</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.efficiency.receivables_turnover.toFixed(2)}
                        color="info"
                      />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Leverage Ratios
              </Typography>
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell>Debt to Equity</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.leverage.debt_to_equity.toFixed(2)}
                        color={financialRatios.leverage.debt_to_equity <= 2.0 ? 'success' : 'warning'}
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Debt to Assets</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.leverage.debt_to_assets.toFixed(2)}
                        color={financialRatios.leverage.debt_to_assets <= 0.6 ? 'success' : 'warning'}
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Equity Multiplier</TableCell>
                    <TableCell align="right">
                      <Chip
                        label={financialRatios.leverage.equity_multiplier.toFixed(2)}
                        color="secondary"
                      />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Paper>
          </Grid>
        </Grid>
      )}
    </Container>
  )
}
