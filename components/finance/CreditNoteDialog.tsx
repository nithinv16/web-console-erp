'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Checkbox,
} from '@mui/material';
import { Receipt as ReceiptIcon } from '@mui/icons-material';
import type { Invoice, CreditNoteRequest } from '@/lib/services/invoice';
import { formatCurrency } from '@/lib/utils/formatting';

interface CreditNoteDialogProps {
  open: boolean;
  invoice: Invoice | null;
  onClose: () => void;
  onCreate: (request: CreditNoteRequest) => Promise<void>;
}

interface CreditItem {
  invoice_item_id: string;
  description: string;
  original_quantity: number;
  original_amount: number;
  credit_quantity: number;
  credit_amount: number;
  selected: boolean;
}

/**
 * Credit Note Dialog Component
 * 
 * Provides a dialog for creating credit notes for invoice returns/adjustments.
 * Requirement 5.7: Create credit notes
 */
export default function CreditNoteDialog({
  open,
  invoice,
  onClose,
  onCreate,
}: CreditNoteDialogProps) {
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [creditDate, setCreditDate] = useState(new Date().toISOString().split('T')[0]);
  const [items, setItems] = useState<CreditItem[]>([]);

  React.useEffect(() => {
    if (invoice && open) {
      // Initialize credit items from invoice items
      const creditItems: CreditItem[] = invoice.items?.map(item => ({
        invoice_item_id: item.id,
        description: item.description || '',
        original_quantity: item.quantity,
        original_amount: item.total_amount || 0,
        credit_quantity: 0,
        credit_amount: 0,
        selected: false,
      })) || [];
      setItems(creditItems);
      setReason('');
      setCreditDate(new Date().toISOString().split('T')[0]);
    }
  }, [invoice, open]);

  const handleItemSelect = (index: number, selected: boolean) => {
    const newItems = [...items];
    newItems[index].selected = selected;
    if (selected) {
      // Default to full quantity/amount
      newItems[index].credit_quantity = newItems[index].original_quantity;
      newItems[index].credit_amount = newItems[index].original_amount;
    } else {
      newItems[index].credit_quantity = 0;
      newItems[index].credit_amount = 0;
    }
    setItems(newItems);
  };

  const handleQuantityChange = (index: number, quantity: number) => {
    const newItems = [...items];
    const item = newItems[index];
    
    // Ensure quantity doesn't exceed original
    const validQuantity = Math.min(Math.max(0, quantity), item.original_quantity);
    item.credit_quantity = validQuantity;
    
    // Calculate proportional amount
    const ratio = validQuantity / item.original_quantity;
    item.credit_amount = item.original_amount * ratio;
    
    setItems(newItems);
  };

  const handleAmountChange = (index: number, amount: number) => {
    const newItems = [...items];
    const item = newItems[index];
    
    // Ensure amount doesn't exceed original
    const validAmount = Math.min(Math.max(0, amount), item.original_amount);
    item.credit_amount = validAmount;
    
    setItems(newItems);
  };

  const getTotalCreditAmount = () => {
    return items
      .filter(item => item.selected)
      .reduce((sum, item) => sum + item.credit_amount, 0);
  };

  const handleCreate = async () => {
    if (!invoice) return;

    const selectedItems = items.filter(item => item.selected);
    if (selectedItems.length === 0) {
      alert('Please select at least one item for credit note');
      return;
    }

    if (!reason.trim()) {
      alert('Please provide a reason for the credit note');
      return;
    }

    try {
      setLoading(true);

      const request: CreditNoteRequest = {
        invoice_id: invoice.id,
        credit_date: creditDate,
        reason: reason.trim(),
        items: selectedItems.map(item => ({
          invoice_item_id: item.invoice_item_id,
          quantity: item.credit_quantity,
          amount: item.credit_amount,
        })),
        created_by: '', // Will be set by the service
      };

      await onCreate(request);
      onClose();
    } catch (error) {
      console.error('Error creating credit note:', error);
      alert('Failed to create credit note');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Create Credit Note</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2 }}>
          {/* Invoice Info */}
          <Box sx={{ mb: 3, p: 2, backgroundColor: '#f5f5f5', borderRadius: 1 }}>
            <Typography variant="subtitle2" gutterBottom>
              Original Invoice: {invoice?.invoice_number}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              Date: {invoice?.invoice_date ? new Date(invoice.invoice_date).toLocaleDateString() : ''}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              Total Amount: {formatCurrency(invoice?.total_amount || 0)}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              Balance: {formatCurrency(invoice?.balance_amount || 0)}
            </Typography>
          </Box>

          {/* Credit Date */}
          <TextField
            fullWidth
            type="date"
            label="Credit Note Date"
            value={creditDate}
            onChange={(e) => setCreditDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{ mb: 2 }}
          />

          {/* Reason */}
          <TextField
            fullWidth
            multiline
            rows={2}
            label="Reason for Credit Note *"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Product return, Pricing error, Damaged goods"
            sx={{ mb: 3 }}
          />

          {/* Items Table */}
          <Typography variant="subtitle2" gutterBottom>
            Select Items for Credit:
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ mb: 2 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox">Select</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell align="right">Original Qty</TableCell>
                  <TableCell align="right">Credit Qty</TableCell>
                  <TableCell align="right">Original Amount</TableCell>
                  <TableCell align="right">Credit Amount</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item, index) => (
                  <TableRow key={item.invoice_item_id}>
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={item.selected}
                        onChange={(e) => handleItemSelect(index, e.target.checked)}
                      />
                    </TableCell>
                    <TableCell>{item.description}</TableCell>
                    <TableCell align="right">{item.original_quantity}</TableCell>
                    <TableCell align="right">
                      <TextField
                        type="number"
                        size="small"
                        value={item.credit_quantity}
                        onChange={(e) => handleQuantityChange(index, parseFloat(e.target.value) || 0)}
                        disabled={!item.selected}
                        inputProps={{
                          min: 0,
                          max: item.original_quantity,
                          step: 1,
                        }}
                        sx={{ width: 80 }}
                      />
                    </TableCell>
                    <TableCell align="right">
                      {formatCurrency(item.original_amount)}
                    </TableCell>
                    <TableCell align="right">
                      <TextField
                        type="number"
                        size="small"
                        value={item.credit_amount}
                        onChange={(e) => handleAmountChange(index, parseFloat(e.target.value) || 0)}
                        disabled={!item.selected}
                        inputProps={{
                          min: 0,
                          max: item.original_amount,
                          step: 0.01,
                        }}
                        sx={{ width: 100 }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {/* Total */}
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', p: 2, backgroundColor: '#e3f2fd', borderRadius: 1 }}>
            <Typography variant="h6">
              Total Credit Amount: {formatCurrency(getTotalCreditAmount())}
            </Typography>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleCreate}
          variant="contained"
          startIcon={<ReceiptIcon />}
          disabled={loading}
        >
          {loading ? 'Creating...' : 'Create Credit Note'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
