/**
 * B2B Invoice Template Component
 * 
 * Detailed invoice template for B2B transactions with:
 * - Complete company and customer details with GSTIN
 * - HSN codes for each line item
 * - Detailed tax breakup (CGST/SGST/IGST/Cess)
 * - Payment terms and due dates
 * - Bank details for payment
 * 
 * Requirements: 2.2, 2.8
 */

'use client';

import React from 'react';
import { Box, Typography, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Divider, Grid } from '@mui/material';
import type { B2BInvoiceDetails } from '@/lib/services/b2b-invoice-workflow';

export interface B2BInvoiceTemplateProps {
  invoice: B2BInvoiceDetails;
  company: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    gst_number?: string;
    logo_url?: string;
    bank_name?: string;
    bank_account?: string;
    bank_ifsc?: string;
  };
  customer: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    gst_number?: string;
  };
}

export const B2BInvoiceTemplate: React.FC<B2BInvoiceTemplateProps> = ({
  invoice,
  company,
  customer,
}) => {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <Box sx={{ p: 4, maxWidth: '210mm', margin: '0 auto', bgcolor: 'white' }}>
      {/* Header */}
      <Box sx={{ mb: 3, borderBottom: '2px solid #1976d2', pb: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={8}>
            {company.logo_url && (
              <Box component="img" src={company.logo_url} alt={company.name} sx={{ height: 60, mb: 1 }} />
            )}
            <Typography variant="h4" sx={{ fontWeight: 'bold', color: '#1976d2' }}>
              {company.name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {company.address}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Phone: {company.phone} | Email: {company.email}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 'bold', mt: 1 }}>
              GSTIN: {company.gst_number}
            </Typography>
          </Grid>
          <Grid item xs={4} sx={{ textAlign: 'right' }}>
            <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#1976d2' }}>
              TAX INVOICE
            </Typography>
            <Typography variant="body2" sx={{ mt: 1 }}>
              Invoice No: <strong>{invoice.invoice_number}</strong>
            </Typography>
            <Typography variant="body2">
              Date: <strong>{formatDate(invoice.invoice_date)}</strong>
            </Typography>
            <Typography variant="body2">
              Due Date: <strong>{formatDate(invoice.payment_due_date)}</strong>
            </Typography>
          </Grid>
        </Grid>
      </Box>

      {/* Bill To / Ship To */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={6}>
          <Paper elevation={0} sx={{ p: 2, bgcolor: '#f5f5f5', border: '1px solid #e0e0e0' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: '#1976d2' }}>
              BILL TO:
            </Typography>
            <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
              {customer.name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {customer.address}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Phone: {customer.phone}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Email: {customer.email}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 'bold', mt: 1 }}>
              GSTIN: {customer.gst_number || invoice.customer_gstin}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6}>
          <Paper elevation={0} sx={{ p: 2, bgcolor: '#f5f5f5', border: '1px solid #e0e0e0' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: '#1976d2' }}>
              INVOICE DETAILS:
            </Typography>
            <Typography variant="body2">
              Place of Supply: <strong>{invoice.place_of_supply}</strong>
            </Typography>
            <Typography variant="body2">
              Payment Terms: <strong>{invoice.payment_terms || 'Net 30 days'}</strong>
            </Typography>
            {invoice.days_overdue > 0 && (
              <Typography variant="body2" sx={{ color: 'error.main', fontWeight: 'bold', mt: 1 }}>
                OVERDUE: {invoice.days_overdue} days
              </Typography>
            )}
            {invoice.interest_amount > 0 && (
              <Typography variant="body2" sx={{ color: 'error.main' }}>
                Interest: {formatCurrency(invoice.interest_amount)}
              </Typography>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* Line Items Table */}
      <TableContainer component={Paper} elevation={0} sx={{ mb: 3, border: '1px solid #e0e0e0' }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: '#1976d2' }}>
              <TableCell sx={{ color: 'white', fontWeight: 'bold' }}>#</TableCell>
              <TableCell sx={{ color: 'white', fontWeight: 'bold' }}>Description</TableCell>
              <TableCell sx={{ color: 'white', fontWeight: 'bold' }}>HSN/SAC</TableCell>
              <TableCell align="right" sx={{ color: 'white', fontWeight: 'bold' }}>Qty</TableCell>
              <TableCell align="right" sx={{ color: 'white', fontWeight: 'bold' }}>Rate</TableCell>
              <TableCell align="right" sx={{ color: 'white', fontWeight: 'bold' }}>Taxable Value</TableCell>
              <TableCell align="right" sx={{ color: 'white', fontWeight: 'bold' }}>Tax Rate</TableCell>
              <TableCell align="right" sx={{ color: 'white', fontWeight: 'bold' }}>Tax Amount</TableCell>
              <TableCell align="right" sx={{ color: 'white', fontWeight: 'bold' }}>Total</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {invoice.items?.map((item, index) => (
              <TableRow key={item.id} sx={{ '&:nth-of-type(odd)': { bgcolor: '#fafafa' } }}>
                <TableCell>{index + 1}</TableCell>
                <TableCell>{item.description}</TableCell>
                <TableCell>{item.hsn_code || 'N/A'}</TableCell>
                <TableCell align="right">{item.quantity}</TableCell>
                <TableCell align="right">{formatCurrency(item.unit_price)}</TableCell>
                <TableCell align="right">{formatCurrency(item.unit_price * item.quantity)}</TableCell>
                <TableCell align="right">{item.tax_rate}%</TableCell>
                <TableCell align="right">{formatCurrency(item.tax_amount || 0)}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                  {formatCurrency(item.total_amount || 0)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Tax Breakup and Totals */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={7}>
          {/* Tax Breakup */}
          <Paper elevation={0} sx={{ p: 2, border: '1px solid #e0e0e0' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 2, color: '#1976d2' }}>
              TAX BREAKUP:
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 'bold' }}>Tax Type</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 'bold' }}>Amount</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {invoice.tax_breakup.cgst > 0 && (
                  <TableRow>
                    <TableCell>CGST</TableCell>
                    <TableCell align="right">{formatCurrency(invoice.tax_breakup.cgst)}</TableCell>
                  </TableRow>
                )}
                {invoice.tax_breakup.sgst > 0 && (
                  <TableRow>
                    <TableCell>SGST</TableCell>
                    <TableCell align="right">{formatCurrency(invoice.tax_breakup.sgst)}</TableCell>
                  </TableRow>
                )}
                {invoice.tax_breakup.igst > 0 && (
                  <TableRow>
                    <TableCell>IGST</TableCell>
                    <TableCell align="right">{formatCurrency(invoice.tax_breakup.igst)}</TableCell>
                  </TableRow>
                )}
                {invoice.tax_breakup.cess > 0 && (
                  <TableRow>
                    <TableCell>Cess</TableCell>
                    <TableCell align="right">{formatCurrency(invoice.tax_breakup.cess)}</TableCell>
                  </TableRow>
                )}
                <TableRow>
                  <TableCell sx={{ fontWeight: 'bold' }}>Total Tax</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                    {formatCurrency(invoice.tax_amount || 0)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Paper>
        </Grid>
        <Grid item xs={5}>
          {/* Totals */}
          <Paper elevation={0} sx={{ p: 2, border: '1px solid #e0e0e0' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="body2">Subtotal:</Typography>
              <Typography variant="body2">{formatCurrency(invoice.subtotal || 0)}</Typography>
            </Box>
            {invoice.discount_amount > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2">Discount:</Typography>
                <Typography variant="body2">-{formatCurrency(invoice.discount_amount)}</Typography>
              </Box>
            )}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="body2">Tax Amount:</Typography>
              <Typography variant="body2">{formatCurrency(invoice.tax_amount || 0)}</Typography>
            </Box>
            <Divider sx={{ my: 1 }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold' }}>Total Amount:</Typography>
              <Typography variant="h6" sx={{ fontWeight: 'bold', color: '#1976d2' }}>
                {formatCurrency(invoice.total_amount || 0)}
              </Typography>
            </Box>
            {invoice.paid_amount > 0 && (
              <>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2">Paid Amount:</Typography>
                  <Typography variant="body2">-{formatCurrency(invoice.paid_amount)}</Typography>
                </Box>
                <Divider sx={{ my: 1 }} />
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="h6" sx={{ fontWeight: 'bold' }}>Balance Due:</Typography>
                  <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'error.main' }}>
                    {formatCurrency(invoice.balance_amount || 0)}
                  </Typography>
                </Box>
              </>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* Bank Details */}
      {company.bank_name && (
        <Paper elevation={0} sx={{ p: 2, mb: 3, bgcolor: '#f5f5f5', border: '1px solid #e0e0e0' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: '#1976d2' }}>
            BANK DETAILS FOR PAYMENT:
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={4}>
              <Typography variant="body2">Bank Name:</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{company.bank_name}</Typography>
            </Grid>
            <Grid item xs={4}>
              <Typography variant="body2">Account Number:</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{company.bank_account}</Typography>
            </Grid>
            <Grid item xs={4}>
              <Typography variant="body2">IFSC Code:</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{company.bank_ifsc}</Typography>
            </Grid>
          </Grid>
        </Paper>
      )}

      {/* Notes and Terms */}
      {invoice.notes && (
        <Paper elevation={0} sx={{ p: 2, mb: 3, border: '1px solid #e0e0e0' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: '#1976d2' }}>
            NOTES:
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {invoice.notes}
          </Typography>
        </Paper>
      )}

      {/* Footer */}
      <Box sx={{ mt: 4, pt: 2, borderTop: '1px solid #e0e0e0' }}>
        <Grid container spacing={2}>
          <Grid item xs={6}>
            <Typography variant="body2" color="text.secondary">
              This is a computer-generated invoice and does not require a signature.
            </Typography>
          </Grid>
          <Grid item xs={6} sx={{ textAlign: 'right' }}>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
              For {company.name}
            </Typography>
            <Box sx={{ mt: 4, mb: 1 }}>
              <Divider sx={{ width: '200px', ml: 'auto' }} />
            </Box>
            <Typography variant="body2" color="text.secondary">
              Authorized Signatory
            </Typography>
          </Grid>
        </Grid>
      </Box>

      {/* Declaration */}
      <Box sx={{ mt: 3, p: 2, bgcolor: '#f5f5f5', border: '1px solid #e0e0e0' }}>
        <Typography variant="caption" color="text.secondary">
          <strong>Declaration:</strong> We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct. This invoice is subject to realization of payment.
        </Typography>
      </Box>
    </Box>
  );
};
