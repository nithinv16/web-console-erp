// @ts-nocheck
'use client'

import React from 'react'
import { Box, Typography, Grid, Card, CardContent, Button } from '@mui/material'
import Link from 'next/link'
import { Assessment, Schedule } from '@mui/icons-material'

export default function ReportsOverviewPage() {
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Reports
      </Typography>
      <Typography variant="body2" color="text.secondary" paragraph>
        Build and schedule operational and financial reports.
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                    <Assessment sx={{ mr: 1 }} />
                    <Typography variant="h6">Report Library</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary">
                    50+ pre-built reports organized by category.
                  </Typography>
                </Box>
                <Button component={Link} href="/reports/library" variant="contained">
                  Browse
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                    <Assessment sx={{ mr: 1 }} />
                    <Typography variant="h6">Report Builder</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary">
                    Create custom report templates across domains.
                  </Typography>
                </Box>
                <Button component={Link} href="/reports/builder" variant="contained">
                  Open
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                    <Schedule sx={{ mr: 1 }} />
                    <Typography variant="h6">Report Schedules</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary">
                    Manage automated report delivery and subscriptions.
                  </Typography>
                </Box>
                <Button component={Link} href="/reports/schedules" variant="contained">
                  Manage
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Box sx={{ mt: 3 }}>
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                  <Assessment sx={{ mr: 1, color: 'warning.main' }} />
                  <Typography variant="h6">Favorite Reports</Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Quick access to your most-used reports with saved configurations.
                </Typography>
              </Box>
              <Button component={Link} href="/reports/favorites" variant="outlined">
                View Favorites
              </Button>
            </Box>
          </CardContent>
        </Card>
      </Box>
    </Box>
  )
}

