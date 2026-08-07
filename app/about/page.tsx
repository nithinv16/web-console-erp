// @ts-nocheck
'use client'

import React from 'react'
import { Box, Typography, Grid, Card, CardContent, Avatar } from '@mui/material'
import { Store, Dashboard, Inventory, LocalShipping, AttachMoney, Analytics } from '@mui/icons-material'

export default function AboutPage() {
  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
        <Avatar sx={{ bgcolor: 'primary.main', mr: 2 }}>
          <Store />
        </Avatar>
        <Box>
          <Typography variant="h4">About DukaaOn ERP</Typography>
          <Typography variant="body2" color="text.secondary">
            Comprehensive ERP for wholesalers, distributors, and manufacturers
          </Typography>
        </Box>
      </Box>

      <Typography variant="body2" color="text.secondary" paragraph>
        DukaaOn ERP is a unified web console designed to streamline sales, procurement, inventory, finance,
        HR, and analytics workflows. Built with Next.js, React, and MUI, it integrates with Supabase for
        authentication and data, and provides PWA capabilities for reliable, performant access.
      </Typography>

      <Grid container spacing={3} sx={{ mt: 1 }}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Dashboard sx={{ mr: 1 }} />
                <Typography variant="h6">Sales & CRM</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary">
                Manage quotations, orders, customer interactions, and pipelines.
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <LocalShipping sx={{ mr: 1 }} />
                <Typography variant="h6">Procurement</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary">
                Track suppliers, purchase orders, approvals, and performance.
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Inventory sx={{ mr: 1 }} />
                <Typography variant="h6">Inventory</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary">
                Products, warehouses, stock movements, adjustments, and audits.
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <AttachMoney sx={{ mr: 1 }} />
                <Typography variant="h6">Finance</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary">
                Invoices, receivables, journal entries, bank reconciliation, and reports.
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Analytics sx={{ mr: 1 }} />
                <Typography variant="h6">Analytics</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary">
                Dashboards and reporting tools to monitor performance and operations.
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}

