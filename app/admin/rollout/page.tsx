// @ts-nocheck
'use client';

import { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Button,
  Chip,
  Alert,
  AlertTitle,
  Box,
  CircularProgress,
  Grid,
  Paper,
} from '@mui/material';
import {
  CheckCircle as CheckCircle2,
  Cancel as XCircle,
  Schedule as Clock,
  TrendingUp,
  TrendingDown,
  Warning as AlertTriangle,
  PlayArrow as Play,
  Refresh as RotateCcw,
  ChevronRight,
} from '@mui/icons-material';

interface RolloutPhase {
  name: string;
  percentage: number;
  duration: number;
  status: 'pending' | 'active' | 'completed' | 'failed' | 'rolled_back';
  startedAt?: string;
  completedAt?: string;
}

interface RolloutMetrics {
  phase: string;
  responseTime: {
    p50: number;
    p95: number;
    p99: number;
  };
  cacheHitRate: number;
  errorRate: number;
  monthlyCost: number;
  costPerUser: number;
  uptime: number;
  totalRequests: number;
  timestamp: string;
}

interface RolloutStatus {
  serviceName: string;
  currentPhase: RolloutPhase | null;
  progress: number;
  recentMetrics: RolloutMetrics[];
  config: {
    phases: RolloutPhase[];
    autoAdvance: boolean;
    autoRollback: boolean;
  };
}

export default function RolloutDashboard() {
  const [rollouts, setRollouts] = useState<RolloutStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<any>(null);

  useEffect(() => {
    fetchRolloutStatus();
    const interval = setInterval(fetchRolloutStatus, 30000); // Refresh every 30s
    return () => clearInterval(interval);
  }, []);

  const fetchRolloutStatus = async () => {
    try {
      const response = await fetch('/api/admin/rollout/status');
      const result = await response.json();
      if (result.success) {
        setRollouts(result.data);
      }
    } catch (error) {
      console.error('Error fetching rollout status:', error);
    } finally {
      setLoading(false);
    }
  };

  const evaluatePhase = async (serviceName: string) => {
    try {
      const response = await fetch('/api/admin/rollout/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceName }),
      });
      const result = await response.json();
      if (result.success) {
        setEvaluation({ serviceName, ...result.data });
      }
    } catch (error) {
      console.error('Error evaluating phase:', error);
    }
  };

  const advancePhase = async (serviceName: string) => {
    if (!confirm(`Are you sure you want to advance ${serviceName} to the next phase?`)) {
      return;
    }

    try {
      const response = await fetch('/api/admin/rollout/advance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceName }),
      });
      const result = await response.json();
      if (result.success) {
        alert('Phase advanced successfully');
        fetchRolloutStatus();
      } else {
        alert(`Error: ${result.error}`);
      }
    } catch (error) {
      console.error('Error advancing phase:', error);
      alert('Failed to advance phase');
    }
  };

  const rollback = async (serviceName: string) => {
    const reason = prompt('Enter reason for rollback:');
    if (!reason) return;

    if (!confirm(`Are you sure you want to rollback ${serviceName}?`)) {
      return;
    }

    try {
      const response = await fetch('/api/admin/rollout/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceName,
          reason,
          triggeredBy: 'admin'
        }),
      });
      const result = await response.json();
      if (result.success) {
        alert('Rollback completed successfully');
        fetchRolloutStatus();
      } else {
        alert(`Rollback failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Error executing rollback:', error);
      alert('Failed to execute rollback');
    }
  };


  const formatServiceName = (name: string) => {
    return name.split('-').map(word =>
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <CircularProgress sx={{ mb: 2 }} />
        <Typography>Loading rollout status...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto', p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h4" fontWeight="bold">AWS AI Gradual Rollout</Typography>
          <Typography color="text.secondary">Monitor and manage phased rollout of AWS AI services</Typography>
        </Box>
        <Button onClick={fetchRolloutStatus} variant="outlined">
          Refresh
        </Button>
      </Box>

      {/* Success Criteria Overview */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>Success Criteria</Typography>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            All phases must meet these criteria before advancing
          </Typography>
          <Grid container spacing={2} sx={{ mt: 2 }}>
            <Grid item xs={6} sm={4} md={2}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h5" fontWeight="bold" color="primary">&lt; 500ms</Typography>
                <Typography variant="caption" color="text.secondary">Response Time (p95)</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h5" fontWeight="bold" color="success.main">&gt; 70%</Typography>
                <Typography variant="caption" color="text.secondary">Cache Hit Rate</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h5" fontWeight="bold" color="error">&lt; 1%</Typography>
                <Typography variant="caption" color="text.secondary">Error Rate</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h5" fontWeight="bold" color="secondary">&lt; ₹25,000</Typography>
                <Typography variant="caption" color="text.secondary">Monthly Cost</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h5" fontWeight="bold" color="warning.main">&lt; ₹170</Typography>
                <Typography variant="caption" color="text.secondary">Cost/User</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="h5" fontWeight="bold" color="info.main">&gt; 99.9%</Typography>
                <Typography variant="caption" color="text.secondary">Uptime</Typography>
              </Paper>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Rollout Status Cards */}
      <Grid container spacing={3}>
        {rollouts.map((rollout) => (
          <Grid item xs={12} md={6} lg={4} key={rollout.serviceName}>
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', '&:hover': { boxShadow: 6 } }}>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', mb: 2 }}>
                  <Box>
                    <Typography variant="h6">{formatServiceName(rollout.serviceName)}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {rollout.currentPhase ? rollout.currentPhase.name : 'Not Started'}
                    </Typography>
                  </Box>
                  {rollout.currentPhase && (
                    <Chip
                      label={rollout.currentPhase.status}
                      color={
                        rollout.currentPhase.status === 'completed' ? 'success' :
                          rollout.currentPhase.status === 'active' ? 'primary' :
                            rollout.currentPhase.status === 'failed' ? 'error' :
                              rollout.currentPhase.status === 'rolled_back' ? 'warning' : 'default'
                      }
                      size="small"
                    />
                  )}
                </Box>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {/* Progress Bar */}
                  <Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                      <Typography variant="body2">Progress</Typography>
                      <Typography variant="body2" fontWeight="bold">{rollout.progress.toFixed(0)}%</Typography>
                    </Box>
                    <Box sx={{ width: '100%', bgcolor: 'grey.200', borderRadius: 1, height: 8 }}>
                      <Box
                        sx={{
                          bgcolor: 'primary.main',
                          height: 8,
                          borderRadius: 1,
                          width: `${rollout.progress}%`,
                          transition: 'width 0.3s',
                        }}
                      />
                    </Box>
                  </Box>

                  {/* Current Phase Info */}
                  {rollout.currentPhase && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="body2">Rollout Percentage</Typography>
                        <Typography variant="body2" fontWeight="bold">{rollout.currentPhase.percentage}%</Typography>
                      </Box>
                      {rollout.currentPhase.startedAt && (
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                          <Typography variant="body2">Started</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {new Date(rollout.currentPhase.startedAt).toLocaleString()}
                          </Typography>
                        </Box>
                      )}
                    </Box>
                  )}

                  {/* Recent Metrics */}
                  {rollout.recentMetrics.length > 0 && (
                    <Box sx={{ pt: 2, borderTop: 1, borderColor: 'divider' }}>
                      <Typography variant="body2" fontWeight="bold" gutterBottom>Latest Metrics</Typography>
                      {(() => {
                        const latest = rollout.recentMetrics[rollout.recentMetrics.length - 1];
                        return (
                          <Grid container spacing={1}>
                            <Grid item xs={6}>
                              <Typography variant="caption" color="text.secondary">Response (p95)</Typography>
                              <Typography variant="body2" color={latest.responseTime.p95 < 500 ? 'success.main' : 'error.main'}>
                                {latest.responseTime.p95.toFixed(0)}ms
                              </Typography>
                            </Grid>
                            <Grid item xs={6}>
                              <Typography variant="caption" color="text.secondary">Cache Hit</Typography>
                              <Typography variant="body2" color={latest.cacheHitRate > 70 ? 'success.main' : 'error.main'}>
                                {latest.cacheHitRate.toFixed(1)}%
                              </Typography>
                            </Grid>
                            <Grid item xs={6}>
                              <Typography variant="caption" color="text.secondary">Error Rate</Typography>
                              <Typography variant="body2" color={latest.errorRate < 1 ? 'success.main' : 'error.main'}>
                                {latest.errorRate.toFixed(2)}%
                              </Typography>
                            </Grid>
                            <Grid item xs={6}>
                              <Typography variant="caption" color="text.secondary">Uptime</Typography>
                              <Typography variant="body2" color={latest.uptime > 99.9 ? 'success.main' : 'error.main'}>
                                {latest.uptime.toFixed(2)}%
                              </Typography>
                            </Grid>
                          </Grid>
                        );
                      })()}
                    </Box>
                  )}

                  {/* Phase Timeline */}
                  <Box sx={{ pt: 2, borderTop: 1, borderColor: 'divider' }}>
                    <Typography variant="body2" fontWeight="bold" gutterBottom>Phases</Typography>
                    {rollout.config.phases.map((phase, index) => (
                      <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                        <Box
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            bgcolor:
                              phase.status === 'completed' ? 'success.main' :
                                phase.status === 'active' ? 'primary.main' :
                                  phase.status === 'failed' ? 'error.main' :
                                    phase.status === 'rolled_back' ? 'warning.main' : 'grey.400',
                          }}
                        />
                        <Typography
                          variant="caption"
                          fontWeight={phase.status === 'active' ? 'bold' : 'normal'}
                        >
                          {phase.name} ({phase.percentage}%)
                        </Typography>
                        {phase.status === 'active' && <ChevronRight sx={{ fontSize: 16 }} />}
                      </Box>
                    ))}
                  </Box>

                  {/* Actions */}
                  <Box sx={{ display: 'flex', gap: 1, pt: 2 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => evaluatePhase(rollout.serviceName)}
                      sx={{ flex: 1 }}
                    >
                      Evaluate
                    </Button>
                    {rollout.currentPhase && rollout.currentPhase.status === 'active' && (
                      <>
                        <Button
                          size="small"
                          variant="contained"
                          onClick={() => advancePhase(rollout.serviceName)}
                          sx={{ flex: 1 }}
                          startIcon={<Play />}
                        >
                          Advance
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          color="error"
                          onClick={() => rollback(rollout.serviceName)}
                        >
                          <RotateCcw />
                        </Button>
                      </>
                    )}
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Evaluation Results */}
      {evaluation && (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Phase Evaluation: {formatServiceName(evaluation.serviceName)}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              {evaluation.passed ? (
                <>
                  <CheckCircle2 color="success" sx={{ fontSize: 20 }} />
                  <Typography color="success.main">All success criteria met</Typography>
                </>
              ) : (
                <>
                  <XCircle color="error" sx={{ fontSize: 20 }} />
                  <Typography color="error.main">Some criteria not met</Typography>
                </>
              )}
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {evaluation.failures && evaluation.failures.length > 0 && (
                <Alert severity="error">
                  <AlertTitle>Failures Detected</AlertTitle>
                  <ul style={{ marginTop: 8, paddingLeft: 20 }}>
                    {evaluation.failures.map((failure: string, index: number) => (
                      <li key={index}>{failure}</li>
                    ))}
                  </ul>
                </Alert>
              )}

              <Grid container spacing={2}>
                <Grid item xs={6} md={4}>
                  <Paper sx={{ p: 2 }}>
                    <Typography variant="body2" color="text.secondary">Response Time (p95)</Typography>
                    <Typography variant="h5" fontWeight="bold">
                      {evaluation.metrics.responseTime.p95.toFixed(0)}ms
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Target: &lt; 500ms</Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} md={4}>
                  <Paper sx={{ p: 2 }}>
                    <Typography variant="body2" color="text.secondary">Cache Hit Rate</Typography>
                    <Typography variant="h5" fontWeight="bold">
                      {evaluation.metrics.cacheHitRate.toFixed(1)}%
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Target: &gt; 70%</Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} md={4}>
                  <Paper sx={{ p: 2 }}>
                    <Typography variant="body2" color="text.secondary">Error Rate</Typography>
                    <Typography variant="h5" fontWeight="bold">
                      {evaluation.metrics.errorRate.toFixed(2)}%
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Target: &lt; 1%</Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} md={4}>
                  <Paper sx={{ p: 2 }}>
                    <Typography variant="body2" color="text.secondary">Monthly Cost</Typography>
                    <Typography variant="h5" fontWeight="bold">
                      ₹{(evaluation.metrics.monthlyCost * 83).toFixed(0)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Target: &lt; ₹25,000</Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} md={4}>
                  <Paper sx={{ p: 2 }}>
                    <Typography variant="body2" color="text.secondary">Cost Per User</Typography>
                    <Typography variant="h5" fontWeight="bold">
                      ₹{(evaluation.metrics.costPerUser * 83).toFixed(0)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Target: &lt; ₹170</Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} md={4}>
                  <Paper sx={{ p: 2 }}>
                    <Typography variant="body2" color="text.secondary">Uptime</Typography>
                    <Typography variant="h5" fontWeight="bold">
                      {evaluation.metrics.uptime.toFixed(2)}%
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Target: &gt; 99.9%</Typography>
                  </Paper>
                </Grid>
              </Grid>

              <Alert>
                <AlertTitle>Recommendation</AlertTitle>
                <Typography variant="body2">{evaluation.recommendation}</Typography>
              </Alert>
            </Box>
          </CardContent>
        </Card>
      )}
    </Box>
  );
}
