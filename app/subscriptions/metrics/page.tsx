// @ts-nocheck
'use client';

/**
 * Subscription Metrics Dashboard
 * Displays MRR, churn rate, customer lifetime value, and other KPIs
 * Requirements: 18.6
 */

import { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Grid,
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
  Chip
} from '@mui/material';
import {
  TrendingUp,
  TrendingDown,
  People,
  AttachMoney,
  ShowChart,
  PersonOff
} from '@mui/icons-material';
// Chart.js imports - install with: npm install chart.js react-chartjs-2
// import { Line, Bar } from 'react-chartjs-2';
// import {
//   Chart as ChartJS,
//   CategoryScale,
//   LinearScale,
//   PointElement,
//   LineElement,
//   BarElement,
//   Title,
//   Tooltip,
//   Legend
// } from 'chart.js';

// ChartJS.register(
//   CategoryScale,
//   LinearScale,
//   PointElement,
//   LineElement,
//   BarElement,
//   Title,
//   Tooltip,
//   Legend
// );

// Placeholder components until chart.js is installed
const Line = ({ data, options }: any) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
    <Typography color="textSecondary">
      Install chart.js and react-chartjs-2 to view charts
    </Typography>
  </Box>
);

const Bar = ({ data, options }: any) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
    <Typography color="textSecondary">
      Install chart.js and react-chartjs-2 to view charts
    </Typography>
  </Box>
);

interface MetricCardProps {
  title: string;
  value: string | number;
  change?: number;
  icon: React.ReactNode;
  color: string;
}

function MetricCard({ title, value, change, icon, color }: MetricCardProps) {
  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box>
            <Typography color="textSecondary" gutterBottom variant="body2">
              {title}
            </Typography>
            <Typography variant="h4" component="div">
              {value}
            </Typography>
            {change !== undefined && (
              <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
                {change >= 0 ? (
                  <TrendingUp fontSize="small" color="success" />
                ) : (
                  <TrendingDown fontSize="small" color="error" />
                )}
                <Typography
                  variant="body2"
                  color={change >= 0 ? 'success.main' : 'error.main'}
                  ml={0.5}
                >
                  {Math.abs(change).toFixed(2)}%
                </Typography>
              </Box>
            )}
          </Box>
          <Box
            sx={{
              backgroundColor: `${color}20`,
              borderRadius: 2,
              p: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {icon}
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function SubscriptionMetricsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState(0);
  
  const [currentMetrics, setCurrentMetrics] = useState<any>(null);
  const [mrrTrend, setMrrTrend] = useState<any[]>([]);
  const [mrrBreakdown, setMrrBreakdown] = useState<any>(null);
  const [churnAnalysis, setChurnAnalysis] = useState<any>(null);
  const [clvData, setClvData] = useState<any[]>([]);

  useEffect(() => {
    fetchMetrics();
  }, []);

  const fetchMetrics = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch current metrics
      const currentRes = await fetch('/api/subscriptions/metrics?type=current');
      if (!currentRes.ok) throw new Error('Failed to fetch current metrics');
      const current = await currentRes.json();
      setCurrentMetrics(current);

      // Fetch MRR trend
      const trendRes = await fetch('/api/subscriptions/metrics?type=trend&months=12');
      if (!trendRes.ok) throw new Error('Failed to fetch MRR trend');
      const trend = await trendRes.json();
      setMrrTrend(trend);

      // Fetch MRR breakdown
      const breakdownRes = await fetch('/api/subscriptions/metrics?type=breakdown');
      if (!breakdownRes.ok) throw new Error('Failed to fetch MRR breakdown');
      const breakdown = await breakdownRes.json();
      setMrrBreakdown(breakdown);

      // Fetch churn analysis
      const churnRes = await fetch('/api/subscriptions/metrics?type=churn&period=month');
      if (!churnRes.ok) throw new Error('Failed to fetch churn analysis');
      const churn = await churnRes.json();
      setChurnAnalysis(churn);

      // Fetch CLV data
      const clvRes = await fetch('/api/subscriptions/metrics?type=clv');
      if (!clvRes.ok) throw new Error('Failed to fetch CLV data');
      const clv = await clvRes.json();
      setClvData(clv);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch metrics');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box p={3}>
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }

  const mrrChartData = {
    labels: mrrTrend.map(d => new Date(d.date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })),
    datasets: [
      {
        label: 'MRR',
        data: mrrTrend.map(d => d.mrr),
        borderColor: 'rgb(75, 192, 192)',
        backgroundColor: 'rgba(75, 192, 192, 0.2)',
        tension: 0.4
      }
    ]
  };

  const mrrBreakdownChartData = mrrBreakdown ? {
    labels: ['New MRR', 'Expansion', 'Contraction', 'Churned'],
    datasets: [
      {
        label: 'MRR Changes',
        data: [
          mrrBreakdown.new_mrr,
          mrrBreakdown.expansion_mrr,
          -mrrBreakdown.contraction_mrr,
          -mrrBreakdown.churned_mrr
        ],
        backgroundColor: [
          'rgba(75, 192, 192, 0.6)',
          'rgba(54, 162, 235, 0.6)',
          'rgba(255, 206, 86, 0.6)',
          'rgba(255, 99, 132, 0.6)'
        ]
      }
    ]
  } : null;

  return (
    <Box p={3}>
      <Typography variant="h4" gutterBottom>
        Subscription Metrics
      </Typography>

      {/* Key Metrics Cards */}
      <Grid container spacing={3} mb={4}>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard
            title="Monthly Recurring Revenue"
            value={formatCurrency(currentMetrics?.mrr || 0)}
            change={currentMetrics?.growth_rate}
            icon={<AttachMoney sx={{ color: '#4caf50', fontSize: 32 }} />}
            color="#4caf50"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard
            title="Annual Recurring Revenue"
            value={formatCurrency(currentMetrics?.arr || 0)}
            icon={<ShowChart sx={{ color: '#2196f3', fontSize: 32 }} />}
            color="#2196f3"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard
            title="Active Subscriptions"
            value={currentMetrics?.active_subscriptions || 0}
            icon={<People sx={{ color: '#ff9800', fontSize: 32 }} />}
            color="#ff9800"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard
            title="Churn Rate"
            value={`${(currentMetrics?.churn_rate || 0).toFixed(2)}%`}
            icon={<PersonOff sx={{ color: '#f44336', fontSize: 32 }} />}
            color="#f44336"
          />
        </Grid>
      </Grid>

      {/* Tabs for different views */}
      <Card>
        <Tabs value={activeTab} onChange={(_, newValue) => setActiveTab(newValue)}>
          <Tab label="MRR Trend" />
          <Tab label="MRR Breakdown" />
          <Tab label="Churn Analysis" />
          <Tab label="Customer Lifetime Value" />
        </Tabs>

        <CardContent>
          {/* MRR Trend Tab */}
          {activeTab === 0 && (
            <Box>
              <Typography variant="h6" gutterBottom>
                MRR Trend (Last 12 Months)
              </Typography>
              <Box height={400}>
                <Line
                  data={mrrChartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: 'top' as const,
                      },
                      title: {
                        display: false
                      }
                    },
                    scales: {
                      y: {
                        beginAtZero: true,
                        ticks: {
                          callback: (value: any) => formatCurrency(Number(value))
                        }
                      }
                    }
                  }}
                />
              </Box>
            </Box>
          )}

          {/* MRR Breakdown Tab */}
          {activeTab === 1 && mrrBreakdown && (
            <Box>
              <Typography variant="h6" gutterBottom>
                MRR Breakdown - {mrrBreakdown.date}
              </Typography>
              <Grid container spacing={3} mb={3}>
                <Grid item xs={12} sm={6} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography color="textSecondary" variant="body2">New MRR</Typography>
                    <Typography variant="h6" color="success.main">
                      {formatCurrency(mrrBreakdown.new_mrr)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography color="textSecondary" variant="body2">Expansion MRR</Typography>
                    <Typography variant="h6" color="info.main">
                      {formatCurrency(mrrBreakdown.expansion_mrr)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography color="textSecondary" variant="body2">Contraction MRR</Typography>
                    <Typography variant="h6" color="warning.main">
                      -{formatCurrency(mrrBreakdown.contraction_mrr)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography color="textSecondary" variant="body2">Churned MRR</Typography>
                    <Typography variant="h6" color="error.main">
                      -{formatCurrency(mrrBreakdown.churned_mrr)}
                    </Typography>
                  </Paper>
                </Grid>
              </Grid>
              {mrrBreakdownChartData && (
                <Box height={400}>
                  <Bar
                    data={mrrBreakdownChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: {
                          display: false
                        }
                      },
                      scales: {
                        y: {
                          ticks: {
                            callback: (value: any) => formatCurrency(Number(value))
                          }
                        }
                      }
                    }}
                  />
                </Box>
              )}
            </Box>
          )}

          {/* Churn Analysis Tab */}
          {activeTab === 2 && churnAnalysis && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Churn Analysis - {churnAnalysis.period}
              </Typography>
              <Grid container spacing={3}>
                <Grid item xs={12} md={6}>
                  <TableContainer component={Paper}>
                    <Table>
                      <TableBody>
                        <TableRow>
                          <TableCell>Customers at Start</TableCell>
                          <TableCell align="right">{churnAnalysis.total_customers_start}</TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>New Customers</TableCell>
                          <TableCell align="right">
                            <Chip label={`+${churnAnalysis.new_customers}`} color="success" size="small" />
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>Churned Customers</TableCell>
                          <TableCell align="right">
                            <Chip label={`-${churnAnalysis.churned_customers}`} color="error" size="small" />
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell><strong>Customers at End</strong></TableCell>
                          <TableCell align="right"><strong>{churnAnalysis.total_customers_end}</strong></TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>Churn Rate</TableCell>
                          <TableCell align="right">
                            <Typography color="error.main">
                              {churnAnalysis.churn_rate.toFixed(2)}%
                            </Typography>
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>Retention Rate</TableCell>
                          <TableCell align="right">
                            <Typography color="success.main">
                              {churnAnalysis.retention_rate.toFixed(2)}%
                            </Typography>
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>Revenue Churn</TableCell>
                          <TableCell align="right">
                            <Typography color="error.main">
                              {formatCurrency(churnAnalysis.revenue_churn)}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Grid>
              </Grid>
            </Box>
          )}

          {/* Customer Lifetime Value Tab */}
          {activeTab === 3 && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Top Customers by Lifetime Value
              </Typography>
              <Typography variant="body2" color="textSecondary" mb={2}>
                Average CLV: {formatCurrency(currentMetrics?.avg_customer_lifetime_value || 0)}
              </Typography>
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Customer</TableCell>
                      <TableCell align="right">Total Revenue</TableCell>
                      <TableCell align="right">Subscription Months</TableCell>
                      <TableCell align="right">Avg Monthly Revenue</TableCell>
                      <TableCell align="right">Lifetime Value</TableCell>
                      <TableCell align="right">Churn Risk</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {clvData.slice(0, 10).map((customer) => (
                      <TableRow key={customer.customer_id}>
                        <TableCell>{customer.customer_name}</TableCell>
                        <TableCell align="right">{formatCurrency(customer.total_revenue)}</TableCell>
                        <TableCell align="right">{customer.subscription_months}</TableCell>
                        <TableCell align="right">{formatCurrency(customer.avg_monthly_revenue)}</TableCell>
                        <TableCell align="right">
                          <strong>{formatCurrency(customer.lifetime_value)}</strong>
                        </TableCell>
                        <TableCell align="right">
                          <Chip
                            label={`${(customer.churn_probability * 100).toFixed(0)}%`}
                            color={customer.churn_probability > 0.5 ? 'error' : 'success'}
                            size="small"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
