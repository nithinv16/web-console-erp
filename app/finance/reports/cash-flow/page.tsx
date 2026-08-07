// @ts-nocheck
'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  TextField,
  MenuItem,
  CircularProgress,
  Divider,
} from '@mui/material';
import { Download, Print } from '@mui/icons-material';
import { financialReportsService, CashFlowReport } from '@/lib/services/financial-reports';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency } from '@/lib/utils/formatting';

export default function CashFlowPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<CashFlowReport | null>(null);
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [preset, setPreset] = useState('this_month');

  useEffect(() => {
    const today = new Date();
    let start: Date, end: Date;

    switch (preset) {
      case 'this_month':
        start = new Date(today.getFullYear(), today.getMonth(), 1);
        end = today;
        break;
      case 'last_month':
        start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        end = new Date(today.getFullYear(), today.getMonth(), 0);
        break;
      case 'this_quarter':
        const quarter = Math.floor(today.getMonth() / 3);
        start = new Date(today.getFullYear(), quarter * 3, 1);
        end = today;
        break;
      case 'this_year':
        start = new Date(today.getFullYear(), 0, 1);
        end = today;
        break;
      default:
        return;
    }

    setPeriodStart(start.toISOString().split('T')[0]);
    setPeriodEnd(end.toISOString().split('T')[0]);
  }, [preset]);

  const handleGenerateReport = async () => {
    if (!user?.company_id || !periodStart || !periodEnd) return;

    setLoading(true);
    try {
      const data = await financialReportsService.generateCashFlow(
        user.company_id,
        periodStart,
        periodEnd
      );
      setReport(data);
    } catch (error) {
      console.error('Error generating report:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (format: 'pdf' | 'excel' | 'csv') => {
    if (!report) return;

    try {
      const blob = await financialReportsService.exportReport(report, {
        format,
        include_logo: true,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cash-flow-${periodStart}-to-${periodEnd}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error exporting report:', error);
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Cash Flow Statement</Typography>
        {report && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              startIcon={<Download />}
              onClick={() => handleExport('pdf')}
              variant="outlined"
            >
              PDF
            </Button>
            <Button
              startIcon={<Download />}
              onClick={() => handleExport('excel')}
              variant="outlined"
            >
              Excel
            </Button>
            <Button
              startIcon={<Print />}
              onClick={() => window.print()}
              variant="outlined"
            >
              Print
            </Button>
          </Box>
        )}
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={3}>
              <TextField
                select
                fullWidth
                label="Period Preset"
                value={preset}
                onChange={(e) => setPreset(e.target.value)}
              >
                <MenuItem value="this_month">This Month</MenuItem>
                <MenuItem value="last_month">Last Month</MenuItem>
                <MenuItem value="this_quarter">This Quarter</MenuItem>
                <MenuItem value="this_year">This Year</MenuItem>
                <MenuItem value="custom">Custom</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                type="date"
                label="Start Date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                type="date"
                label="End Date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <Button
                fullWidth
                variant="contained"
                onClick={handleGenerateReport}
                disabled={loading || !periodStart || !periodEnd}
              >
                {loading ? <CircularProgress size={24} /> : 'Generate Report'}
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {report && (
        <Card>
          <CardContent>
            <Box sx={{ textAlign: 'center', mb: 3 }}>
              <Typography variant="h5">Cash Flow Statement</Typography>
              <Typography variant="subtitle1" color="text.secondary">
                For the period {new Date(periodStart).toLocaleDateString()} to{' '}
                {new Date(periodEnd).toLocaleDateString()}
              </Typography>
            </Box>

            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableBody>
                  {/* Opening Balance */}
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Opening Cash Balance</strong></TableCell>
                    <TableCell align="right"><strong>{formatCurrency(report.opening_cash)}</strong></TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Operating Activities */}
                  <TableRow>
                    <TableCell colSpan={2}>
                      <Typography variant="h6">Cash Flow from Operating Activities</Typography>
                    </TableCell>
                  </TableRow>
                  {report.operating_activities.items.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell sx={{ pl: 4 }}>{item.description}</TableCell>
                      <TableCell align="right">{formatCurrency(item.amount)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Net Cash from Operating Activities</strong></TableCell>
                    <TableCell align="right">
                      <strong>{formatCurrency(report.operating_activities.total)}</strong>
                    </TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Investing Activities */}
                  <TableRow>
                    <TableCell colSpan={2}>
                      <Typography variant="h6">Cash Flow from Investing Activities</Typography>
                    </TableCell>
                  </TableRow>
                  {report.investing_activities.items.length > 0 ? (
                    report.investing_activities.items.map((item, index) => (
                      <TableRow key={index}>
                        <TableCell sx={{ pl: 4 }}>{item.description}</TableCell>
                        <TableCell align="right">{formatCurrency(item.amount)}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell sx={{ pl: 4 }} colSpan={2}>
                        <Typography variant="body2" color="text.secondary">
                          No investing activities
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Net Cash from Investing Activities</strong></TableCell>
                    <TableCell align="right">
                      <strong>{formatCurrency(report.investing_activities.total)}</strong>
                    </TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Financing Activities */}
                  <TableRow>
                    <TableCell colSpan={2}>
                      <Typography variant="h6">Cash Flow from Financing Activities</Typography>
                    </TableCell>
                  </TableRow>
                  {report.financing_activities.items.length > 0 ? (
                    report.financing_activities.items.map((item, index) => (
                      <TableRow key={index}>
                        <TableCell sx={{ pl: 4 }}>{item.description}</TableCell>
                        <TableCell align="right">{formatCurrency(item.amount)}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell sx={{ pl: 4 }} colSpan={2}>
                        <Typography variant="body2" color="text.secondary">
                          No financing activities
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Net Cash from Financing Activities</strong></TableCell>
                    <TableCell align="right">
                      <strong>{formatCurrency(report.financing_activities.total)}</strong>
                    </TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Net Change */}
                  <TableRow sx={{ bgcolor: report.net_cash_flow >= 0 ? 'success.light' : 'error.light' }}>
                    <TableCell><strong>Net Change in Cash</strong></TableCell>
                    <TableCell align="right">
                      <strong>{formatCurrency(report.net_cash_flow)}</strong>
                    </TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Closing Balance */}
                  <TableRow sx={{ bgcolor: 'primary.light' }}>
                    <TableCell><Typography variant="h6">Closing Cash Balance</Typography></TableCell>
                    <TableCell align="right">
                      <Typography variant="h6">{formatCurrency(report.closing_cash)}</Typography>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>

            <Box sx={{ mt: 2, textAlign: 'right' }}>
              <Typography variant="caption" color="text.secondary">
                Generated on {new Date(report.generated_at).toLocaleString()}
              </Typography>
            </Box>
          </CardContent>
        </Card>
      )}
    </Box>
  );
}
