// @ts-nocheck
'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@mui/material'
import {
  TrendingUp,
  TrendingDown,
  Inventory,
  AttachMoney,
  Warning,
  Assessment,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { InventoryService } from '@/lib/services/inventory'
import { ProductService } from '@/lib/services/product'
import { WarehouseService } from '@/lib/services/warehouse'
import { createClient } from '@/lib/supabase'
import { formatCurrency, formatNumber } from '@/lib/utils/formatting'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'

interface InventoryKPIs {
  totalValue: number
  totalQuantity: number
  lowStockItems: number
  outOfStockItems: number
  inventoryTurnover: number
  daysOfInventory: number
}

interface StockMovement {
  date: string
  inbound: number
  outbound: number
  net: number
}

interface ABCAnalysisItem {
  category: string
  count: number
  value: number
  percentage: number
}

interface TopProduct {
  id: string
  name: string
  sku: string
  quantity: number
  value: number
  turnover: number
}

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`inventory-tabpanel-${index}`}
      aria-labelledby={`inventory-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8']

export default function InventoryDashboardPage() {
  const { user, loading: authLoading } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tabValue, setTabValue] = useState(0)
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>('all')

  // Data states
  const [kpis, setKpis] = useState<InventoryKPIs | null>(null)
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([])
  const [abcAnalysis, setAbcAnalysis] = useState<ABCAnalysisItem[]>([])
  const [topProducts, setTopProducts] = useState<TopProduct[]>([])
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [lowStockProducts, setLowStockProducts] = useState<any[]>([])

  const supabase = createClient()
  const inventoryService = new InventoryService(supabase)
  const productService = new ProductService(supabase)
  const warehouseService = new WarehouseService()

  // Get company ID - fallback to user ID if company_id is not set
  const getCompanyId = () => user?.company_id || user?.id

  useEffect(() => {
    // Wait for auth to be ready
    if (authLoading) {
      return
    }

    const companyId = getCompanyId()
    if (!companyId) {
      setLoading(false)
      setError('No company ID available. Please ensure you are logged in with a valid account.')
      return
    }

    loadDashboardData()
  }, [authLoading, user?.id, user?.company_id, selectedWarehouse])

  const loadDashboardData = async () => {
    const companyId = getCompanyId()
    if (!companyId) return

    try {
      setLoading(true)
      setError(null)

      // Load warehouses
      const warehousesData = await warehouseService.getByCompany(companyId)
      setWarehouses(warehousesData)

      // Load KPIs
      await loadKPIs()

      // Load stock movements
      await loadStockMovements()

      // Load ABC analysis
      await loadABCAnalysis()

      // Load top products
      await loadTopProducts()

      // Load low stock products
      await loadLowStockProducts()
    } catch (err: any) {
      console.error('Error loading dashboard data:', err)
      setError(err.message || 'Failed to load dashboard data')
    } finally {
      setLoading(false)
    }
  }

  const loadKPIs = async () => {
    const companyId = getCompanyId()
    if (!companyId) return

    const warehouseId = selectedWarehouse === 'all' ? undefined : selectedWarehouse

    // Get inventory valuation
    const valuation = await inventoryService.getInventoryValuation(
      companyId,
      warehouseId
    )

    // Get low stock products
    const lowStock = await productService.getLowStockProducts(companyId)

    // Get out of stock items
    const { data: outOfStock } = await supabase
      .from('current_inventory')
      .select('product_id')
      .eq('company_id', companyId)
      .eq('quantity', 0)

    // Calculate inventory turnover (simplified - last 30 days)
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const { data: outboundTransactions } = await supabase
      .from('inventory_transactions')
      .select('quantity, unit_cost')
      .eq('company_id', companyId)
      .eq('transaction_type', 'out')
      .gte('created_at', thirtyDaysAgo.toISOString())

    const costOfGoodsSold = (outboundTransactions || []).reduce(
      (sum, t) => sum + (t.quantity * (t.unit_cost || 0)),
      0
    )

    const inventoryTurnover = valuation.total_value > 0
      ? (costOfGoodsSold / valuation.total_value) * 12 // Annualized
      : 0

    const daysOfInventory = inventoryTurnover > 0 ? 365 / inventoryTurnover : 0

    setKpis({
      totalValue: valuation.total_value,
      totalQuantity: valuation.total_quantity,
      lowStockItems: lowStock.length,
      outOfStockItems: outOfStock?.length || 0,
      inventoryTurnover,
      daysOfInventory,
    })
  }

  const loadStockMovements = async () => {
    const companyId = getCompanyId()
    if (!companyId) return

    const last30Days = Array.from({ length: 30 }, (_, i) => {
      const date = new Date()
      date.setDate(date.getDate() - (29 - i))
      return date.toISOString().split('T')[0]
    })

    const movements: StockMovement[] = []

    for (const date of last30Days) {
      const nextDate = new Date(date)
      nextDate.setDate(nextDate.getDate() + 1)

      let query = supabase
        .from('inventory_transactions')
        .select('transaction_type, quantity')
        .eq('company_id', companyId)
        .gte('created_at', date)
        .lt('created_at', nextDate.toISOString().split('T')[0])

      if (selectedWarehouse !== 'all') {
        query = query.eq('warehouse_id', selectedWarehouse)
      }

      const { data } = await query

      const inbound = (data || [])
        .filter(t => t.transaction_type === 'in')
        .reduce((sum, t) => sum + t.quantity, 0)

      const outbound = (data || [])
        .filter(t => t.transaction_type === 'out')
        .reduce((sum, t) => sum + t.quantity, 0)

      movements.push({
        date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        inbound,
        outbound,
        net: inbound - outbound,
      })
    }

    setStockMovements(movements)
  }

  const loadABCAnalysis = async () => {
    const companyId = getCompanyId()
    if (!companyId) return

    // Get all products with their inventory value
    let query = supabase
      .from('current_inventory')
      .select(`
        quantity,
        average_cost,
        product:erp_products(id, name, sku)
      `)
      .eq('company_id', companyId)

    if (selectedWarehouse !== 'all') {
      query = query.eq('warehouse_id', selectedWarehouse)
    }

    const { data } = await query

    const productValues = (data || []).map((item: any) => ({
      id: item.product?.id,
      name: item.product?.name,
      value: item.quantity * item.average_cost,
    }))

    // Sort by value descending
    productValues.sort((a, b) => b.value - a.value)

    const totalValue = productValues.reduce((sum, p) => sum + p.value, 0)
    let cumulativeValue = 0
    let aCount = 0
    let bCount = 0
    let cCount = 0
    let aValue = 0
    let bValue = 0
    let cValue = 0

    productValues.forEach(product => {
      cumulativeValue += product.value
      const percentage = (cumulativeValue / totalValue) * 100

      if (percentage <= 80) {
        aCount++
        aValue += product.value
      } else if (percentage <= 95) {
        bCount++
        bValue += product.value
      } else {
        cCount++
        cValue += product.value
      }
    })

    setAbcAnalysis([
      {
        category: 'A',
        count: aCount,
        value: aValue,
        percentage: (aValue / totalValue) * 100,
      },
      {
        category: 'B',
        count: bCount,
        value: bValue,
        percentage: (bValue / totalValue) * 100,
      },
      {
        category: 'C',
        count: cCount,
        value: cValue,
        percentage: (cValue / totalValue) * 100,
      },
    ])
  }

  const loadTopProducts = async () => {
    const companyId = getCompanyId()
    if (!companyId) return

    // Get products with highest inventory value
    let query = supabase
      .from('current_inventory')
      .select(`
        quantity,
        average_cost,
        product:erp_products(id, name, sku)
      `)
      .eq('company_id', companyId)
      .order('quantity', { ascending: false })
      .limit(10)

    if (selectedWarehouse !== 'all') {
      query = query.eq('warehouse_id', selectedWarehouse)
    }

    const { data } = await query

    // Calculate turnover for each product (last 30 days)
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const productsWithTurnover = await Promise.all(
      (data || []).map(async (item: any) => {
        const { data: transactions } = await supabase
          .from('inventory_transactions')
          .select('quantity')
          .eq('company_id', companyId)
          .eq('product_id', item.product?.id)
          .eq('transaction_type', 'out')
          .gte('created_at', thirtyDaysAgo.toISOString())

        const soldQuantity = (transactions || []).reduce(
          (sum, t) => sum + t.quantity,
          0
        )

        const turnover = item.quantity > 0 ? soldQuantity / item.quantity : 0

        return {
          id: item.product?.id,
          name: item.product?.name || 'Unknown',
          sku: item.product?.sku || '',
          quantity: item.quantity,
          value: item.quantity * item.average_cost,
          turnover,
        }
      })
    )

    setTopProducts(productsWithTurnover)
  }

  const loadLowStockProducts = async () => {
    const companyId = getCompanyId()
    if (!companyId) return

    const products = await productService.getLowStockProducts(companyId)
    setLowStockProducts(products.slice(0, 10))
  }

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue)
  }

  if (authLoading || loading) {
    return (
      <div className="erp-container" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        <CircularProgress size={60} thickness={4} sx={{ color: 'var(--erp-primary)' }} />
        <Typography sx={{ mt: 3, fontWeight: 500, letterSpacing: 1 }} className="animate-pulse">
          INITIALIZING DASHBOARD...
        </Typography>
      </div>
    )
  }

  if (error) {
    return (
      <div className="erp-container" style={{ padding: '2rem' }}>
        <div className="erp-glass-card" style={{ padding: '2rem', borderColor: 'var(--erp-error)' }}>
          <Alert severity="error" variant="outlined" sx={{ color: 'var(--erp-error)', borderColor: 'var(--erp-error)' }}>{error}</Alert>
        </div>
      </div>
    )
  }

  return (
    <div className="erp-container">
      <Box p={{ xs: 2, md: 4 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={4} flexDirection={{ xs: 'column', md: 'row' }} gap={2}>
          <Box>
            <Typography variant="h4" component="h1" className="erp-header-title">
              Inventory Command Center
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Real-time insights for {user?.email}
            </Typography>
          </Box>

          <FormControl sx={{ minWidth: 200 }} size="small">
            <InputLabel>Warehouse Scope</InputLabel>
            <Select
              value={selectedWarehouse}
              label="Warehouse Scope"
              onChange={(e) => setSelectedWarehouse(e.target.value)}
              sx={{ borderRadius: '12px' }}
            >
              <MenuItem value="all">All Warehouses</MenuItem>
              {warehouses.map((warehouse) => (
                <MenuItem key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        {/* KPI Cards styled as Glass Panels */}
        <Grid container spacing={3} mb={4}>
          {/* Value Card */}
          <Grid item xs={12} sm={6} md={3}>
            <div className="erp-glass-card animate-fade-in" style={{ padding: '1.5rem', animationDelay: '0ms' }}>
              <Box display="flex" alignItems="center" mb={2}>
                <div style={{ padding: '8px', borderRadius: '50%', background: 'rgba(59, 130, 246, 0.2)', display: 'flex' }}>
                  <AttachMoney sx={{ color: '#60a5fa' }} />
                </div>
                <Typography variant="subtitle2" color="text.secondary" ml={1.5} fontWeight={600}>
                  TOTAL VALUATION
                </Typography>
              </Box>
              <Typography className="erp-stat-value">
                {formatCurrency(kpis?.totalValue || 0)}
              </Typography>
              <Typography variant="caption" color="text.secondary" mt={1} display="block">
                Across {formatNumber(kpis?.totalQuantity || 0)} units
              </Typography>
            </div>
          </Grid>

          {/* Turnover Card */}
          <Grid item xs={12} sm={6} md={3}>
            <div className="erp-glass-card animate-fade-in" style={{ padding: '1.5rem', animationDelay: '100ms' }}>
              <Box display="flex" alignItems="center" mb={2}>
                <div style={{ padding: '8px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.2)', display: 'flex' }}>
                  <TrendingUp sx={{ color: '#34d399' }} />
                </div>
                <Typography variant="subtitle2" color="text.secondary" ml={1.5} fontWeight={600}>
                  TURNOVER RATE
                </Typography>
              </Box>
              <Typography className="erp-stat-value" style={{ backgroundImage: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)' }}>
                {kpis?.inventoryTurnover.toFixed(2)}x
              </Typography>
              <Typography variant="caption" color="text.secondary" mt={1} display="block">
                ~{kpis?.daysOfInventory.toFixed(0)} days to sell
              </Typography>
            </div>
          </Grid>

          {/* Low Stock Card */}
          <Grid item xs={12} sm={6} md={3}>
            <div className="erp-glass-card animate-fade-in" style={{ padding: '1.5rem', animationDelay: '200ms' }}>
              <Box display="flex" alignItems="center" mb={2}>
                <div style={{ padding: '8px', borderRadius: '50%', background: 'rgba(245, 158, 11, 0.2)', display: 'flex' }}>
                  <Warning sx={{ color: '#fbbf24' }} />
                </div>
                <Typography variant="subtitle2" color="text.secondary" ml={1.5} fontWeight={600}>
                  LOW STOCK
                </Typography>
              </Box>
              <Typography className="erp-stat-value" style={{ backgroundImage: 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)' }}>
                {kpis?.lowStockItems || 0}
              </Typography>
              <Typography variant="caption" color="text.secondary" mt={1} display="block">
                SKUs below reorder point
              </Typography>
            </div>
          </Grid>

          {/* Out of Stock Card */}
          <Grid item xs={12} sm={6} md={3}>
            <div className="erp-glass-card animate-fade-in" style={{ padding: '1.5rem', animationDelay: '300ms' }}>
              <Box display="flex" alignItems="center" mb={2}>
                <div style={{ padding: '8px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.2)', display: 'flex' }}>
                  <Inventory sx={{ color: '#f87171' }} />
                </div>
                <Typography variant="subtitle2" color="text.secondary" ml={1.5} fontWeight={600}>
                  STOCKOUTS
                </Typography>
              </Box>
              <Typography className="erp-stat-value" style={{ backgroundImage: 'linear-gradient(90deg, #ef4444 0%, #f87171 100%)' }}>
                {kpis?.outOfStockItems || 0}
              </Typography>
              <Typography variant="caption" color="text.secondary" mt={1} display="block">
                Lost sales risk
              </Typography>
            </div>
          </Grid>
        </Grid>

        {/* Main Content Area */}
        <div className="erp-glass-card animate-fade-in" style={{ animationDelay: '400ms', minHeight: '600px' }}>
          <Box sx={{ borderBottom: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
            <Tabs value={tabValue} onChange={handleTabChange} variant="scrollable" scrollButtons="auto">
              <Tab label="Stock Movement" icon={<TrendingUp />} iconPosition="start" />
              <Tab label="ABC Analysis" icon={<Assessment />} iconPosition="start" />
              <Tab label="Top Products" icon={<AttachMoney />} iconPosition="start" />
              <Tab label="Replenishment" icon={<Warning />} iconPosition="start" />
            </Tabs>
          </Box>

          <Box p={3}>
            <TabPanel value={tabValue} index={0}>
              <Typography variant="h6" gutterBottom className="erp-header-title" style={{ fontSize: '1.5rem' }}>
                30-Day Movement Trends
              </Typography>
              <ResponsiveContainer width="100%" height={450}>
                <LineChart data={stockMovements}>
                  <defs>
                    <linearGradient id="inboundGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="outboundGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="date" stroke="#94a3b8" tick={{ fill: '#94a3b8' }} />
                  <YAxis stroke="#94a3b8" tick={{ fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#fff' }}
                    itemStyle={{ color: '#fff' }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="inbound" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="outbound" stroke="#ef4444" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="net" stroke="#3b82f6" strokeWidth={2} strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            </TabPanel>

            <TabPanel value={tabValue} index={1}>
              <Grid container spacing={4}>
                <Grid item xs={12} md={5}>
                  <Typography variant="h6" gutterBottom className="erp-header-title">
                    Value Distribution
                  </Typography>
                  <Box height={350} position="relative">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={abcAnalysis}
                          dataKey="value"
                          nameKey="category"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={5}
                        >
                          {abcAnalysis.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderRadius: '8px', border: 'none' }} />
                        <Legend verticalAlign="bottom" height={36} />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                </Grid>
                <Grid item xs={12} md={7}>
                  <Typography variant="h6" gutterBottom className="erp-header-title">
                    ABC Classification
                  </Typography>
                  <TableContainer sx={{ background: 'transparent' }}>
                    <Table>
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Class</TableCell>
                          <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>SKUs</TableCell>
                          <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Valuation</TableCell>
                          <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Impact</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {abcAnalysis.map((item) => (
                          <TableRow key={item.category} sx={{ '& td': { borderBottom: '1px solid var(--erp-glass-border)' } }}>
                            <TableCell>
                              <Chip
                                label={`Class ${item.category}`}
                                className={item.category === 'A' ? 'erp-chip-success' : item.category === 'B' ? 'erp-chip-warning' : 'erp-chip-error'}
                                size="small"
                                sx={{ fontWeight: 'bold' }}
                              />
                            </TableCell>
                            <TableCell align="right" sx={{ color: 'white' }}>{item.count}</TableCell>
                            <TableCell align="right" sx={{ color: 'white' }}>{formatCurrency(item.value)}</TableCell>
                            <TableCell align="right" sx={{ color: 'white' }}>{item.percentage.toFixed(1)}%</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Grid>
              </Grid>
            </TabPanel>

            <TabPanel value={tabValue} index={2}>
              <Typography variant="h6" gutterBottom className="erp-header-title">
                High Velocity Products
              </Typography>
              <TableContainer sx={{ background: 'transparent' }}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Product Name</TableCell>
                      <TableCell sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>SKU</TableCell>
                      <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Stock</TableCell>
                      <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Value</TableCell>
                      <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Trend</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {topProducts.map((product) => (
                      <TableRow key={product.id} sx={{ '& td': { borderBottom: '1px solid var(--erp-glass-border)' }, '&:hover': { background: 'rgba(255,255,255,0.03)' } }}>
                        <TableCell sx={{ color: 'white', fontWeight: 500 }}>{product.name}</TableCell>
                        <TableCell sx={{ color: 'var(--erp-text-secondary)' }}>{product.sku}</TableCell>
                        <TableCell align="right" sx={{ color: 'white' }}>{formatNumber(product.quantity)}</TableCell>
                        <TableCell align="right" sx={{ color: 'white' }}>{formatCurrency(product.value)}</TableCell>
                        <TableCell align="right">
                          <Box display="flex" alignItems="center" justifyContent="flex-end">
                            {product.turnover > 0.5 ? (
                              <TrendingUp sx={{ color: '#34d399' }} fontSize="small" />
                            ) : (
                              <TrendingDown sx={{ color: '#ef4444' }} fontSize="small" />
                            )}
                            <Typography variant="body2" ml={0.5} sx={{ color: product.turnover > 0.5 ? '#34d399' : '#ef4444' }}>
                              {(product.turnover * 100).toFixed(1)}%
                            </Typography>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </TabPanel>

            <TabPanel value={tabValue} index={3}>
              <Typography variant="h6" gutterBottom sx={{ color: 'var(--erp-warning)' }} display="flex" alignItems="center">
                <Warning sx={{ mr: 1 }} /> Critical Reorder Actions
              </Typography>
              {lowStockProducts.length === 0 ? (
                <Alert severity="success" sx={{ background: 'rgba(16, 185, 129, 0.1)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                  Inventory levels are healthy. No immediate actions required.
                </Alert>
              ) : (
                <TableContainer sx={{ background: 'transparent' }}>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Product</TableCell>
                        <TableCell sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>SKU</TableCell>
                        <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Current</TableCell>
                        <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Threshold</TableCell>
                        <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)', borderBottom: '1px solid var(--erp-glass-border)' }}>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {lowStockProducts.map((product: any) => {
                        const totalStock = (product.inventory || []).reduce(
                          (sum: number, inv: any) => sum + (inv.quantity || 0),
                          0
                        )
                        return (
                          <TableRow key={product.id} sx={{ '& td': { borderBottom: '1px solid var(--erp-glass-border)' } }}>
                            <TableCell sx={{ color: 'white' }}>{product.name}</TableCell>
                            <TableCell sx={{ color: 'var(--erp-text-secondary)' }}>{product.sku}</TableCell>
                            <TableCell align="right" sx={{ color: 'white', fontWeight: 'bold' }}>{formatNumber(totalStock)}</TableCell>
                            <TableCell align="right" sx={{ color: 'var(--erp-text-secondary)' }}>
                              {formatNumber(product.reorder_point || 0)}
                            </TableCell>
                            <TableCell align="right">
                              <Chip
                                label={totalStock === 0 ? 'Out of Stock' : 'Low Stock'}
                                className={totalStock === 0 ? 'erp-chip-error' : 'erp-chip-warning'}
                                size="small"
                              />
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </TabPanel>
          </Box>
        </div>
      </Box>
    </div>
  )
}
