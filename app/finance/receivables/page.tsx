'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  TextField,
  MenuItem,
  Grid,
  Card,
  CardContent,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Tabs,
  Tab,
  Tooltip,
} from '@mui/material';
import {
  Add as AddIcon,
  Visibility as ViewIcon,
  Payment as PaymentIcon,
  Send as SendIcon,
  Refresh as RefreshIcon,
  Download as DownloadIcon,
  FilterList as FilterIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { accountsReceivableService, CustomerInvoice, AgingReport } from '@/lib/services/accounts-receivable';
import { formatCurrency, formatDate } from '@/lib/utils/formatting';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function ReceivablesPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [tabValue, setTabValue] = useState(0);
  const [invoices, setInvoices] = useState<CustomerInvoice[]>([]);
  const [agingReport, setAgingReport] = useState<AgingReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('');
  const [dateFromFilter, setDateFromFilter] = useState<string>('');
  const [dateToFilter, setDateToFilter] = useState<string>('');

  // Payment dialog
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<CustomerInvoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('bank_transfer');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().split('T')[0]);

  useEffect(() => {
    loadData();
  }, [user, statusFilter, customerFilter, dateFromFilter, dateToFilter]);

  const loadData = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      setError(null);

      const filters: any = {};
      if (statusFilter !== 'all') filters.status = statusFilter;
      if (customerFilter) filters.customer_id = customerFilter;
      if (dateFromFilter) filters.from_date = dateFromFilter;
      if (dateToFilter) filters.to_date = dateToFilter;

      const [invoicesData, agingData] = await Promise.all([
        accountsReceivableService.getInvoices(sellerId, filters),
        accountsReceivableService.getAgingReport(sellerId),
      ]);

      setInvoices(invoicesData);
      setAgingReport(agingData);
    } catch (err: any) {
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleSendInvoice = async (invoice: CustomerInvoice) => {
    if (!user?.id) return;

    try {
      await accountsReceivableService.sendInvoice(invoice.id, user.id);
      setSuccess('Invoice sent successfully');
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to send invoice');
    }
  };

  const handleOpenPaymentDialog = (invoice: CustomerInvoice) => {
    setSelectedInvoice(invoice);
    setPaymentAmount(invoice.balance_amount.toString());
    setPaymentDialogOpen(true);
  };

  const handleRecordPayment = async () => {
    if (!sellerId || !user?.id || !selectedInvoice) return;

    try {
      const amount = parseFloat(paymentAmount);
      if (isNaN(amount) || amount <= 0) {
        setError('Invalid payment amount');
        return;
      }

      if (amount > selectedInvoice.balance_amount) {
        setError('Payment amount cannot exceed balance');
        return;
      }

      await accountsReceivableService.recordPayment({
        company_id: sellerId,
        customer_id: selectedInvoice.customer_id,
        payment_date: paymentDate,
        amount,
        payment_method: paymentMethod,
        reference_number: paymentReference || undefined,
        invoice_allocations: [
          {
            invoice_id: selectedInvoice.id,
            amount,
          },
        ],
        created_by: user.id,
      });

      setSuccess('Payment recorded successfully');
      setPaymentDialogOpen(false);
      setSelectedInvoice(null);
      setPaymentAmount('');
      setPaymentReference('');
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to record payment');
    }
  };

  const handleSendReminders = async () => {
    if (!sellerId) return;

    try {
      const count = await accountsReceivableService.sendPaymentReminders(sellerId);
      setSuccess(`Sent ${count} payment reminders`);
    } catch (err: any) {
      setError(err.message || 'Failed to send reminders');
    }
  };

  const handleMarkOverdue = async () => {
    if (!sellerId) return;

    try {
      const count = await accountsReceivableService.markOverdueInvoices(sellerId);
      setSuccess(`Marked ${count} invoices as overdue`);
      loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to mark overdue invoices');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'success';
      case 'partial':
        return 'info';
      case 'overdue':
        return 'error';
      case 'sent':
        return 'primary';
      case 'draft':
        return 'default';
      case 'cancelled':
        return 'default';
      default:
        return 'default';
    }
  };

  const calculateSummary = () => {
    const total = invoices.reduce((sum, inv) => sum + inv.total_amount, 0);
    const paid = invoices.reduce((sum, inv) => sum + inv.paid_amount, 0);
    const outstanding = invoices.reduce((sum, inv) => sum + inv.balance_amount, 0);
    const overdue = invoices
      .filter(inv => inv.status === 'overdue')
      .reduce((sum, inv) => sum + inv.balance_amount, 0);

    return { total, paid, outstanding, overdue };
  };

  const summary = calculateSummary();

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>Loading...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Accounts Receivable</Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<SendIcon />}
            onClick={handleSendReminders}
          >
            Send Reminders
          </Button>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={handleMarkOverdue}
          >
            Mark Overdue
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            href="/finance/receivables/new"
          >
            New Invoice
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      )}

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Total Invoiced
              </Typography>
              <Typography variant="h5">{formatCurrency(summary.total)}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Paid
              </Typography>
              <Typography variant="h5" color="success.main">
                {formatCurrency(summary.paid)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Outstanding
              </Typography>
              <Typography variant="h5" color="warning.main">
                {formatCurrency(summary.outstanding)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Overdue
              </Typography>
              <Typography variant="h5" color="error.main">
                {formatCurrency(summary.overdue)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Paper>
        <Tabs value={tabValue} onChange={(e, v) => setTabValue(v)}>
          <Tab label="Invoices" />
          <Tab label="Aging Report" />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          {/* Filters */}
          <Box sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField
              select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              sx={{ minWidth: 150 }}
              size="small"
            >
              <MenuItem value="all">All</MenuItem>
              <MenuItem value="draft">Draft</MenuItem>
              <MenuItem value="sent">Sent</MenuItem>
              <MenuItem value="partial">Partial</MenuItem>
              <MenuItem value="paid">Paid</MenuItem>
              <MenuItem value="overdue">Overdue</MenuItem>
            </TextField>
            <TextField
              label="From Date"
              type="date"
              value={dateFromFilter}
              onChange={(e) => setDateFromFilter(e.target.value)}
              InputLabelProps={{ shrink: true }}
              size="small"
            />
            <TextField
              label="To Date"
              type="date"
              value={dateToFilter}
              onChange={(e) => setDateToFilter(e.target.value)}
              InputLabelProps={{ shrink: true }}
              size="small"
            />
            <Button
              variant="outlined"
              startIcon={<FilterIcon />}
              onClick={loadData}
            >
              Apply Filters
            </Button>
          </Box>

          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Invoice #</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Due Date</TableCell>
                  <TableCell align="right">Total</TableCell>
                  <TableCell align="right">Paid</TableCell>
                  <TableCell align="right">Balance</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell>{invoice.invoice_number}</TableCell>
                    <TableCell>{invoice.customer_name}</TableCell>
                    <TableCell>{formatDate(invoice.invoice_date)}</TableCell>
                    <TableCell>{formatDate(invoice.due_date)}</TableCell>
                    <TableCell align="right">{formatCurrency(invoice.total_amount)}</TableCell>
                    <TableCell align="right">{formatCurrency(invoice.paid_amount)}</TableCell>
                    <TableCell align="right">{formatCurrency(invoice.balance_amount)}</TableCell>
                    <TableCell>
                      <Chip
                        label={invoice.status.toUpperCase()}
                        color={getStatusColor(invoice.status) as any}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip title="View">
                        <IconButton size="small" href={`/finance/receivables/${invoice.id}`}>
                          <ViewIcon />
                        </IconButton>
                      </Tooltip>
                      {invoice.status === 'draft' && (
                        <Tooltip title="Send">
                          <IconButton
                            size="small"
                            onClick={() => handleSendInvoice(invoice)}
                          >
                            <SendIcon />
                          </IconButton>
                        </Tooltip>
                      )}
                      {invoice.balance_amount > 0 && invoice.status !== 'cancelled' && (
                        <Tooltip title="Record Payment">
                          <IconButton
                            size="small"
                            onClick={() => handleOpenPaymentDialog(invoice)}
                          >
                            <PaymentIcon />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {invoices.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} align="center">
                      No invoices found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Customer</TableCell>
                  <TableCell align="right">Current</TableCell>
                  <TableCell align="right">1-30 Days</TableCell>
                  <TableCell align="right">31-60 Days</TableCell>
                  <TableCell align="right">61-90 Days</TableCell>
                  <TableCell align="right">90+ Days</TableCell>
                  <TableCell align="right">Total</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {agingReport.map((row) => (
                  <TableRow key={row.customer_id}>
                    <TableCell>{row.customer_name}</TableCell>
                    <TableCell align="right">{formatCurrency(row.current)}</TableCell>
                    <TableCell align="right">{formatCurrency(row.days_30)}</TableCell>
                    <TableCell align="right">{formatCurrency(row.days_60)}</TableCell>
                    <TableCell align="right">{formatCurrency(row.days_90)}</TableCell>
                    <TableCell align="right">{formatCurrency(row.days_90_plus)}</TableCell>
                    <TableCell align="right">
                      <strong>{formatCurrency(row.total)}</strong>
                    </TableCell>
                  </TableRow>
                ))}
                {agingReport.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      No outstanding receivables
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>
      </Paper>

      {/* Payment Dialog */}
      <Dialog open={paymentDialogOpen} onClose={() => setPaymentDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Record Payment</DialogTitle>
        <DialogContent>
          {selectedInvoice && (
            <Box sx={{ pt: 2 }}>
              <Typography variant="body2" gutterBottom>
                Invoice: {selectedInvoice.invoice_number}
              </Typography>
              <Typography variant="body2" gutterBottom>
                Customer: {selectedInvoice.customer_name}
              </Typography>
              <Typography variant="body2" gutterBottom>
                Balance: {formatCurrency(selectedInvoice.balance_amount)}
              </Typography>

              <TextField
                fullWidth
                label="Payment Date"
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ mt: 2 }}
              />

              <TextField
                fullWidth
                label="Amount"
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                sx={{ mt: 2 }}
                inputProps={{ step: '0.01', min: '0', max: selectedInvoice.balance_amount }}
              />

              <TextField
                fullWidth
                select
                label="Payment Method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                sx={{ mt: 2 }}
              >
                <MenuItem value="cash">Cash</MenuItem>
                <MenuItem value="bank_transfer">Bank Transfer</MenuItem>
                <MenuItem value="check">Check</MenuItem>
                <MenuItem value="credit_card">Credit Card</MenuItem>
                <MenuItem value="upi">UPI</MenuItem>
              </TextField>

              <TextField
                fullWidth
                label="Reference Number"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                sx={{ mt: 2 }}
              />
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPaymentDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleRecordPayment} variant="contained">
            Record Payment
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
