'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tabs,
  Tab,
} from '@mui/material';
import {
  Add as AddIcon,
  Visibility as ViewIcon,
  Edit as EditIcon,
  Send as SendIcon,
  PictureAsPdf as PdfIcon,
  Cancel as CancelIcon,
  Receipt as ReceiptIcon,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { invoiceService, type Invoice, type InvoiceFilters } from '@/lib/services/invoice';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { formatCurrency } from '@/lib/utils/formatting';

export default function InvoicesPage() {
  const router = useRouter();
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTab, setSelectedTab] = useState(0);
  const [filters, setFilters] = useState<InvoiceFilters>({
    invoice_type: 'sales',
  });
  const [stats, setStats] = useState({
    total_invoices: 0,
    total_amount: 0,
    paid_amount: 0,
    outstanding_amount: 0,
    overdue_amount: 0,
  });
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [paymentDialog, setPaymentDialog] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentReference, setPaymentReference] = useState('');

  useEffect(() => {
    if (sellerId) {
      loadInvoices();
      loadStats();
    }
  }, [user, filters]);

  const loadInvoices = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      const data = await invoiceService.getInvoices(sellerId, filters);
      setInvoices(data);
    } catch (error) {
      console.error('Error loading invoices:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    if (!sellerId) return;

    try {
      const invoiceType = filters.invoice_type || 'sales';
      const data = await invoiceService.getInvoiceStats(sellerId, invoiceType);
      setStats(data);
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setSelectedTab(newValue);
    const invoiceType = newValue === 0 ? 'sales' : 'purchase';
    setFilters({ ...filters, invoice_type: invoiceType, status: undefined });
  };

  const handleStatusFilter = (status?: string) => {
    setFilters({ ...filters, status });
  };

  const handleSendInvoice = async (invoice: Invoice) => {
    if (!user?.id) return;

    try {
      await invoiceService.sendInvoice(invoice.id, user.id);
      loadInvoices();
    } catch (error) {
      console.error('Error sending invoice:', error);
    }
  };

  const handleGeneratePDF = async (invoice: Invoice) => {
    try {
      const pdfData = await invoiceService.generateInvoicePDF(invoice.id);
      // TODO: Implement actual PDF generation and download
      console.log('PDF Data:', pdfData);
      alert('PDF generation will be implemented with a PDF library');
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  };

  const handleRecordPayment = async () => {
    if (!selectedInvoice || !user?.id) return;

    try {
      const amount = parseFloat(paymentAmount);
      if (isNaN(amount) || amount <= 0) {
        alert('Please enter a valid payment amount');
        return;
      }

      await invoiceService.recordPayment(
        selectedInvoice.id,
        amount,
        new Date().toISOString().split('T')[0],
        paymentMethod,
        paymentReference,
        user.id
      );

      setPaymentDialog(false);
      setPaymentAmount('');
      setPaymentMethod('');
      setPaymentReference('');
      setSelectedInvoice(null);
      loadInvoices();
      loadStats();
    } catch (error) {
      console.error('Error recording payment:', error);
      alert('Failed to record payment');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'success';
      case 'sent':
        return 'info';
      case 'partial':
        return 'warning';
      case 'overdue':
        return 'error';
      case 'cancelled':
        return 'default';
      default:
        return 'default';
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Invoices</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => router.push('/finance/invoices/new')}
        >
          Create Invoice
        </Button>
      </Box>

      {/* Statistics Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Total Invoices
              </Typography>
              <Typography variant="h5">{stats.total_invoices}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Total Amount
              </Typography>
              <Typography variant="h5">{formatCurrency(stats.total_amount)}</Typography>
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
                {formatCurrency(stats.outstanding_amount)}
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
                {formatCurrency(stats.overdue_amount)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Paper sx={{ mb: 2 }}>
        <Tabs value={selectedTab} onChange={handleTabChange}>
          <Tab label="Sales Invoices" />
          <Tab label="Purchase Invoices" />
        </Tabs>
      </Paper>

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={6} md={3}>
            <Select
              fullWidth
              value={filters.status || 'all'}
              onChange={(e) => handleStatusFilter(e.target.value === 'all' ? undefined : e.target.value)}
              size="small"
            >
              <MenuItem value="all">All Status</MenuItem>
              <MenuItem value="draft">Draft</MenuItem>
              <MenuItem value="sent">Sent</MenuItem>
              <MenuItem value="partial">Partially Paid</MenuItem>
              <MenuItem value="paid">Paid</MenuItem>
              <MenuItem value="overdue">Overdue</MenuItem>
              <MenuItem value="cancelled">Cancelled</MenuItem>
            </Select>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <TextField
              fullWidth
              type="date"
              label="From Date"
              value={filters.from_date || ''}
              onChange={(e) => setFilters({ ...filters, from_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              size="small"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <TextField
              fullWidth
              type="date"
              label="To Date"
              value={filters.to_date || ''}
              onChange={(e) => setFilters({ ...filters, to_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              size="small"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Button
              fullWidth
              variant="outlined"
              onClick={() => setFilters({ invoice_type: filters.invoice_type })}
            >
              Clear Filters
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Invoices Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Invoice #</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Due Date</TableCell>
              <TableCell>{filters.invoice_type === 'sales' ? 'Customer' : 'Supplier'}</TableCell>
              <TableCell align="right">Total Amount</TableCell>
              <TableCell align="right">Paid Amount</TableCell>
              <TableCell align="right">Balance</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="center">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  Loading...
                </TableCell>
              </TableRow>
            ) : invoices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  No invoices found
                </TableCell>
              </TableRow>
            ) : (
              invoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell>{invoice.invoice_number}</TableCell>
                  <TableCell>{new Date(invoice.invoice_date).toLocaleDateString()}</TableCell>
                  <TableCell>
                    {invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : '-'}
                  </TableCell>
                  <TableCell>
                    {invoice.customer_name || invoice.supplier_name || '-'}
                  </TableCell>
                  <TableCell align="right">{formatCurrency(invoice.total_amount || 0)}</TableCell>
                  <TableCell align="right">{formatCurrency(invoice.paid_amount || 0)}</TableCell>
                  <TableCell align="right">{formatCurrency(invoice.balance_amount || 0)}</TableCell>
                  <TableCell>
                    <Chip
                      label={invoice.status.toUpperCase()}
                      color={getStatusColor(invoice.status)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell align="center">
                    <IconButton
                      size="small"
                      onClick={() => router.push(`/finance/invoices/${invoice.id}`)}
                      title="View"
                    >
                      <ViewIcon fontSize="small" />
                    </IconButton>
                    {invoice.status === 'draft' && (
                      <>
                        <IconButton
                          size="small"
                          onClick={() => router.push(`/finance/invoices/${invoice.id}/edit`)}
                          title="Edit"
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleSendInvoice(invoice)}
                          title="Send"
                        >
                          <SendIcon fontSize="small" />
                        </IconButton>
                      </>
                    )}
                    <IconButton
                      size="small"
                      onClick={() => handleGeneratePDF(invoice)}
                      title="Generate PDF"
                    >
                      <PdfIcon fontSize="small" />
                    </IconButton>
                    {invoice.balance_amount > 0 && invoice.status !== 'cancelled' && (
                      <IconButton
                        size="small"
                        onClick={() => {
                          setSelectedInvoice(invoice);
                          setPaymentDialog(true);
                        }}
                        title="Record Payment"
                      >
                        <ReceiptIcon fontSize="small" />
                      </IconButton>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Payment Dialog */}
      <Dialog open={paymentDialog} onClose={() => setPaymentDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Record Payment</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Typography variant="body2" gutterBottom>
              Invoice: {selectedInvoice?.invoice_number}
            </Typography>
            <Typography variant="body2" gutterBottom>
              Balance: {formatCurrency(selectedInvoice?.balance_amount || 0)}
            </Typography>
            <TextField
              fullWidth
              label="Payment Amount"
              type="number"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              sx={{ mt: 2 }}
              inputProps={{ step: '0.01', min: 0, max: selectedInvoice?.balance_amount || 0 }}
            />
            <Select
              fullWidth
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              displayEmpty
              sx={{ mt: 2 }}
            >
              <MenuItem value="" disabled>
                Select Payment Method
              </MenuItem>
              <MenuItem value="cash">Cash</MenuItem>
              <MenuItem value="bank_transfer">Bank Transfer</MenuItem>
              <MenuItem value="cheque">Cheque</MenuItem>
              <MenuItem value="card">Card</MenuItem>
              <MenuItem value="upi">UPI</MenuItem>
            </Select>
            <TextField
              fullWidth
              label="Reference Number"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              sx={{ mt: 2 }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPaymentDialog(false)}>Cancel</Button>
          <Button onClick={handleRecordPayment} variant="contained">
            Record Payment
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
