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
import { Download, Print, Compare } from '@mui/icons-material';
import { financialReportsService, ProfitLossReport } from '@/lib/services/financial-reports';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency } from '@/lib/utils/formatting';

export default function ProfitLossPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ProfitLossReport | null>(null);
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [preset, setPreset] = useState('this_month');

  useEffect(() => {
    // Set default dates based on preset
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
      const data = await financialReportsService.generateProfitLoss(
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
      a.download = `profit-loss-${periodStart}-to-${periodEnd}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error exporting report:', error);
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Profit & Loss Statement</Typography>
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
              <Typography variant="h5">Profit & Loss Statement</Typography>
              <Typography variant="subtitle1" color="text.secondary">
                For the period {new Date(periodStart).toLocaleDateString()} to{' '}
                {new Date(periodEnd).toLocaleDateString()}
              </Typography>
            </Box>

            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Account</strong></TableCell>
                    <TableCell align="right"><strong>Amount</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {/* Revenue Section */}
                  <TableRow>
                    <TableCell colSpan={2}>
                      <Typography variant="h6">Revenue</Typography>
                    </TableCell>
                  </TableRow>
                  {report.revenue.accounts.map((account) => (
                    <TableRow key={account.account_id}>
                      <TableCell sx={{ pl: 4 }}>{account.account_name}</TableCell>
                      <TableCell align="right">{formatCurrency(account.amount)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell><strong>Total Revenue</strong></TableCell>
                    <TableCell align="right"><strong>{formatCurrency(report.revenue.total)}</strong></TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Cost of Goods Sold */}
                  <TableRow>
                    <TableCell colSpan={2}>
                      <Typography variant="h6">Cost of Goods Sold</Typography>
                    </TableCell>
                  </TableRow>
                  {report.cost_of_goods_sold.accounts.map((account) => (
                    <TableRow key={account.account_id}>
                      <TableCell sx={{ pl: 4 }}>{account.account_name}</TableCell>
                      <TableCell align="right">{formatCurrency(account.amount)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell><strong>Total COGS</strong></TableCell>
                    <TableCell align="right"><strong>{formatCurrency(report.cost_of_goods_sold.total)}</strong></TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Gross Profit */}
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Gross Profit</strong></TableCell>
                    <TableCell align="right"><strong>{formatCurrency(report.gross_profit)}</strong></TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Operating Expenses */}
                  <TableRow>
                    <TableCell colSpan={2}>
                      <Typography variant="h6">Operating Expenses</Typography>
                    </TableCell>
                  </TableRow>
                  {report.operating_expenses.accounts.map((account) => (
                    <TableRow key={account.account_id}>
                      <TableCell sx={{ pl: 4 }}>{account.account_name}</TableCell>
                      <TableCell align="right">{formatCurrency(account.amount)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell><strong>Total Operating Expenses</strong></TableCell>
                    <TableCell align="right"><strong>{formatCurrency(report.operating_expenses.total)}</strong></TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Operating Income */}
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Operating Income</strong></TableCell>
                    <TableCell align="right"><strong>{formatCurrency(report.operating_income)}</strong></TableCell>
                  </TableRow>

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Other Income/Expenses */}
                  {report.other_income.accounts.length > 0 && (
                    <>
                      <TableRow>
                        <TableCell colSpan={2}>
                          <Typography variant="h6">Other Income</Typography>
                        </TableCell>
                      </TableRow>
                      {report.other_income.accounts.map((account) => (
                        <TableRow key={account.account_id}>
                          <TableCell sx={{ pl: 4 }}>{account.account_name}</TableCell>
                          <TableCell align="right">{formatCurrency(account.amount)}</TableCell>
                        </TableRow>
                      ))}
                    </>
                  )}

                  {report.other_expenses.accounts.length > 0 && (
                    <>
                      <TableRow>
                        <TableCell colSpan={2}>
                          <Typography variant="h6">Other Expenses</Typography>
                        </TableCell>
                      </TableRow>
                      {report.other_expenses.accounts.map((account) => (
                        <TableRow key={account.account_id}>
                          <TableCell sx={{ pl: 4 }}>{account.account_name}</TableCell>
                          <TableCell align="right">{formatCurrency(account.amount)}</TableCell>
                        </TableRow>
                      ))}
                    </>
                  )}

                  <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                  {/* Net Income */}
                  <TableRow sx={{ bgcolor: report.net_income >= 0 ? 'success.light' : 'error.light' }}>
                    <TableCell><Typography variant="h6">Net Income</Typography></TableCell>
                    <TableCell align="right">
                      <Typography variant="h6">{formatCurrency(report.net_income)}</Typography>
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
