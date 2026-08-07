// @ts-nocheck
'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Container,
  Typography,
  Paper,
  Grid,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
  Chip,
  Card,
  CardContent,
  CardHeader,
} from '@mui/material'
import {
  Refresh as RefreshIcon,
  Speed as SpeedIcon,
  Storage as StorageIcon,
  Assessment as AssessmentIcon,
  Warning as WarningIcon,
} from '@mui/icons-material'
import { QueryOptimizationService } from '@/lib/services/query-optimization'
import type {
  SlowQuery,
  TableSize,
  IndexUsage,
  MissingIndex,
  ConnectionStat,
} from '@/lib/services/query-optimization'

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
      id={`tabpanel-${index}`}
      aria-labelledby={`tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  )
}

export default function DatabaseOptimizationPage() {
  const [tabValue, setTabValue] = useState(0)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Data states
  const [slowQueries, setSlowQueries] = useState<SlowQuery[]>([])
  const [tableSizes, setTableSizes] = useState<TableSize[]>([])
  const [indexUsage, setIndexUsage] = useState<IndexUsage[]>([])
  const [missingIndexes, setMissingIndexes] = useState<MissingIndex[]>([])
  const [connectionStats, setConnectionStats] = useState<ConnectionStat[]>([])

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [queries, sizes, indexes, missing, connections] = await Promise.all([
        QueryOptimizationService.getSlowQueries(1000),
        QueryOptimizationService.getTableSizes(),
        QueryOptimizationService.getIndexUsage(),
        QueryOptimizationService.findMissingIndexes(),
        QueryOptimizationService.getConnectionStats(),
      ])

      setSlowQueries(queries)
      setTableSizes(sizes)
      setIndexUsage(indexes)
      setMissingIndexes(missing.filter(idx => idx.recommendation !== 'OK'))
      setConnectionStats(connections)
    } catch (error) {
      console.error('Error loading optimization data:', error)
      setMessage({ type: 'error', text: 'Failed to load optimization data' })
    } finally {
      setLoading(false)
    }
  }

  const handleRefreshViews = async () => {
    setRefreshing(true)
    try {
      const result = await QueryOptimizationService.refreshAllMaterializedViews()
      setMessage({ type: 'success', text: result })
    } catch (error) {
      console.error('Error refreshing views:', error)
      setMessage({ type: 'error', text: 'Failed to refresh materialized views' })
    } finally {
      setRefreshing(false)
    }
  }

  const handleMaintenance = async () => {
    setRefreshing(true)
    try {
      const result = await QueryOptimizationService.performDatabaseMaintenance()
      setMessage({ type: 'success', text: 'Database maintenance completed' })
    } catch (error) {
      console.error('Error performing maintenance:', error)
      setMessage({ type: 'error', text: 'Failed to perform database maintenance' })
    } finally {
      setRefreshing(false)
    }
  }

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms.toFixed(2)} ms`
    return `${(ms / 1000).toFixed(2)} s`
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 4 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
          <Typography variant="h4" component="h1">
            Database Optimization
          </Typography>
          <Box display="flex" gap={2}>
            <Button
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={loadData}
              disabled={refreshing}
            >
              Refresh Data
            </Button>
            <Button
              variant="contained"
              startIcon={<RefreshIcon />}
              onClick={handleRefreshViews}
              disabled={refreshing}
            >
              Refresh Views
            </Button>
            <Button
              variant="contained"
              color="secondary"
              onClick={handleMaintenance}
              disabled={refreshing}
            >
              Run Maintenance
            </Button>
          </Box>
        </Box>

        {message && (
          <Alert severity={message.type} onClose={() => setMessage(null)} sx={{ mb: 3 }}>
            {message.text}
          </Alert>
        )}

        {/* Summary Cards */}
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" gap={2}>
                  <SpeedIcon color="primary" fontSize="large" />
                  <Box>
                    <Typography variant="h4">{slowQueries.length}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Slow Queries
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" gap={2}>
                  <StorageIcon color="success" fontSize="large" />
                  <Box>
                    <Typography variant="h4">{tableSizes.length}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Tables
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" gap={2}>
                  <AssessmentIcon color="info" fontSize="large" />
                  <Box>
                    <Typography variant="h4">{indexUsage.length}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Indexes
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" gap={2}>
                  <WarningIcon color="warning" fontSize="large" />
                  <Box>
                    <Typography variant="h4">{missingIndexes.length}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Missing Indexes
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Tabs */}
        <Paper>
          <Tabs value={tabValue} onChange={(e, v) => setTabValue(v)}>
            <Tab label="Slow Queries" />
            <Tab label="Table Sizes" />
            <Tab label="Index Usage" />
            <Tab label="Missing Indexes" />
            <Tab label="Connections" />
          </Tabs>

          {/* Slow Queries Tab */}
          <TabPanel value={tabValue} index={0}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Query</TableCell>
                    <TableCell align="right">Calls</TableCell>
                    <TableCell align="right">Mean Time</TableCell>
                    <TableCell align="right">Max Time</TableCell>
                    <TableCell align="right">Total Time</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {slowQueries.map((query, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontFamily: 'monospace', maxWidth: 600 }}>
                          {query.query.substring(0, 100)}...
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{query.calls}</TableCell>
                      <TableCell align="right">{formatDuration(query.mean_time)}</TableCell>
                      <TableCell align="right">{formatDuration(query.max_time)}</TableCell>
                      <TableCell align="right">{formatDuration(query.total_time)}</TableCell>
                    </TableRow>
                  ))}
                  {slowQueries.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        No slow queries found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Table Sizes Tab */}
          <TabPanel value={tabValue} index={1}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Table Name</TableCell>
                    <TableCell align="right">Row Count</TableCell>
                    <TableCell align="right">Table Size</TableCell>
                    <TableCell align="right">Indexes Size</TableCell>
                    <TableCell align="right">Total Size</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {tableSizes.map((table, index) => (
                    <TableRow key={index}>
                      <TableCell>{table.table_name}</TableCell>
                      <TableCell align="right">{table.row_count.toLocaleString()}</TableCell>
                      <TableCell align="right">{table.table_size}</TableCell>
                      <TableCell align="right">{table.indexes_size}</TableCell>
                      <TableCell align="right">
                        <strong>{table.total_size}</strong>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Index Usage Tab */}
          <TabPanel value={tabValue} index={2}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Table Name</TableCell>
                    <TableCell>Index Name</TableCell>
                    <TableCell align="right">Scans</TableCell>
                    <TableCell align="right">Rows Read</TableCell>
                    <TableCell align="right">Rows Fetched</TableCell>
                    <TableCell align="right">Size</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {indexUsage.map((index, idx) => (
                    <TableRow key={idx}>
                      <TableCell>{index.table_name}</TableCell>
                      <TableCell>{index.index_name}</TableCell>
                      <TableCell align="right">
                        {index.index_scans === 0 ? (
                          <Chip label="Unused" size="small" color="warning" />
                        ) : (
                          index.index_scans.toLocaleString()
                        )}
                      </TableCell>
                      <TableCell align="right">{index.rows_read.toLocaleString()}</TableCell>
                      <TableCell align="right">{index.rows_fetched.toLocaleString()}</TableCell>
                      <TableCell align="right">{index.index_size}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Missing Indexes Tab */}
          <TabPanel value={tabValue} index={3}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Table Name</TableCell>
                    <TableCell align="right">Sequential Scans</TableCell>
                    <TableCell align="right">Rows Read</TableCell>
                    <TableCell align="right">Index Scans</TableCell>
                    <TableCell align="right">Rows in Table</TableCell>
                    <TableCell>Recommendation</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {missingIndexes.map((table, index) => (
                    <TableRow key={index}>
                      <TableCell>{table.table_name}</TableCell>
                      <TableCell align="right">{table.seq_scans.toLocaleString()}</TableCell>
                      <TableCell align="right">{table.seq_rows_read.toLocaleString()}</TableCell>
                      <TableCell align="right">{table.index_scans.toLocaleString()}</TableCell>
                      <TableCell align="right">{table.rows_in_table.toLocaleString()}</TableCell>
                      <TableCell>
                        <Chip label={table.recommendation} size="small" color="warning" />
                      </TableCell>
                    </TableRow>
                  ))}
                  {missingIndexes.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} align="center">
                        No missing indexes detected
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Connections Tab */}
          <TabPanel value={tabValue} index={4}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Database</TableCell>
                    <TableCell>Username</TableCell>
                    <TableCell>Application</TableCell>
                    <TableCell>Client Address</TableCell>
                    <TableCell>State</TableCell>
                    <TableCell align="right">Connections</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {connectionStats.map((conn, index) => (
                    <TableRow key={index}>
                      <TableCell>{conn.database}</TableCell>
                      <TableCell>{conn.username}</TableCell>
                      <TableCell>{conn.application_name}</TableCell>
                      <TableCell>{conn.client_addr}</TableCell>
                      <TableCell>
                        <Chip
                          label={conn.state}
                          size="small"
                          color={conn.state === 'active' ? 'success' : 'default'}
                        />
                      </TableCell>
                      <TableCell align="right">{conn.connection_count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
        </Paper>
      </Box>
    </Container>
  )
}
