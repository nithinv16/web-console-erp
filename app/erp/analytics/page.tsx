'use client'

/**
 * Analytics summary: revenue, customers and bills for a period, compared with the
 * period before (AnalyticsApi.getDashboardData, seller-scoped invoices + delivered app
 * orders not yet invoiced), plus links to the detailed report screens that exist.
 *
 * The earlier page also listed saved reports, dashboards, KPIs, alerts and schedules
 * and offered New Dashboard / Create Report. None of that has a data model or pages
 * behind it (the lists were always empty and the buttons led to 404s), so it is not
 * shown until it is built.
 */
import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Alert,
  Avatar,
  Box,
  Card,
  CardActionArea,
  CardContent,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  Assessment,
  Inventory2,
  MonetizationOn,
  People,
  Psychology,
  Receipt,
  Refresh,
  TrendingDown,
  TrendingFlat,
  TrendingUp,
} from '@mui/icons-material'
import PageShell from '@/components/erp/PageShell'
import { AnalyticsApi, DashboardData } from '@/lib/api/analytics-api'

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)

function Growth({ value }: { value: number }) {
  const Icon = value > 0 ? TrendingUp : value < 0 ? TrendingDown : TrendingFlat
  const color = value > 0 ? 'success.main' : value < 0 ? 'error.main' : 'text.secondary'
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1, color }}>
      <Icon fontSize="small" />
      <Typography variant="body2" color="inherit">
        {`${value > 0 ? '+' : ''}${value.toFixed(1)}% vs previous period`}
      </Typography>
    </Box>
  )
}

function Metric({ label, value, icon, colour, children }: {
  label: string
  value: string
  icon: React.ReactNode
  colour: string
  children?: React.ReactNode
}) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box>
            <Typography color="text.secondary" gutterBottom>{label}</Typography>
            <Typography variant="h5">{value}</Typography>
            {children}
          </Box>
          <Avatar sx={{ bgcolor: colour }}>{icon}</Avatar>
        </Box>
      </CardContent>
    </Card>
  )
}

const REPORT_LINKS = [
  { href: '/erp/accounting/reports', title: 'Financial reports', text: 'Profit and loss, GST summary, receivables ageing, payments. CSV download.', icon: <Assessment /> },
  { href: '/erp/oi', title: 'Operational intelligence', text: 'Retailer health, credit risk, stock signals and the daily briefing.', icon: <Psychology /> },
  { href: '/erp/accounting/invoices', title: 'Invoices', text: 'Every bill with payment status filters and CSV export.', icon: <Receipt /> },
  { href: '/erp/inventory/stock-movements', title: 'Stock movements', text: 'The stock ledger: purchases, sales, adjustments and transfers.', icon: <Inventory2 /> },
]

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<DashboardData | null>(null)
  const [dateRange, setDateRange] = useState('30')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await AnalyticsApi.getDashboardData({ dateRange }))
    } catch (err: any) {
      console.error('Error fetching analytics data:', err)
      setError(err?.message || 'Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }, [dateRange])

  useEffect(() => { void load() }, [load])

  return (
    <PageShell
      title="Analytics"
      subtitle="Sales for the period compared with the period before it"
      actions={
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>Period</InputLabel>
            <Select value={dateRange} label="Period" onChange={(e) => setDateRange(e.target.value)}>
              <MenuItem value="7">Last 7 days</MenuItem>
              <MenuItem value="30">Last 30 days</MenuItem>
              <MenuItem value="90">Last 3 months</MenuItem>
              <MenuItem value="365">Last year</MenuItem>
            </Select>
          </FormControl>
          <Tooltip title="Refresh">
            <span>
              <IconButton onClick={() => void load()} disabled={loading} aria-label="Refresh">
                <Refresh />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      }
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {data && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} md={4}>
            <Metric label="Revenue" value={formatCurrency(data.totalRevenue || 0)} icon={<MonetizationOn />} colour="#4CAF50">
              <Growth value={data.revenueGrowth || 0} />
            </Metric>
          </Grid>
          <Grid item xs={12} md={4}>
            <Metric label="Customers who bought" value={String(data.activeUsers || 0)} icon={<People />} colour="#2196F3">
              <Growth value={data.userGrowth || 0} />
            </Metric>
          </Grid>
          <Grid item xs={12} md={4}>
            <Metric label="Bills and delivered orders" value={String(data.dataProcessed || 0)} icon={<Receipt />} colour="#FF9800">
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                {formatCurrency(data.processingSpeed || 0)} average per bill
              </Typography>
            </Metric>
          </Grid>
        </Grid>
      )}

      <Typography variant="h6" gutterBottom>Detailed reports</Typography>
      <Grid container spacing={2}>
        {REPORT_LINKS.map((l) => (
          <Grid item xs={12} sm={6} md={3} key={l.href}>
            <Card sx={{ height: '100%' }}>
              <CardActionArea component={Link} href={l.href} sx={{ height: '100%' }}>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    {l.icon}
                    <Typography variant="subtitle1">{l.title}</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary">{l.text}</Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </PageShell>
  )
}
