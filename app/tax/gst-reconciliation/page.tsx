'use client';

/**
 * GST reconciliation: upload the GSTR-2A/2B JSON from gst.gov.in, then reconcile it with
 * the purchase invoices recorded in the ERP (POST /api/gst-reconciliation).
 */

import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import GstrUploadCard from '@/components/finance/GstrUploadCard';
import { formatCurrency } from '@/lib/utils/formatting';

interface ReconciliationResponse {
  summary: {
    totalGSTREntries: number;
    totalPurchaseInvoices: number;
    matchedCount: number;
    mismatchCount: number;
    unmatchedGSTRCount: number;
    unmatchedPurchasesCount: number;
    matchPercentage: number;
  };
  itcAnalysis: {
    totalITCInGSTR: { total: number };
    totalITCInBooks: { total: number };
    itcDifference: { total: number };
    ineligibleITC: { total: number };
  };
  alerts: Array<{ type: string; message: string; severity: 'critical' | 'warning' | 'info' }>;
}

function previousMonth(): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="h6">{value}</Typography>
    </Box>
  );
}

export default function GstReconciliationPage() {
  const [month, setMonth] = useState(previousMonth());
  const [gstrType, setGstrType] = useState<'GSTR2B' | 'GSTR2A'>('GSTR2B');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReconciliationResponse | null>(null);

  const run = async () => {
    if (!/^\d{4}-\d{2}$/.test(month) || running) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch('/api/gst-reconciliation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ taxPeriod: `${month}-01`, gstrType }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error || `Reconciliation failed (${response.status})`);
        return;
      }
      setResult(payload);
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1100, mx: 'auto' }}>
      <Typography variant="h4" gutterBottom>GST reconciliation</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Match your suppliers&apos; GSTR-2B / GSTR-2A with the purchase invoices in your books
        before claiming input tax credit.
      </Typography>

      <Box sx={{ mb: 3 }}>
        <GstrUploadCard
          onUploaded={({ gstr_type, tax_period }) => {
            setMonth(tax_period.slice(0, 7));
            if (gstr_type === 'GSTR2A' || gstr_type === 'GSTR2B') setGstrType(gstr_type);
          }}
        />
      </Box>

      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" gutterBottom>Reconcile</Typography>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
            <TextField
              type="month"
              label="Tax period"
              size="small"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel id="recon-type-label">Against</InputLabel>
              <Select
                labelId="recon-type-label"
                label="Against"
                value={gstrType}
                onChange={(e) => setGstrType(e.target.value as 'GSTR2B' | 'GSTR2A')}
              >
                <MenuItem value="GSTR2B">GSTR-2B</MenuItem>
                <MenuItem value="GSTR2A">GSTR-2A</MenuItem>
              </Select>
            </FormControl>
            <Button
              variant="contained"
              onClick={run}
              disabled={running}
              startIcon={running ? <CircularProgress size={16} color="inherit" /> : undefined}
            >
              {running ? 'Reconciling…' : 'Run reconciliation'}
            </Button>
          </Box>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {result && (
            <>
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={6} md={3}><Stat label="In GSTR" value={result.summary.totalGSTREntries} /></Grid>
                <Grid item xs={6} md={3}><Stat label="Purchase bills" value={result.summary.totalPurchaseInvoices} /></Grid>
                <Grid item xs={6} md={3}><Stat label="Matched" value={`${result.summary.matchedCount} (${result.summary.matchPercentage.toFixed(0)}%)`} /></Grid>
                <Grid item xs={6} md={3}><Stat label="Mismatched" value={result.summary.mismatchCount} /></Grid>
                <Grid item xs={6} md={3}><Stat label="Only in GSTR" value={result.summary.unmatchedGSTRCount} /></Grid>
                <Grid item xs={6} md={3}><Stat label="Only in books" value={result.summary.unmatchedPurchasesCount} /></Grid>
                <Grid item xs={6} md={3}><Stat label="ITC in GSTR" value={formatCurrency(result.itcAnalysis.totalITCInGSTR.total)} /></Grid>
                <Grid item xs={6} md={3}><Stat label="ITC in books" value={formatCurrency(result.itcAnalysis.totalITCInBooks.total)} /></Grid>
              </Grid>
              {result.alerts.map((alert, i) => (
                <Alert
                  key={i}
                  severity={alert.severity === 'critical' ? 'error' : alert.severity}
                  sx={{ mb: 1 }}
                >
                  {alert.message}
                </Alert>
              ))}
            </>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
