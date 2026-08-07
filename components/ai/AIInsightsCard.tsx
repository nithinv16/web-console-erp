// @ts-nocheck
'use client';

/**
 * AI Insights Card Component
 * 
 * Displays AI-generated business insights and recommendations
 */

import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  Typography,
  Box,
  Chip,
  IconButton,
  Collapse,
  List,
  ListItem,
  ListItemText,
  CircularProgress,
  Alert
} from '@mui/material';
import {
  Psychology,
  ExpandMore,
  ExpandLess,
  Lightbulb,
  Warning,
  TrendingUp,
  TrendingDown
} from '@mui/icons-material';
import { businessIntelligenceService, type BusinessInsight } from '@/lib/services/ai/business-intelligence';
import { useAuth } from '@/contexts/AuthContext';

interface AIInsightsCardProps {
  maxInsights?: number;
  language?: string;
}

export default function AIInsightsCard({ maxInsights = 3, language = 'en' }: AIInsightsCardProps) {
  const { user, loading: authLoading } = useAuth();
  const [insights, setInsights] = useState<BusinessInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // If auth is still loading, wait
    if (authLoading) {
      return;
    }

    // If no user, stop loading
    if (!user?.id) {
      setLoading(false);
      return;
    }

    loadInsights();
  }, [user?.id, authLoading, language]);

  // Safety timeout to prevent infinite loading
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (loading) {
        console.warn('AI Insights loading timed out');
        setLoading(false);
        setError('Insights loading timed out');
      }
    }, 10000);

    return () => clearTimeout(timeout);
  }, [loading]);

  const loadInsights = async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Get insights from business intelligence service with timeout
      const fetchedInsights = await businessIntelligenceService.generateInsights(
        user.id,
        {
          period: 'week',
          categories: ['sales', 'inventory', 'finance', 'customer'],
          maxInsights: maxInsights * 2 // Fetch more to filter
        },
        language
      );

      // Sort by impact and confidence, take top insights
      const sortedInsights = fetchedInsights
        .sort((a, b) => {
          const impactOrder = { high: 3, medium: 2, low: 1 };
          const impactDiff = impactOrder[b.impact] - impactOrder[a.impact];
          if (impactDiff !== 0) return impactDiff;
          return b.confidence - a.confidence;
        })
        .slice(0, maxInsights);

      setInsights(sortedInsights);
    } catch (err) {
      console.error('Error loading AI insights:', err);
      setError('Failed to load insights. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const getInsightIcon = (type: BusinessInsight['type']) => {
    switch (type) {
      case 'opportunity':
        return <TrendingUp color="success" />;
      case 'risk':
        return <Warning color="warning" />;
      case 'trend':
        return <TrendingUp color="info" />;
      case 'anomaly':
        return <Warning color="error" />;
      default:
        return <Lightbulb color="primary" />;
    }
  };

  const getInsightColor = (type: BusinessInsight['type']) => {
    switch (type) {
      case 'opportunity':
        return 'success';
      case 'risk':
        return 'warning';
      case 'trend':
        return 'info';
      case 'anomaly':
        return 'error';
      default:
        return 'default';
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 3 }}>
            <CircularProgress size={24} />
            <Typography variant="body2" color="text.secondary" sx={{ ml: 2 }}>
              Loading AI insights...
            </Typography>
          </Box>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent>
          <Alert severity="error">{error}</Alert>
        </CardContent>
      </Card>
    );
  }

  if (insights.length === 0) {
    return null; // Don't show card if no insights
  }

  const visibleInsights = expanded ? insights : insights.slice(0, 1);

  return (
    <Card>
      <CardHeader
        avatar={<Psychology color="primary" />}
        title="AI Insights"
        subheader="Smart recommendations for your business"
        action={
          insights.length > 1 && (
            <IconButton onClick={() => setExpanded(!expanded)} size="small">
              {expanded ? <ExpandLess /> : <ExpandMore />}
            </IconButton>
          )
        }
      />
      <CardContent>
        <List disablePadding>
          {visibleInsights.map((insight, index) => (
            <React.Fragment key={insight.id}>
              <ListItem
                sx={{
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  py: 1.5,
                  px: 0
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, width: '100%' }}>
                  {getInsightIcon(insight.type)}
                  <Typography variant="subtitle2" fontWeight="medium">
                    {insight.title}
                  </Typography>
                  <Box sx={{ flexGrow: 1 }} />
                  <Chip
                    label={insight.type}
                    size="small"
                    color={getInsightColor(insight.type) as any}
                    sx={{ textTransform: 'capitalize' }}
                  />
                  <Chip
                    label={`${insight.impact} impact`}
                    size="small"
                    variant="outlined"
                    sx={{ textTransform: 'capitalize' }}
                  />
                </Box>
                <ListItemText
                  primary={insight.description}
                  secondary={
                    insight.recommendedAction && (
                      <Typography variant="body2" color="primary" sx={{ mt: 1 }}>
                        💡 {insight.recommendedAction}
                      </Typography>
                    )
                  }
                  sx={{ mt: 0.5 }}
                />
              </ListItem>
              {index < visibleInsights.length - 1 && <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', my: 1 }} />}
            </React.Fragment>
          ))}
        </List>
        {insights.length > 1 && !expanded && (
          <Typography
            variant="caption"
            color="primary"
            sx={{ cursor: 'pointer', mt: 1, display: 'block' }}
            onClick={() => setExpanded(true)}
          >
            + {insights.length - 1} more insight{insights.length - 1 > 1 ? 's' : ''}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

