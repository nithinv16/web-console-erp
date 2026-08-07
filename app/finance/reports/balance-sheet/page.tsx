// @ts-nocheck
'use client';

import { useState } from 'react';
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
  CircularProgress,
  Divider,
} from '@mui/material';
import { Download, Print } from '@mui/icons-material';
import { financialReportsService, BalanceSheetReport } from '@/lib/services/financial-reports';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency } from '@/lib/utils/formatting';

export default function BalanceSheetPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<BalanceSheetReport | null>(null);
  const [asOfDate, setAsOfDate] = useState(new Date().toISOString().split('T')[0]);

  const handleGenerateReport = async () => {
    if (!user?.company_id || !asOfDate) return;

    setLoading(true);
    try {
      const data = await financialReportsService.generateBalanceSheet(
        user.company_id,
        asOfDate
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
      a.download = `balance-sheet-${asOfDate}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error exporting report:', error);
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Balance Sheet</Typography>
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
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                type="date"
                label="As of Date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <Button
                fullWidth
                variant="contained"
                onClick={handleGenerateReport}
                disabled={loading || !asOfDate}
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
              <Typography variant="h5">Balance Sheet</Typography>
              <Typography variant="subtitle1" color="text.secondary">
                As of {new Date(asOfDate).toLocaleDateString()}
              </Typography>
            </Box>

            <Grid container spacing={3}>
              {/* Assets */}
              <Grid item xs={12} md={6}>
                <TableContainer component={Paper} variant="outlined">
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell colSpan={2}>
                          <Typography variant="h6">Assets</Typography>
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {report.assets.accounts.map((account) => (
                        <TableRow key={account.account_id}>
                          <TableCell>{account.account_name}</TableCell>
                          <TableCell align="right">{formatCurrency(account.amount)}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell><strong>Total Assets</strong></TableCell>
                        <TableCell align="right">
                          <strong>{formatCurrency(report.total_assets)}</strong>
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Grid>

              {/* Liabilities & Equity */}
              <Grid item xs={12} md={6}>
                <TableContainer component={Paper} variant="outlined">
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell colSpan={2}>
                          <Typography variant="h6">Liabilities</Typography>
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {report.liabilities.accounts.map((account) => (
                        <TableRow key={account.account_id}>
                          <TableCell>{account.account_name}</TableCell>
                          <TableCell align="right">{formatCurrency(account.amount)}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell><strong>Total Liabilities</strong></TableCell>
                        <TableCell align="right">
                          <strong>{formatCurrency(report.total_liabilities)}</strong>
                        </TableCell>
                      </TableRow>

                      <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                      <TableRow>
                        <TableCell colSpan={2}>
                          <Typography variant="h6">Equity</Typography>
                        </TableCell>
                      </TableRow>
                      {report.equity.accounts.map((account) => (
                        <TableRow key={account.account_id}>
                          <TableCell>{account.account_name}</TableCell>
                          <TableCell align="right">{formatCurrency(account.amount)}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell><strong>Total Equity</strong></TableCell>
                        <TableCell align="right">
                          <strong>{formatCurrency(report.total_equity)}</strong>
                        </TableCell>
                      </TableRow>

                      <TableRow><TableCell colSpan={2}><Divider /></TableCell></TableRow>

                      <TableRow sx={{ bgcolor: 'primary.light' }}>
                        <TableCell><strong>Total Liabilities & Equity</strong></TableCell>
                        <TableCell align="right">
                          <strong>{formatCurrency(report.total_liabilities + report.total_equity)}</strong>
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Grid>
            </Grid>

            {/* Balance Check */}
            <Box sx={{ mt: 3, p: 2, bgcolor: 'info.light', borderRadius: 1 }}>
              <Typography variant="body2">
                <strong>Balance Check:</strong> Assets = Liabilities + Equity
              </Typography>
              <Typography variant="body2">
                {formatCurrency(report.total_assets)} ={' '}
                {formatCurrency(report.total_liabilities + report.total_equity)}
                {Math.abs(report.total_assets - (report.total_liabilities + report.total_equity)) < 0.01 ? (
                  <span style={{ color: 'green' }}> ✓ Balanced</span>
                ) : (
                  <span style={{ color: 'red' }}> ✗ Not Balanced</span>
                )}
              </Typography>
            </Box>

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
