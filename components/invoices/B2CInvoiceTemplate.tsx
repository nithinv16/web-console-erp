/**
 * B2C Invoice Template Component
 * 
 * Simplified invoice template for B2C transactions with:
 * - Basic company and customer details
 * - Simple line items without HSN codes
 * - Total amount with minimal tax details
 * - Payment method and receipt information
 * 
 * Requirements: 2.3, 2.8
 */

'use client';

import React from 'react';
import { Box, Typography, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Divider, Grid, Chip } from '@mui/material';
import type { B2CInvoiceDetails } from '@/lib/services/b2c-invoice-workflow';

export interface B2CInvoiceTemplateProps {
  invoice: B2CInvoiceDetails;
  company: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    logo_url?: string;
  };
  customer: {
    name: string;
    phone?: string;
  };
}

export const B2CInvoiceTemplate: React.FC<B2CInvoiceTemplateProps> = ({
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

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getPaymentMethodLabel = (method?: string) => {
    switch (method) {
      case 'cash':
        return 'Cash';
      case 'upi':
        return 'UPI';
      case 'card':
        return 'Card';
      case 'credit':
        return 'Credit';
      default:
        return 'Cash';
    }
  };

  const isPaid = invoice.status === 'paid' || invoice.paid_amount >= invoice.total_amount;

  return (
    <Box sx={{ p: 3, maxWidth: '80mm', margin: '0 auto', bgcolor: 'white' }}>
      {/* Header */}
      <Box sx={{ mb: 2, textAlign: 'center', borderBottom: '2px dashed #ccc', pb: 2 }}>
        {company.logo_url && (
          <Box component="img" src={company.logo_url} alt={company.name} sx={{ height: 40, mb: 1 }} />
        )}
        <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
          {company.name}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          {company.address}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          {company.phone}
        </Typography>
      </Box>

      {/* Invoice Info */}
      <Box sx={{ mb: 2, textAlign: 'center' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 1 }}>
          {isPaid ? 'RECEIPT' : 'INVOICE'}
        </Typography>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="body2">Bill No:</Typography>
          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
            {invoice.invoice_number}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="body2">Date:</Typography>
          <Typography variant="body2">
            {formatDate(invoice.invoice_date)} {formatTime(invoice.invoice_date)}
          </Typography>
        </Box>
        {invoice.receipt_number && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">Receipt No:</Typography>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
              {invoice.receipt_number}
            </Typography>
          </Box>
        )}
      </Box>

      {/* Customer Info */}
      <Box sx={{ mb: 2, borderTop: '1px dashed #ccc', borderBottom: '1px dashed #ccc', py: 1 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="body2">Customer:</Typography>
          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
            {customer.name}
          </Typography>
        </Box>
        {customer.phone && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="body2">Phone:</Typography>
            <Typography variant="body2">{customer.phone}</Typography>
          </Box>
        )}
      </Box>

      {/* Line Items */}
      <TableContainer sx={{ mb: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 'bold', fontSize: '0.75rem', p: 0.5 }}>Item</TableCell>
              <TableCell align="center" sx={{ fontWeight: 'bold', fontSize: '0.75rem', p: 0.5 }}>Qty</TableCell>
              <TableCell align="right" sx={{ fontWeight: 'bold', fontSize: '0.75rem', p: 0.5 }}>Rate</TableCell>
              <TableCell align="right" sx={{ fontWeight: 'bold', fontSize: '0.75rem', p: 0.5 }}>Amount</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {invoice.items?.map((item, index) => (
              <TableRow key={item.id}>
                <TableCell sx={{ fontSize: '0.75rem', p: 0.5 }}>{item.description}</TableCell>
                <TableCell align="center" sx={{ fontSize: '0.75rem', p: 0.5 }}>{item.quantity}</TableCell>
                <TableCell align="right" sx={{ fontSize: '0.75rem', p: 0.5 }}>
                  {formatCurrency(item.unit_price)}
                </TableCell>
                <TableCell align="right" sx={{ fontSize: '0.75rem', p: 0.5, fontWeight: 'bold' }}>
                  {formatCurrency(item.total_amount || 0)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Totals */}
      <Box sx={{ mb: 2, borderTop: '1px dashed #ccc', pt: 1 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="body2">Subtotal:</Typography>
          <Typography variant="body2">{formatCurrency(invoice.subtotal || 0)}</Typography>
        </Box>
        {invoice.discount_amount > 0 && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">Discount:</Typography>
            <Typography variant="body2">-{formatCurrency(invoice.discount_amount)}</Typography>
          </Box>
        )}
        {invoice.tax_amount > 0 && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">Tax:</Typography>
            <Typography variant="body2">{formatCurrency(invoice.tax_amount)}</Typography>
          </Box>
        )}
        <Divider sx={{ my: 1 }} />
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>Total:</Typography>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
            {formatCurrency(invoice.total_amount || 0)}
          </Typography>
        </Box>
      </Box>

      {/* Payment Info */}
      {isPaid && (
        <Box sx={{ mb: 2, bgcolor: '#e8f5e9', p: 1, borderRadius: 1 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>Payment Status:</Typography>
            <Chip label="PAID" color="success" size="small" />
          </Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">Method:</Typography>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
              {getPaymentMethodLabel(invoice.payment_method)}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="body2">Amount Paid:</Typography>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
              {formatCurrency(invoice.paid_amount || 0)}
            </Typography>
          </Box>
        </Box>
      )}

      {!isPaid && invoice.balance_amount > 0 && (
        <Box sx={{ mb: 2, bgcolor: '#fff3e0', p: 1, borderRadius: 1 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>Amount Due:</Typography>
            <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'error.main' }}>
              {formatCurrency(invoice.balance_amount)}
            </Typography>
          </Box>
        </Box>
      )}

      {/* Notes */}
      {invoice.notes && (
        <Box sx={{ mb: 2, borderTop: '1px dashed #ccc', pt: 1 }}>
          <Typography variant="caption" color="text.secondary">
            <strong>Note:</strong> {invoice.notes}
          </Typography>
        </Box>
      )}

      {/* Footer */}
      <Box sx={{ textAlign: 'center', borderTop: '2px dashed #ccc', pt: 2 }}>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
          Thank you for your business!
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          {company.email}
        </Typography>
        {isPaid && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, fontStyle: 'italic' }}>
            This is a computer-generated receipt
          </Typography>
        )}
      </Box>
    </Box>
  );
};
