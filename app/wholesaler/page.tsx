'use client'
import React, { useState, useEffect } from 'react'
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Button,
  Avatar,
  Chip,
  IconButton,
  Alert,
  CircularProgress,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Tabs,
  Tab,
  Badge
} from '@mui/material'
import {
  LocationOn,
  Phone,
  Verified,
  Warning,
  ShoppingCart,
  TrendingUp,
  Inventory,
  People,
  Add,
  Notifications,
  Store,
  Analytics,
  LocalShipping,
  Group,
  BarChart,

} from '@mui/icons-material'
import { useAuth } from '../../contexts/AuthContext'
import { createClient } from '../../lib/supabase'
import { useRouter } from 'next/navigation'
import { MainLayout } from '../../components/layout'

interface BusinessStats {
  totalOrders: number
  pendingOrders: number
  totalProducts: number
  lowStockProducts: number
  revenue: {
    today: number
    thisMonth: number
  }
}

interface Delivery {
  id: string
  retailer_id: string | null
  manual_retailer: {
    business_name: string
    address: string
    phone: string
  } | null
  estimated_delivery_time: string
  delivery_status: 'pending' | 'in_transit' | 'delivered' | 'cancelled'
  amount_to_collect: number | null
  created_at: string
  retailer?: {
    business_details: {
      shopName: string
    }
  }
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
      id={`wholesaler-tabpanel-${index}`}
      aria-labelledby={`wholesaler-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ p: 3 }}>
          {children}
        </Box>
      )}
    </div>
  )
}

export default function WholesalerDashboard() {
  const { user, sellerDetails } = useAuth()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<BusinessStats>({
    totalOrders: 0,
    pendingOrders: 0,
    totalProducts: 0,
    lowStockProducts: 0,
    revenue: {
      today: 0,
      thisMonth: 0,
    },
  })
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [loadingDeliveries, setLoadingDeliveries] = useState(true)
  const [deliveryFilter, setDeliveryFilter] = useState<'upcoming' | 'completed'>('upcoming')
  const [tabValue, setTabValue] = useState(0)
  const [notificationCount, setNotificationCount] = useState(0)

  const supabase = createClient()

  useEffect(() => {
    if (!user?.id) return
    
    const initializeComponent = async () => {
      setLoading(true)
      
      try {
        // Use Promise.allSettled with proper binding, or polyfill
        const settleAll = (promises: Promise<any>[]) => {
          if (typeof Promise.allSettled === 'function') {
            return Promise.allSettled(promises);
          }
          return Promise.all(
            promises.map((promise: Promise<any>) =>
              Promise.resolve(promise)
                .then(value => ({ status: 'fulfilled' as const, value }))
                .catch(reason => ({ status: 'rejected' as const, reason }))
            )
          );
        };
        
        await settleAll([
          fetchBusinessStats(),
          fetchDeliveries(),
          fetchNotificationCount()
        ])
      } catch (error) {
        console.error('Error during initialization:', error)
      } finally {
        setLoading(false)
      }
    }
    
    initializeComponent()
  }, [user?.id])

  const fetchBusinessStats = async () => {
    try {
      // Local midnight, not UTC midnight: "today" is the seller's day.
      const now = new Date()
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const yesterdayStart = new Date(todayStart.getTime() - 24 * 60 * 60 * 1000)
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

      const [ordersResponse, productsResponse, revenueResponse] = await Promise.all([
        supabase.from('orders').select('id, status, total_amount, created_at').eq('seller_id', user?.id),
        supabase.from('products').select('id, stock_available, min_quantity').eq('seller_id', user?.id),
        // Yesterday and today, so today's figure can be compared with something real.
        // Cancelled orders are not revenue.
        supabase.from('orders')
          .select('total_amount, created_at')
          .eq('seller_id', user?.id)
          .neq('status', 'cancelled')
          .gte('created_at', yesterdayStart.toISOString()),
      ])

      if (ordersResponse.error) {
        console.error('Error fetching orders:', ordersResponse.error)
        return
      }
      
      if (productsResponse.error) {
        console.error('Error fetching products:', productsResponse.error)
        return
      }
      
      if (revenueResponse.error) {
        console.error('Error fetching revenue:', revenueResponse.error)
        return
      }

      const recent = revenueResponse.data || []
      const sumWhere = (pred: (t: Date) => boolean) =>
        recent
          .filter((o: any) => pred(new Date(o.created_at)))
          .reduce((sum: number, o: any) => sum + (parseFloat(o.total_amount) || 0), 0)
      const today = sumWhere((t) => t >= todayStart)
      const yesterday = sumWhere((t) => t >= yesterdayStart && t < todayStart)

      const thisMonth = (ordersResponse.data || [])
        .filter((o: any) => o.status !== 'cancelled' && new Date(o.created_at) >= monthStart)
        .reduce((sum: number, o: any) => sum + (parseFloat(o.total_amount) || 0), 0)

      setStats({
        totalOrders: ordersResponse.data?.length || 0,
        pendingOrders: ordersResponse.data?.filter(o => o.status === 'pending' || o.status === 'placed').length || 0,
        totalProducts: productsResponse.data?.length || 0,
        // products has min_quantity (there is no min_order_quantity); 10 when unset.
        lowStockProducts:
          productsResponse.data?.filter((p: any) => {
            const stock = Number(p.stock_available) || 0
            if (stock <= 0) return false
            return p.min_quantity != null ? stock <= Number(p.min_quantity) : stock < 10
          }).length || 0,
        revenue: {
          today,
          yesterday,
          // null when yesterday had no sales, so no percentage is invented.
          changePct: yesterday > 0 ? Math.round(((today - yesterday) / yesterday) * 100) : null,
          thisMonth,
        } as any,
      })
    } catch (error) {
      console.error('Error in fetchBusinessStats:', error)
    }
  }

  const fetchDeliveries = async () => {
    try {
      setLoadingDeliveries(true)
      // Reads `delivery_orders`, not `deliveries`. The two tables are different:
      // `deliveries` is keyed by wholesaler_id and has status/delivery_date, while the
      // Delivery shape used below (and /deliveries/create, which writes the rows) uses
      // delivery_orders' seller_id, delivery_status and estimated_delivery_time.
      // Querying `deliveries` failed with `42703 column deliveries.seller_id does not
      // exist`, so the dashboard's Recent Deliveries panel was always empty.
      const { data, error } = await supabase
        .from('delivery_orders')
        .select('*')
        .eq('seller_id', user?.id)
        .order('created_at', { ascending: false })
        .limit(5)

      if (error) {
        console.error('Error fetching deliveries:', error)
        return
      }

      setDeliveries(data || [])
    } catch (error) {
      console.error('Error in fetchDeliveries:', error)
    } finally {
      setLoadingDeliveries(false)
    }
  }

  const fetchNotificationCount = async () => {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('id')
        .eq('user_id', user?.id)
        // The column is is_read; `read` does not exist, so the badge never loaded.
        .eq('is_read', false)

      if (error) {
        console.error('Error fetching notifications:', error)
        return
      }

      setNotificationCount(data?.length || 0)
    } catch (error) {
      console.error('Error in fetchNotificationCount:', error)
    }
  }

  const getRetailerName = (delivery: Delivery) => {
    if (delivery.manual_retailer) {
      return delivery.manual_retailer.business_name
    }
    return delivery.retailer?.business_details?.shopName || 'Unknown Retailer'
  }

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue)
  }

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <CircularProgress />
        <Typography sx={{ mt: 2, textAlign: 'center' }}>Loading wholesaler dashboard...</Typography>
      </Box>
    )
  }

  return (
    <MainLayout>
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          Welcome back, {sellerDetails?.owner_name || 'Wholesaler'}!
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Here&apos;s what&apos;s happening with your wholesale business today
        </Typography>
      </Box>

      {/* Business Profile Card */}
      <Card sx={{ mb: 4, background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
        <CardContent>
          <Grid container spacing={3} alignItems="center">
            <Grid item>
              <Avatar
                sx={{ width: 80, height: 80, bgcolor: 'rgba(255,255,255,0.2)' }}
                src={sellerDetails?.profile_image_url}
              >
                {sellerDetails?.business_name?.charAt(0) || 'W'}
              </Avatar>
            </Grid>
            <Grid item xs>
              <Typography variant="h5" gutterBottom>
                {sellerDetails?.business_name || 'Your Wholesale Business'}
              </Typography>
              <Typography variant="body1" sx={{ opacity: 0.9, mb: 1 }}>
                {sellerDetails?.seller_type || 'Wholesale Business'}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                {sellerDetails?.address && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <LocationOn fontSize="small" />
                    <Typography variant="body2">
                      {typeof sellerDetails.address === 'object' 
                        ? `${sellerDetails.address.street || ''}, ${sellerDetails.address.city || ''}, ${sellerDetails.address.state || ''} ${sellerDetails.address.pincode || ''}`.replace(/^,\s*|,\s*$|,\s*,/g, '').trim()
                        : sellerDetails.address
                      }
                    </Typography>
                  </Box>
                )}
                {/* Contact phone not available in current SellerDetails interface */}
              </Box>
            </Grid>
            <Grid item>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Badge badgeContent={notificationCount} color="error">
                  <IconButton 
                    sx={{ color: 'white' }}
                    onClick={() => router.push('/wholesaler/notifications')}
                  >
                    <Notifications />
                  </IconButton>
                </Badge>
                <Chip
                  icon={sellerDetails?.status === 'approved' ? <Verified /> : <Warning />}
                  label={sellerDetails?.status === 'approved' ? 'Verified' : 'Pending Verification'}
                  color={sellerDetails?.status === 'approved' ? 'success' : 'warning'}
                  variant="outlined"
                  sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
                />
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Today&apos;s Revenue
                  </Typography>
                  <Typography variant="h4">
                    ₹{stats.revenue.today.toLocaleString()}
                  </Typography>
                  {(stats.revenue as any).changePct != null ? (
                    <Typography
                      variant="body2"
                      color={(stats.revenue as any).changePct >= 0 ? 'success.main' : 'error.main'}
                    >
                      {(stats.revenue as any).changePct >= 0 ? '+' : ''}
                      {(stats.revenue as any).changePct}% vs yesterday
                    </Typography>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Excludes cancelled orders
                    </Typography>
                  )}
                </Box>
                <TrendingUp color="success" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Pending Orders
                  </Typography>
                  <Typography variant="h4">
                    {stats.pendingOrders}
                  </Typography>
                  <Typography variant="body2" color="warning.main">
                    Needs attention
                  </Typography>
                </Box>
                <ShoppingCart color="warning" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Low Stock Items
                  </Typography>
                  <Typography variant="h4">
                    {stats.lowStockProducts}
                  </Typography>
                  <Typography variant="body2" color="error.main">
                    Restock needed
                  </Typography>
                </Box>
                <Inventory color="error" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Total Products
                  </Typography>
                  <Typography variant="h4">
                    {stats.totalProducts}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    In inventory
                  </Typography>
                </Box>
                <Store color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Quick Actions */}
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Quick Actions
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={6} sm={4} md={2}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'action.hover' }
                }}
                onClick={() => router.push('/wholesaler/products/add')}
              >
                <Add color="primary" sx={{ fontSize: 32, mb: 1 }} />
                <Typography variant="body2">Add Product</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'action.hover' }
                }}
                onClick={() => router.push('/wholesaler/inventory')}
              >
                <Inventory color="primary" sx={{ fontSize: 32, mb: 1 }} />
                <Typography variant="body2">Inventory</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'action.hover' }
                }}
                onClick={() => router.push('/wholesaler/customers')}
              >
                <People color="primary" sx={{ fontSize: 32, mb: 1 }} />
                <Typography variant="body2">Customers</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'action.hover' }
                }}
                onClick={() => router.push('/wholesaler/analytics')}
              >
                <Analytics color="primary" sx={{ fontSize: 32, mb: 1 }} />
                <Typography variant="body2">Analytics</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'action.hover' }
                }}
                onClick={() => router.push('/wholesaler/orders')}
              >
                <LocalShipping color="primary" sx={{ fontSize: 32, mb: 1 }} />
                <Typography variant="body2">Orders</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper
                sx={{
                  p: 2,
                  textAlign: 'center',
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'action.hover' }
                }}
                onClick={() => router.push('/deliveries/create')}
              >
                <LocalShipping color="primary" sx={{ fontSize: 32, mb: 1 }} />
                <Typography variant="body2">Book Delivery</Typography>
              </Paper>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Booked Deliveries */}
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">
              Booked Deliveries
            </Typography>
            <Button 
              variant="text"
              onClick={() => router.push('/deliveries')}
            >
              View All
            </Button>
          </Box>
          
          <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
            <Tabs value={tabValue} onChange={handleTabChange}>
              <Tab label="Upcoming" />
              <Tab label="Completed" />
            </Tabs>
          </Box>
          
          <TabPanel value={tabValue} index={0}>
            {loadingDeliveries ? (
              <CircularProgress />
            ) : deliveries.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <LocalShipping sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                <Typography variant="h6" color="text.secondary">
                  No upcoming deliveries
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  You haven&apos;t placed any orders for delivery
                </Typography>
                <Button 
                  variant="outlined"
                  onClick={() => router.push('/deliveries/create')}
                >
                  Book a Delivery
                </Button>
              </Box>
            ) : (
              deliveries.map(delivery => (
                <Card 
                  key={delivery.id}
                  sx={{ mb: 2, cursor: 'pointer' }}
                  onClick={() => router.push('/deliveries')}
                >
                  <CardContent>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box>
                        <Typography variant="subtitle1">
                          {getRetailerName(delivery)}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {new Date(delivery.estimated_delivery_time).toLocaleDateString()}
                        </Typography>
                      </Box>
                      <Chip 
                        label={delivery.delivery_status}
                        color={delivery.delivery_status === 'delivered' ? 'success' : 'primary'}
                        size="small"
                      />
                    </Box>
                  </CardContent>
                </Card>
              ))
            )}
          </TabPanel>
          
          <TabPanel value={tabValue} index={1}>
            <Box sx={{ textAlign: 'center', py: 4 }}>
              <Typography variant="body2" color="text.secondary">
                Completed deliveries will appear here
              </Typography>
            </Box>
          </TabPanel>
        </CardContent>
      </Card>
    </Box>
    </MainLayout>
  )
}