'use client';

import React from 'react';
import {
  Box,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Grid,
  Divider,
} from '@mui/material';
import { formatCurrency } from '@/lib/utils/formatting';
import type { InvoicePDFData } from '@/lib/services/invoice';

interface InvoicePDFProps {
  data: InvoicePDFData;
}

/**
 * Invoice PDF Component
 * 
 * This component renders an invoice in a print-friendly format with company branding.
 * It can be used with libraries like react-to-pdf or html2pdf for PDF generation.
 * 
 * Requirement 5.7: Generate PDF with company branding
 */
export default function InvoicePDF({ data }: InvoicePDFProps) {
  const { invoice, company, party } = data;

  const calculateSubtotal = () => {
    return invoice.items?.reduce((sum, item) => {
      return sum + (item.quantity * item.unit_price);
    }, 0) || 0;
  };

  return (
    <Box
      sx={{
        p: 4,
        maxWidth: '210mm',
        minHeight: '297mm',
        margin: '0 auto',
        backgroundColor: 'white',
        '@media print': {
          p: 2,
        },
      }}
    >
      {/* Header with Company Logo and Details */}
      <Box sx={{ mb: 4 }}>
        <Grid container spacing={2}>
          <Grid item xs={8}>
            {company.logo_url && (
              <Box
                component="img"
                src={company.logo_url}
                alt={company.name}
                sx={{ maxHeight: 80, mb: 2 }}
              />
            )}
            <Typography variant="h4" gutterBottom>
              {company.name}
            </Typography>
            {company.address && (
              <Typography variant="body2" color="textSecondary">
                {company.address}
              </Typography>
            )}
            {company.phone && (
              <Typography variant="body2" color="textSecondary">
                Phone: {company.phone}
              </Typography>
            )}
            {company.email && (
              <Typography variant="body2" color="textSecondary">
                Email: {company.email}
              </Typography>
            )}
            {company.gst_number && (
              <Typography variant="body2" color="textSecondary">
                GST: {company.gst_number}
              </Typography>
            )}
          </Grid>
          <Grid item xs={4} sx={{ textAlign: 'right' }}>
            <Typography variant="h5" gutterBottom>
              {invoice.invoice_type === 'sales' ? 'INVOICE' : 'PURCHASE INVOICE'}
            </Typography>
            <Typography variant="body2">
              <strong>Invoice #:</strong> {invoice.invoice_number}
            </Typography>
            <Typography variant="body2">
              <strong>Date:</strong> {new Date(invoice.invoice_date).toLocaleDateString()}
            </Typography>
            {invoice.due_date && (
              <Typography variant="body2">
                <strong>Due Date:</strong> {new Date(invoice.due_date).toLocaleDateString()}
              </Typography>
            )}
          </Grid>
        </Grid>
      </Box>

      <Divider sx={{ my: 3 }} />

      {/* Bill To / Bill From */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h6" gutterBottom>
          {invoice.invoice_type === 'sales' ? 'Bill To:' : 'Bill From:'}
        </Typography>
        <Typography variant="body1">
          <strong>{party.name}</strong>
        </Typography>
        {party.address && (
          <Typography variant="body2" color="textSecondary">
            {party.address}
          </Typography>
        )}
        {party.phone && (
          <Typography variant="body2" color="textSecondary">
            Phone: {party.phone}
          </Typography>
        )}
        {party.email && (
          <Typography variant="body2" color="textSecondary">
            Email: {party.email}
          </Typography>
        )}
        {party.gst_number && (
          <Typography variant="body2" color="textSecondary">
            GST: {party.gst_number}
          </Typography>
        )}
      </Box>

      {/* Invoice Items Table */}
      <TableContainer component={Paper} variant="outlined" sx={{ mb: 3 }}>
        <Table>
          <TableHead>
            <TableRow sx={{ backgroundColor: '#f5f5f5' }}>
              <TableCell><strong>#</strong></TableCell>
              <TableCell><strong>Description</strong></TableCell>
              <TableCell align="right"><strong>Qty</strong></TableCell>
              <TableCell align="right"><strong>Unit Price</strong></TableCell>
              <TableCell align="right"><strong>Tax</strong></TableCell>
              <TableCell align="right"><strong>Total</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {invoice.items?.map((item, index) => (
              <TableRow key={item.id}>
                <TableCell>{index + 1}</TableCell>
                <TableCell>{item.description}</TableCell>
                <TableCell align="right">{item.quantity}</TableCell>
                <TableCell align="right">{formatCurrency(item.unit_price)}</TableCell>
                <TableCell align="right">
                  {(item.tax_amount || 0) > 0 ? formatCurrency(item.tax_amount || 0) : '-'}
                </TableCell>
                <TableCell align="right">{formatCurrency(item.total_amount || 0)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Totals */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 4 }}>
        <Box sx={{ width: 300 }}>
          <Grid container spacing={1}>
            <Grid item xs={6}>
              <Typography>Subtotal:</Typography>
            </Grid>
            <Grid item xs={6}>
              <Typography align="right">{formatCurrency(invoice.subtotal || 0)}</Typography>
            </Grid>
            {(invoice.tax_amount || 0) > 0 && (
              <>
                <Grid item xs={6}>
                  <Typography>Tax:</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography align="right">{formatCurrency(invoice.tax_amount || 0)}</Typography>
                </Grid>
              </>
            )}
            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
            </Grid>
            <Grid item xs={6}>
              <Typography variant="h6">Total:</Typography>
            </Grid>
            <Grid item xs={6}>
              <Typography variant="h6" align="right">
                {formatCurrency(invoice.total_amount || 0)}
              </Typography>
            </Grid>
            {invoice.paid_amount > 0 && (
              <>
                <Grid item xs={6}>
                  <Typography>Paid:</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography align="right" color="success.main">
                    -{formatCurrency(invoice.paid_amount || 0)}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="h6" color="error.main">
                    Balance Due:
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="h6" align="right" color="error.main">
                    {formatCurrency(invoice.balance_amount || 0)}
                  </Typography>
                </Grid>
              </>
            )}
          </Grid>
        </Box>
      </Box>

      {/* Notes and Payment Terms */}
      {(invoice.notes || invoice.payment_terms) && (
        <Box sx={{ mb: 4 }}>
          {invoice.notes && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Notes:
              </Typography>
              <Typography variant="body2" color="textSecondary">
                {invoice.notes}
              </Typography>
            </Box>
          )}
          {invoice.payment_terms && (
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Payment Terms:
              </Typography>
              <Typography variant="body2" color="textSecondary">
                {invoice.payment_terms}
              </Typography>
            </Box>
          )}
        </Box>
      )}

      {/* Footer */}
      <Box sx={{ mt: 6, pt: 2, borderTop: '1px solid #e0e0e0' }}>
        <Typography variant="body2" color="textSecondary" align="center">
          Thank you for your business!
        </Typography>
        <Typography variant="caption" color="textSecondary" align="center" display="block">
          This is a computer-generated invoice and does not require a signature.
        </Typography>
      </Box>
    </Box>
  );
}

/**
 * Helper function to generate PDF from the component
 * This can be used with libraries like jsPDF or html2pdf
 */
export const generatePDFFromInvoice = async (data: InvoicePDFData): Promise<void> => {
  // This is a placeholder for actual PDF generation
  // You would typically use a library like:
  // - jsPDF with html2canvas
  // - react-pdf
  // - puppeteer (server-side)
  
  console.log('PDF generation would happen here with data:', data);
  
  // Example with window.print():
  window.print();
};
