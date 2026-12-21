'use client';

/**
 * AI-Powered Business Intelligence Dashboard
 * 
 * Enhanced dashboard with modern UI/UX featuring:
 * - Beautiful data visualizations
 * - Interactive metric cards
 * - Real-time insights
 * - Responsive design
 * - Smooth animations
 * 
 * Requirements: 9.3, 9.4
 */

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  Button,
  Chip,
  IconButton,
  Paper,
  LinearProgress,
  Tooltip,
  Tabs,
  Tab,
  Avatar,
  Divider,
  Stack,
  alpha,
  useTheme
} from '@mui/material';
import {
  TrendingUp,
  TrendingDown,
  Remove,
  Refresh,
  Analytics,
  AttachMoney,
  Inventory,
  AccountBalance,
  Insights,
  Warning,
  CheckCircle,
  ArrowForward,
  MoreVert,
  Download,
  FilterList,
  Timeline,
  BarChart,
  PieChart
} from '@mui/icons-material';
import {
  businessIntelligenceService,
  type DashboardMetrics,
  type BusinessInsight
} from '@/lib/services/ai/business-intelligence';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { MainLayout } from '@/components/layout';

// ============================================================================
// Main Dashboard Component
// ============================================================================

export default function AIBusinessDashboard() {
  const router = useRouter();
  const theme = useTheme();
  const { user, loading: authLoading, sellerDetails } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [insights, setInsights] = useState<BusinessInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<'today' | 'week' | 'month'>('today');
  const [language, setLanguage] = useState('en');
  const [activeTab, setActiveTab] = useState(0);

  // Load dashboard data
  const loadDashboard = useCallback(async (silent = false) => {
    // Wait for auth to finish loading
    if (authLoading) {
      return;
    }

    // Require user to be logged in - no mock data
    if (!user?.id) {
      setError('Please log in to view the Business Intelligence Dashboard');
      setLoading(false);
      return;
    }

    // Get company_id from user or use user.id as fallback for single-user businesses
    const companyId = sellerId || user.id;

    try {
      if (!silent) {
        setLoading(true);
        setRefreshing(false);
      } else {
        setRefreshing(true);
      }
      setError(null);

      const userId = user.id;

      const [metricsData, insightsData] = await Promise.all([
        businessIntelligenceService.generateDashboard(userId, companyId, selectedPeriod),
        businessIntelligenceService.generateInsights(companyId, 'daily', language)
      ]);

      setMetrics(metricsData);
      setInsights(insightsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, authLoading, selectedPeriod, language]);

  useEffect(() => {
    // Only load dashboard when auth is ready and we have a user
    if (!authLoading && user?.id) {
      loadDashboard();
    }

    // Set up auto-refresh every 5 minutes (only if user is logged in)
    let interval: NodeJS.Timeout | null = null;
    if (!authLoading && user?.id) {
      interval = setInterval(() => {
        loadDashboard(true);
      }, 5 * 60 * 1000);
    }

    return () => {
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [loadDashboard, authLoading, user?.id, selectedPeriod, language]); // Include loadDashboard for lint compliance

  const handleRefresh = () => {
    loadDashboard();
  };

  const handlePeriodChange = (period: 'today' | 'week' | 'month') => {
    setSelectedPeriod(period);
  };

  // Show loading while auth is initializing
  if (authLoading) {
    return (
      <MainLayout>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
          <Box sx={{ textAlign: 'center' }}>
            <LinearProgress sx={{ width: 300, mb: 2 }} />
            <Typography variant="body1" color="text.secondary">
              Loading...
            </Typography>
          </Box>
        </Box>
      </MainLayout>
    );
  }

  // Show error if user is not logged in (only after auth has finished loading)
  if (!user?.id) {
    return (
      <MainLayout>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
          <Card sx={{ p: 4, textAlign: 'center', maxWidth: 500 }}>
            <Warning color="warning" sx={{ fontSize: 48, mb: 2 }} />
            <Typography variant="h6" color="text.primary" gutterBottom>
              Authentication Required
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Please log in to view the Business Intelligence Dashboard
            </Typography>
            <Button variant="contained" onClick={() => router.push('/login')}>
              Go to Login
            </Button>
          </Card>
        </Box>
      </MainLayout>
    );
  }

  if (loading && !metrics) {
    return (
      <MainLayout>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
          <Box sx={{ textAlign: 'center' }}>
            <LinearProgress sx={{ width: 300, mb: 2 }} />
            <Typography variant="body1" color="text.secondary">
              Loading dashboard...
            </Typography>
          </Box>
        </Box>
      </MainLayout>
    );
  }

  if (error) {
    return (
      <MainLayout>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
          <Card sx={{ p: 4, textAlign: 'center', maxWidth: 500 }}>
            <Warning color="error" sx={{ fontSize: 48, mb: 2 }} />
            <Typography variant="h6" color="error" gutterBottom>
              Error Loading Dashboard
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              {error}
            </Typography>
            <Button variant="contained" onClick={handleRefresh} startIcon={<Refresh />}>
              Retry
            </Button>
          </Card>
        </Box>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <Box sx={{ p: { xs: 2, sm: 3, md: 4 } }}>
        {/* Header Section */}
        <Box sx={{ mb: 4 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2 }}>
            <Box>
              <Typography variant="h4" fontWeight="bold" gutterBottom>
                {language === 'hi' ? 'व्यवसाय डैशबोर्ड' : 'Business Intelligence Dashboard'}
              </Typography>
              <Typography variant="body1" color="text.secondary">
                {language === 'hi'
                  ? 'AI-संचालित व्यवसाय अंतर्दृष्टि और विश्लेषण'
                  : 'AI-powered business insights and analytics'}
              </Typography>
            </Box>

            <Stack direction="row" spacing={2} alignItems="center">
              {/* Period Selector */}
              <Tabs
                value={selectedPeriod === 'today' ? 0 : selectedPeriod === 'week' ? 1 : 2}
                onChange={(_, newValue) => {
                  const periods: ('today' | 'week' | 'month')[] = ['today', 'week', 'month'];
                  handlePeriodChange(periods[newValue]);
                }}
                sx={{ minHeight: 40 }}
              >
                <Tab label={language === 'hi' ? 'आज' : 'Today'} sx={{ minHeight: 40, px: 2 }} />
                <Tab label={language === 'hi' ? 'इस सप्ताह' : 'This Week'} sx={{ minHeight: 40, px: 2 }} />
                <Tab label={language === 'hi' ? 'इस महीने' : 'This Month'} sx={{ minHeight: 40, px: 2 }} />
              </Tabs>

              {/* Language Toggle */}
              <Chip
                label={language === 'en' ? 'EN' : 'HI'}
                onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
                color="primary"
                variant="outlined"
                sx={{ cursor: 'pointer' }}
              />

              {/* Refresh Button */}
              <Tooltip title="Refresh">
                <IconButton
                  onClick={handleRefresh}
                  disabled={refreshing}
                  color="primary"
                  sx={{
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                    '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.2) }
                  }}
                >
                  <Refresh sx={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
                </IconButton>
              </Tooltip>

              {/* Export Button */}
              <Tooltip title="Export Data">
                <IconButton
                  color="primary"
                  sx={{
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                    '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.2) }
                  }}
                >
                  <Download />
                </IconButton>
              </Tooltip>
            </Stack>
          </Box>

          {/* Refresh Indicator */}
          {refreshing && (
            <LinearProgress sx={{ mt: 2, height: 2 }} />
          )}
        </Box>

        {/* Critical Alerts Banner */}
        {metrics && (metrics.criticalAlerts > 0 || metrics.pendingActions > 0) && (
          <Card
            sx={{
              mb: 4,
              bgcolor: alpha(theme.palette.warning.main, 0.1),
              borderLeft: `4px solid ${theme.palette.warning.main}`,
              borderRadius: 2
            }}
          >
            <CardContent>
              <Stack direction="row" spacing={2} alignItems="center">
                <Warning color="warning" sx={{ fontSize: 32 }} />
                <Box sx={{ flex: 1 }}>
                  <Typography variant="h6" fontWeight="bold" color="warning.main" gutterBottom>
                    {language === 'hi' ? 'ध्यान देने की आवश्यकता' : 'Attention Required'}
                  </Typography>
                  <Stack direction="row" spacing={2} flexWrap="wrap">
                    {metrics.criticalAlerts > 0 && (
                      <Chip
                        label={`${metrics.criticalAlerts} ${language === 'hi' ? 'महत्वपूर्ण अलर्ट' : 'Critical Alerts'}`}
                        color="warning"
                        size="small"
                      />
                    )}
                    {metrics.pendingActions > 0 && (
                      <Chip
                        label={`${metrics.pendingActions} ${language === 'hi' ? 'लंबित कार्य' : 'Pending Actions'}`}
                        color="warning"
                        variant="outlined"
                        size="small"
                      />
                    )}
                  </Stack>
                </Box>
                <Button
                  variant="outlined"
                  color="warning"
                  endIcon={<ArrowForward />}
                  onClick={() => router.push('/alerts')}
                >
                  {language === 'hi' ? 'देखें' : 'View'}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        )}

        {/* Key Metrics Grid */}
        {metrics && (
          <Grid container spacing={3} sx={{ mb: 4 }}>
            <Grid item xs={12} sm={6} lg={3}>
              <MetricCard
                title={language === 'hi' ? 'बिक्री' : 'Sales'}
                value={formatNumber(metrics.dailySales)}
                currency="₹"
                trend={metrics.salesTrend}
                trendValue={metrics.salesTrendPercentage}
                icon={<AttachMoney />}
                color="primary"
                onClick={() => router.push('/sales/dashboard')}
                subtitle={language === 'hi' ? 'आज की बिक्री' : 'Today\'s Sales'}
              />
            </Grid>

            <Grid item xs={12} sm={6} lg={3}>
              <MetricCard
                title={language === 'hi' ? 'लाभ मार्जिन' : 'Profit Margin'}
                value={metrics.profitMargin.toFixed(1)}
                suffix="%"
                trend={metrics.profitTrend}
                trendValue={metrics.profitTrendPercentage}
                icon={<TrendingUp />}
                color="success"
                onClick={() => router.push('/finance/reports/profit-loss')}
                subtitle={language === 'hi' ? 'शुद्ध लाभ' : 'Net Profit'}
              />
            </Grid>

            <Grid item xs={12} sm={6} lg={3}>
              <MetricCard
                title={language === 'hi' ? 'स्टॉक मूल्य' : 'Inventory Value'}
                value={formatNumber(metrics.inventoryValue)}
                currency="₹"
                icon={<Inventory />}
                color="warning"
                onClick={() => router.push('/inventory/dashboard')}
                subtitle={`${metrics.slowMovingItems} ${language === 'hi' ? 'धीमी गति वाले आइटम' : 'slow-moving items'}`}
              />
            </Grid>

            <Grid item xs={12} sm={6} lg={3}>
              <MetricCard
                title={language === 'hi' ? 'नकद स्थिति' : 'Cash Position'}
                value={formatNumber(metrics.cashPosition)}
                currency="₹"
                icon={<AccountBalance />}
                color="info"
                onClick={() => router.push('/finance/cash-flow')}
                subtitle={`DSO: ${metrics.dso} ${language === 'hi' ? 'दिन' : 'days'}`}
              />
            </Grid>
          </Grid>
        )}

        {/* Tabs for Insights and Performance */}
        <Box sx={{ mb: 3 }}>
          <Tabs value={activeTab} onChange={(_, newValue) => setActiveTab(newValue)}>
            <Tab
              icon={<Insights />}
              iconPosition="start"
              label={language === 'hi' ? 'AI अंतर्दृष्टि' : 'AI Insights'}
            />
            <Tab
              icon={<BarChart />}
              iconPosition="start"
              label={language === 'hi' ? 'प्रदर्शन' : 'Performance'}
            />
          </Tabs>
        </Box>

        {/* AI Insights Tab */}
        {activeTab === 0 && (
          <Box sx={{ mb: 4 }}>
            {insights.length === 0 ? (
              <Card>
                <CardContent sx={{ textAlign: 'center', py: 6 }}>
                  <CheckCircle sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
                  <Typography variant="h6" color="text.secondary" gutterBottom>
                    {language === 'hi' ? 'कोई नई अंतर्दृष्टि नहीं' : 'No New Insights'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {language === 'hi'
                      ? 'सभी मेट्रिक्स सामान्य सीमा के भीतर हैं'
                      : 'All metrics are within normal ranges'}
                  </Typography>
                </CardContent>
              </Card>
            ) : (
              <Grid container spacing={3}>
                {insights.map((insight) => (
                  <Grid item xs={12} md={6} key={insight.id}>
                    <InsightCard insight={insight} language={language} />
                  </Grid>
                ))}
              </Grid>
            )}
          </Box>
        )}

        {/* Performance Tab */}
        {activeTab === 1 && metrics && (
          <Grid container spacing={3}>
            {/* Top Products */}
            <Grid item xs={12} lg={6}>
              <PerformanceCard
                title={language === 'hi' ? 'शीर्ष उत्पाद' : 'Top Products'}
                icon={<Inventory />}
                items={metrics.topProducts.map((product, index) => ({
                  id: product.id,
                  name: product.name,
                  value: product.revenue,
                  subtitle: `${product.quantity} ${language === 'hi' ? 'इकाइयाँ' : 'units'}`,
                  rank: index + 1
                }))}
                formatValue={(val) => {
                  // Ensure we always use ₹, replace any $ symbols
                  const formatted = formatNumber(val);
                  return `₹${formatted}`.replace(/\$/g, '₹');
                }}
                onClick={(id) => router.push(`/products/${id}`)}
              />
            </Grid>

            {/* Top Customers */}
            <Grid item xs={12} lg={6}>
              <PerformanceCard
                title={language === 'hi' ? 'शीर्ष ग्राहक' : 'Top Customers'}
                icon={<AccountBalance />}
                items={metrics.topCustomers.map((customer, index) => ({
                  id: customer.id,
                  name: customer.name,
                  value: customer.revenue,
                  subtitle: `${customer.orders} ${language === 'hi' ? 'ऑर्डर' : 'orders'}`,
                  rank: index + 1
                }))}
                formatValue={(val) => {
                  // Ensure we always use ₹, replace any $ symbols
                  const formatted = formatNumber(val);
                  return `₹${formatted}`.replace(/\$/g, '₹');
                }}
                onClick={(id) => router.push(`/customers/${id}`)}
              />
            </Grid>
          </Grid>
        )}
      </Box>

      <style jsx global>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </MainLayout>
  );
}

// ============================================================================
// Enhanced Metric Card Component
// ============================================================================

interface MetricCardProps {
  title: string;
  value: string | number;
  currency?: string;
  suffix?: string;
  subtitle?: string;
  trend?: 'up' | 'down' | 'stable';
  trendValue?: number;
  icon: React.ReactNode;
  color: 'primary' | 'success' | 'warning' | 'info' | 'error';
  onClick?: () => void;
}

function MetricCard({
  title,
  value,
  currency = '',
  suffix = '',
  subtitle,
  trend,
  trendValue,
  icon,
  color,
  onClick
}: MetricCardProps) {
  const theme = useTheme();

  const colorMap = {
    primary: theme.palette.primary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    error: theme.palette.error
  };

  const selectedColor = colorMap[color];

  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Remove;
  const trendColor = trend === 'up' ? 'success.main' : trend === 'down' ? 'error.main' : 'text.secondary';

  return (
    <Card
      sx={{
        height: '100%',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all 0.3s ease',
        position: 'relative',
        overflow: 'hidden',
        '&:hover': onClick ? {
          transform: 'translateY(-4px)',
          boxShadow: theme.shadows[8]
        } : {},
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 4,
          bgcolor: selectedColor.main
        }
      }}
      onClick={onClick}
    >
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
          <Avatar
            sx={{
              bgcolor: alpha(selectedColor.main, 0.1),
              color: selectedColor.main,
              width: 56,
              height: 56
            }}
          >
            {icon}
          </Avatar>
          {trend && trendValue !== undefined && (
            <Chip
              icon={<TrendIcon sx={{ fontSize: 16 }} />}
              label={`${trend === 'up' ? '+' : trend === 'down' ? '-' : ''}${Math.abs(trendValue).toFixed(1)}%`}
              size="small"
              sx={{
                bgcolor: alpha(
                  trend === 'up' ? theme.palette.success.main :
                    trend === 'down' ? theme.palette.error.main :
                      theme.palette.grey[500],
                  0.1
                ),
                color: trendColor,
                fontWeight: 'bold'
              }}
            />
          )}
        </Box>

        <Typography variant="body2" color="text.secondary" gutterBottom>
          {title}
        </Typography>

        <Typography variant="h4" fontWeight="bold" sx={{ mb: 0.5 }}>
          {(() => {
            // Ensure we always use ₹ for currency, never $
            const displayCurrency = currency === '$' ? '₹' : (currency || '');
            const displayValue = typeof value === 'number' ? formatNumber(value) : String(value).replace(/\$/g, '₹');
            return `${displayCurrency}${displayValue}${suffix}`;
          })()}
        </Typography>

        {subtitle && (
          <Typography variant="caption" color="text.secondary">
            {subtitle}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Enhanced Insight Card Component
// ============================================================================

interface InsightCardProps {
  insight: BusinessInsight;
  language: string;
}

function InsightCard({ insight, language }: InsightCardProps) {
  const theme = useTheme();

  const impactColors = {
    high: { border: theme.palette.error.main, bg: alpha(theme.palette.error.main, 0.1) },
    medium: { border: theme.palette.warning.main, bg: alpha(theme.palette.warning.main, 0.1) },
    low: { border: theme.palette.info.main, bg: alpha(theme.palette.info.main, 0.1) }
  };

  const typeIcons = {
    opportunity: <CheckCircle color="success" />,
    risk: <Warning color="error" />,
    trend: <Timeline color="primary" />,
    anomaly: <Analytics color="warning" />
  };

  const typeLabels = {
    opportunity: language === 'hi' ? 'अवसर' : 'Opportunity',
    risk: language === 'hi' ? 'जोखिम' : 'Risk',
    trend: language === 'hi' ? 'ट्रेंड' : 'Trend',
    anomaly: language === 'hi' ? 'असामान्यता' : 'Anomaly'
  };

  const impactLabels = {
    high: language === 'hi' ? 'उच्च' : 'High',
    medium: language === 'hi' ? 'मध्यम' : 'Medium',
    low: language === 'hi' ? 'कम' : 'Low'
  };

  const color = impactColors[insight.impact];

  return (
    <Card
      sx={{
        height: '100%',
        borderLeft: `4px solid ${color.border}`,
        bgcolor: color.bg,
        transition: 'all 0.3s ease',
        '&:hover': {
          boxShadow: theme.shadows[8],
          transform: 'translateY(-2px)'
        }
      }}
    >
      <CardContent>
        <Stack spacing={2}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {typeIcons[insight.type]}
              <Chip
                label={typeLabels[insight.type]}
                size="small"
                sx={{ fontWeight: 'bold' }}
              />
            </Box>
            <Stack direction="row" spacing={1} alignItems="center">
              <Chip
                label={impactLabels[insight.impact]}
                size="small"
                color={insight.impact === 'high' ? 'error' : insight.impact === 'medium' ? 'warning' : 'info'}
                variant="outlined"
              />
              <Chip
                label={`${Math.round(insight.confidence * 100)}%`}
                size="small"
                sx={{ fontWeight: 'bold' }}
              />
            </Stack>
          </Box>

          <Typography variant="h6" fontWeight="bold" gutterBottom>
            {insight.title}
          </Typography>

          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
            {insight.description}
          </Typography>

          {insight.actionable && insight.recommendedAction && (
            <Paper
              sx={{
                p: 2,
                bgcolor: 'background.paper',
                border: `1px solid ${alpha(theme.palette.divider, 0.5)}`
              }}
            >
              <Stack direction="row" spacing={1} alignItems="flex-start">
                <Insights color="primary" sx={{ fontSize: 20, mt: 0.5 }} />
                <Box>
                  <Typography variant="caption" fontWeight="bold" color="primary" gutterBottom>
                    {language === 'hi' ? 'सुझाया गया कार्य' : 'Recommended Action'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {insight.recommendedAction}
                  </Typography>
                </Box>
              </Stack>
            </Paper>
          )}

          <Typography variant="caption" color="text.secondary">
            {new Date(insight.timestamp).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-US')}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Performance Card Component
// ============================================================================

interface PerformanceItem {
  id: string;
  name: string;
  value: number;
  subtitle?: string;
  rank: number;
}

interface PerformanceCardProps {
  title: string;
  icon: React.ReactNode;
  items: PerformanceItem[];
  formatValue: (value: number) => string;
  onClick?: (id: string) => void;
}

function PerformanceCard({ title, icon, items, formatValue, onClick }: PerformanceCardProps) {
  const theme = useTheme();

  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 3 }}>
          {icon}
          <Typography variant="h6" fontWeight="bold">
            {title}
          </Typography>
        </Stack>

        <Divider sx={{ mb: 2 }} />

        <Stack spacing={2}>
          {items.map((item, index) => (
            <Paper
              key={item.id}
              sx={{
                p: 2,
                cursor: onClick ? 'pointer' : 'default',
                transition: 'all 0.2s ease',
                bgcolor: index === 0 ? alpha(theme.palette.primary.main, 0.05) : 'transparent',
                border: index === 0 ? `2px solid ${theme.palette.primary.main}` : '1px solid transparent',
                '&:hover': onClick ? {
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                  transform: 'translateX(4px)'
                } : {}
              }}
              onClick={() => onClick?.(item.id)}
            >
              <Stack direction="row" spacing={2} alignItems="center">
                <Avatar
                  sx={{
                    bgcolor: index < 3 ? theme.palette.primary.main : 'grey.300',
                    color: index < 3 ? 'white' : 'text.secondary',
                    width: 40,
                    height: 40,
                    fontWeight: 'bold'
                  }}
                >
                  #{item.rank}
                </Avatar>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="subtitle1" fontWeight="bold">
                    {item.name}
                  </Typography>
                  {item.subtitle && (
                    <Typography variant="caption" color="text.secondary">
                      {item.subtitle}
                    </Typography>
                  )}
                </Box>
                <Typography variant="h6" fontWeight="bold" color="primary">
                  {formatValue(item.value)}
                </Typography>
              </Stack>
            </Paper>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Helper Functions
// ============================================================================

function formatNumber(num: number): string {
  // Ensure we have a valid number
  if (isNaN(num) || num === null || num === undefined) {
    return '0';
  }

  // Indian number format (lakhs, crores)
  // Always return plain number without currency symbol (currency is added separately)
  if (num >= 10000000) {
    return `${(num / 10000000).toFixed(2)}Cr`;
  } else if (num >= 100000) {
    return `${(num / 100000).toFixed(2)}L`;
  } else if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`;
  }
  return num.toFixed(0);
}
