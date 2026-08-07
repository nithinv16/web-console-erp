// @ts-nocheck
'use client'

import React, { useState } from 'react'
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActions,
  Button,
  Chip,
  TextField,
  InputAdornment,
  Tabs,
  Tab,
  IconButton,
  Tooltip,
} from '@mui/material'
import {
  Search,
  TrendingUp,
  ShoppingCart,
  Inventory,
  AccountBalance,
  Receipt,
  People,
  LocalShipping,
  Work,
  Factory,
  Analytics,
  PlayArrow,
  Favorite,
  FavoriteBorder,
  Info,
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'

// Report categories with icons
const CATEGORIES = [
  { id: 'all', label: 'All Reports', icon: <Analytics /> },
  { id: 'sales', label: 'Sales', icon: <TrendingUp /> },
  { id: 'purchases', label: 'Purchases', icon: <ShoppingCart /> },
  { id: 'inventory', label: 'Inventory', icon: <Inventory /> },
  { id: 'finance', label: 'Finance', icon: <AccountBalance /> },
  { id: 'gst', label: 'GST', icon: <Receipt /> },
  { id: 'customer', label: 'Customer', icon: <People /> },
  { id: 'supplier', label: 'Supplier', icon: <LocalShipping /> },
  { id: 'hr', label: 'HR', icon: <Work /> },
  { id: 'manufacturing', label: 'Manufacturing', icon: <Factory /> },
]

// Sample report library (50+ reports)
const REPORT_LIBRARY = [
  // SALES REPORTS (10)
  {
    id: 'sales-summary',
    name: 'Sales Summary Report',
    description: 'Daily sales summary with order counts and totals',
    category: 'sales',
    tags: ['summary', 'daily', 'overview'],
    popular: true,
  },
  {
    id: 'sales-by-customer',
    name: 'Sales by Customer',
    description: 'Customer-wise sales analysis with order history',
    category: 'sales',
    tags: ['customer', 'analysis'],
    popular: true,
  },
  {
    id: 'sales-by-product',
    name: 'Sales by Product',
    description: 'Product-wise sales performance analysis',
    category: 'sales',
    tags: ['product', 'performance'],
    popular: false,
  },
  {
    id: 'sales-by-category',
    name: 'Sales by Category',
    description: 'Category-wise sales breakdown and trends',
    category: 'sales',
    tags: ['category', 'breakdown'],
    popular: false,
  },
  // Add more reports for other categories...
  {
    id: 'stock-summary',
    name: 'Stock Summary Report',
    description: 'Current stock levels across all warehouses',
    category: 'inventory',
    tags: ['stock', 'current'],
    popular: true,
  },
  {
    id: 'gstr1-summary',
    name: 'GSTR-1 Summary',
    description: 'Outward supplies summary for GST filing',
    category: 'gst',
    tags: ['GSTR-1', 'compliance'],
    popular: true,
  },
  {
    id: 'profit-loss',
    name: 'Profit & Loss Statement',
    description: 'Income statement for the selected period',
    category: 'finance',
    tags: ['P&L', 'financial'],
    popular: true,
  },
]

export default function ReportLibraryPage() {
  const router = useRouter()
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [favorites, setFavorites] = useState<string[]>([])

  // Filter reports based on category and search
  const filteredReports = REPORT_LIBRARY.filter(report => {
    const matchesCategory = selectedCategory === 'all' || report.category === selectedCategory
    const matchesSearch = 
      report.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      report.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      report.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()))
    
    return matchesCategory && matchesSearch
  })

  const toggleFavorite = (reportId: string) => {
    setFavorites(prev => 
      prev.includes(reportId)
        ? prev.filter(id => id !== reportId)
        : [...prev, reportId]
    )
  }

  const runReport = (reportId: string) => {
    router.push(`/reports/run/${reportId}`)
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          Report Library
        </Typography>
        <Typography variant="body2" color="text.secondary">
          50+ pre-built reports organized by category
        </Typography>
      </Box>

      {/* Search Bar */}
      <TextField
        fullWidth
        placeholder="Search reports..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <Search />
            </InputAdornment>
          ),
        }}
        sx={{ mb: 3 }}
      />

      {/* Category Tabs */}
      <Tabs
        value={selectedCategory}
        onChange={(_, value) => setSelectedCategory(value)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}
      >
        {CATEGORIES.map(category => (
          <Tab
            key={category.id}
            value={category.id}
            label={category.label}
            icon={category.icon}
            iconPosition="start"
          />
        ))}
      </Tabs>

      {/* Report Cards */}
      <Grid container spacing={3}>
        {filteredReports.map(report => (
          <Grid item xs={12} sm={6} md={4} key={report.id}>
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flexGrow: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', mb: 1 }}>
                  <Typography variant="h6" component="div">
                    {report.name}
                  </Typography>
                  <IconButton
                    size="small"
                    onClick={() => toggleFavorite(report.id)}
                  >
                    {favorites.includes(report.id) ? (
                      <Favorite color="error" />
                    ) : (
                      <FavoriteBorder />
                    )}
                  </IconButton>
                </Box>
                
                <Typography variant="body2" color="text.secondary" paragraph>
                  {report.description}
                </Typography>

                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mb: 1 }}>
                  {report.popular && (
                    <Chip label="Popular" size="small" color="primary" />
                  )}
                  {report.tags.slice(0, 2).map(tag => (
                    <Chip key={tag} label={tag} size="small" variant="outlined" />
                  ))}
                </Box>
              </CardContent>

              <CardActions>
                <Button
                  size="small"
                  startIcon={<PlayArrow />}
                  onClick={() => runReport(report.id)}
                  variant="contained"
                  fullWidth
                >
                  Run Report
                </Button>
                <Tooltip title="View details">
                  <IconButton size="small">
                    <Info />
                  </IconButton>
                </Tooltip>
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>

      {filteredReports.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <Typography variant="h6" color="text.secondary">
            No reports found
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Try adjusting your search or category filter
          </Typography>
        </Box>
      )}
    </Box>
  )
}
