/**
 * Dashboard Child Components
 * 
 * Memoized components for dashboard to prevent unnecessary re-renders.
 * 
 * Requirements: 1.1, 5.1, 7.1
 */

import React from 'react';
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  Chip,
  Divider,
  Avatar
} from '@mui/material';
import {
  TrendingUp,
  ShoppingCart,
  Inventory,
  People,
  LocationOn,
  Verified,
  Warning,
  Business
} from '@mui/icons-material';
import { BusinessStats, Order } from '@/lib/services/dashboard-data';

// ============================================================================
// Types
// ============================================================================

interface StatsCardsProps {
  stats: BusinessStats | null;
  newOrdersCount?: number;
}

interface RecentOrdersListProps {
  orders: Order[];
}

interface BusinessProfileCardProps {
  sellerDetails: any;
}

// ============================================================================
// Memoized Components
// ============================================================================

/**
 * Stats Cards Component
 * Displays business statistics in card format
 * Memoized to prevent re-renders when stats haven't changed
 */
export const StatsCards = React.memo<StatsCardsProps>(({ stats, newOrdersCount = 0 }) => {
  return (
    <Grid container spacing={3} sx={{ mb: 4 }}>
      <Grid item xs={12} sm={6} md={3}>
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box>
                <Typography color="text.secondary" gutterBottom>
                  Total Orders
                </Typography>
                <Typography variant="h4">
                  {stats?.totalOrders || 0}
                </Typography>
                <Typography variant="body2" color={newOrdersCount > 0 ? "error.main" : "text.secondary"}>
                  {newOrdersCount > 0 ? `${newOrdersCount} new orders!` : `${stats?.pendingOrders || 0} pending`}
                </Typography>
              </Box>
              <ShoppingCart color="primary" sx={{ fontSize: 40 }} />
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
                  Revenue
                </Typography>
                <Typography variant="h4">
                  ₹{stats?.revenue?.thisMonth?.toLocaleString() || 0}
                </Typography>
                <Typography variant="body2" color="success.main">
                  +12% from last month
                </Typography>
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
                  Products
                </Typography>
                <Typography variant="h4">
                  {stats?.totalProducts || 0}
                </Typography>
                <Typography variant="body2" color="warning.main">
                  {stats?.lowStockProducts || 0} low stock
                </Typography>
              </Box>
              <Inventory color="primary" sx={{ fontSize: 40 }} />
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
                  Customers
                </Typography>
                <Typography variant="h4">
                  {stats?.customers?.total || 0}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Active this month
                </Typography>
              </Box>
              <People color="primary" sx={{ fontSize: 40 }} />
            </Box>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
});

StatsCards.displayName = 'StatsCards';

/**
 * Recent Orders List Component
 * Displays list of recent orders
 * Memoized to prevent re-renders when orders haven't changed
 */
export const RecentOrdersList = React.memo<RecentOrdersListProps>(({ orders }) => {
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Recent Orders
        </Typography>
        {orders.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No recent orders
          </Typography>
        ) : (
          orders.map((order, index) => (
            <Box key={order.id}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1 }}>
                <Box>
                  <Typography variant="subtitle2">
                    Order #{order.id?.slice(-6)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {(order as any).retailer?.business_name || 'Customer'}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <Typography variant="subtitle2">
                    ₹{order.total_amount?.toLocaleString()}
                  </Typography>
                  <Chip
                    label={order.status}
                    size="small"
                    color={order.status === 'delivered' ? 'success' : order.status === 'pending' ? 'warning' : 'default'}
                  />
                </Box>
              </Box>
              {index < orders.length - 1 && <Divider />}
            </Box>
          ))
        )}
      </CardContent>
    </Card>
  );
});

RecentOrdersList.displayName = 'RecentOrdersList';

/**
 * Business Profile Card Component
 * Displays seller business profile information
 * Memoized to prevent re-renders when profile hasn't changed
 */
export const BusinessProfileCard = React.memo<BusinessProfileCardProps>(({ sellerDetails }) => {
  return (
    <Card sx={{ mb: 4, background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
      <CardContent>
        <Grid container spacing={3} alignItems="center">
          <Grid item>
            <Avatar
              sx={{ width: 80, height: 80, bgcolor: 'rgba(255,255,255,0.2)' }}
              src={sellerDetails?.image_url || sellerDetails?.profile_image_url}
            >
              {sellerDetails?.business_name?.charAt(0) || 'B'}
            </Avatar>
          </Grid>
          <Grid item xs>
            <Typography variant="h5" gutterBottom>
              {sellerDetails?.business_name || 'Your Business'}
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
            </Box>
          </Grid>
          <Grid item>
            <Chip
              icon={sellerDetails?.status === 'approved' ? <Verified /> : <Warning />}
              label={sellerDetails?.status === 'approved' ? 'Verified' : 'Pending Verification'}
              color={sellerDetails?.status === 'approved' ? 'success' : 'warning'}
              variant="outlined"
              sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
            />
          </Grid>
        </Grid>
      </CardContent>
    </Card>
  );
});

BusinessProfileCard.displayName = 'BusinessProfileCard';
