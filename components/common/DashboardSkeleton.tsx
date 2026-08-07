/**
 * DashboardSkeleton Component
 * 
 * Skeleton loader for dashboard page during initial data load.
 * Provides visual feedback while data is being fetched.
 * 
 * Requirements: 5.1
 */

import React from 'react';
import { Box, Card, CardContent, Grid, Skeleton } from '@mui/material';

// ============================================================================
// DashboardSkeleton Component
// ============================================================================

/**
 * Skeleton loader component for dashboard
 * Shows placeholder UI while dashboard data is loading
 */
export const DashboardSkeleton: React.FC = () => {
  return (
    <Box sx={{ p: 3 }}>
      {/* Header Skeleton */}
      <Box sx={{ mb: 4 }}>
        <Skeleton variant="text" width="40%" height={40} sx={{ mb: 1 }} />
        <Skeleton variant="text" width="60%" height={24} />
      </Box>

      {/* Business Profile Card Skeleton */}
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Grid container spacing={3} alignItems="center">
            <Grid item>
              <Skeleton variant="circular" width={80} height={80} />
            </Grid>
            <Grid item xs>
              <Skeleton variant="text" width="40%" height={32} sx={{ mb: 1 }} />
              <Skeleton variant="text" width="30%" height={24} sx={{ mb: 1 }} />
              <Skeleton variant="text" width="50%" height={20} />
            </Grid>
            <Grid item>
              <Skeleton variant="rectangular" width={120} height={32} sx={{ borderRadius: 2 }} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Stats Cards Skeleton */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        {[1, 2, 3, 4].map((item) => (
          <Grid item xs={12} sm={6} md={3} key={item}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box sx={{ flex: 1 }}>
                    <Skeleton variant="text" width="60%" height={20} sx={{ mb: 1 }} />
                    <Skeleton variant="text" width="40%" height={40} sx={{ mb: 1 }} />
                    <Skeleton variant="text" width="50%" height={20} />
                  </Box>
                  <Skeleton variant="circular" width={40} height={40} />
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* ERP System Access Card Skeleton */}
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Grid container spacing={3} alignItems="center">
            <Grid item>
              <Skeleton variant="rectangular" width={80} height={80} sx={{ borderRadius: 2 }} />
            </Grid>
            <Grid item xs>
              <Skeleton variant="text" width="50%" height={32} sx={{ mb: 1 }} />
              <Skeleton variant="text" width="70%" height={24} sx={{ mb: 1 }} />
              <Skeleton variant="text" width="80%" height={20} />
            </Grid>
            <Grid item>
              <Skeleton variant="rectangular" width={180} height={42} sx={{ borderRadius: 1 }} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Quick Add Products and Recent Orders Skeleton */}
      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Box sx={{ flex: 1 }}>
                  <Skeleton variant="text" width="50%" height={28} sx={{ mb: 1 }} />
                  <Skeleton variant="text" width="70%" height={20} />
                </Box>
                <Skeleton variant="rectangular" width={160} height={36} sx={{ borderRadius: 1 }} />
              </Box>
              <Skeleton variant="rectangular" width="100%" height={100} sx={{ borderRadius: 1 }} />
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Skeleton variant="text" width="40%" height={28} sx={{ mb: 2 }} />
              {[1, 2, 3, 4, 5].map((item) => (
                <Box key={item} sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1 }}>
                    <Box sx={{ flex: 1 }}>
                      <Skeleton variant="text" width="40%" height={20} sx={{ mb: 0.5 }} />
                      <Skeleton variant="text" width="60%" height={18} />
                    </Box>
                    <Box sx={{ textAlign: 'right' }}>
                      <Skeleton variant="text" width={80} height={20} sx={{ mb: 0.5 }} />
                      <Skeleton variant="rectangular" width={70} height={24} sx={{ borderRadius: 2 }} />
                    </Box>
                  </Box>
                </Box>
              ))}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default DashboardSkeleton;
