'use client';

/**
 * Quick Payment Dialog Component
 * Cash/UPI/Card payment with automatic change calculation
 * 
 * Requirements: 8.3
 */

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Grid,
  TextField,
  Typography,
  Box,
  Alert,
  Chip,
  Divider,
  Paper
} from '@mui/material';
import {
  Payment as PaymentIcon,
  CurrencyRupee as CashIcon,
  QrCode2 as UPIIcon,
  CreditCard as CardIcon,
  Print as PrintIcon
} from '@mui/icons-material';
import { quickPaymentService, QuickPaymentRequest, QuickPaymentResult } from '@/lib/services/quick-payment';

interface QuickPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  invoiceId: string;
  totalAmount: number;
  onPaymentComplete: (result: QuickPaymentResult) => void;
}

export default function QuickPaymentDialog({
  open,
  onClose,
  invoiceId,
  totalAmount,
  onPaymentComplete
}: QuickPaymentDialogProps) {
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD'>('CASH');
  const [amountReceived, setAmountReceived] = useState(totalAmount.toString());
  const [upiReference, setUpiReference] = useState('');
  const [cardReference, setCardReference] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changeAmount, setChangeAmount] = useState(0);
  const [denominations, setDenominations] = useState<any>(null);

  // Calculate change when amount changes
  useEffect(() => {
    const received = parseFloat(amountReceived) || 0;
    if (received >= totalAmount) {
      const change = quickPaymentService.calculateChange(totalAmount, received);
      setChangeAmount(change.changeAmount);
      setDenominations(change.denominations);
    } else {
      setChangeAmount(0);
      setDenominations(null);
    }
  }, [amountReceived, totalAmount]);

  // Quick amount buttons
  const quickAmounts = [
    totalAmount,
    Math.ceil(totalAmount / 10) * 10, // Round up to nearest 10
    Math.ceil(totalAmount / 50) * 50, // Round up to nearest 50
    Math.ceil(totalAmount / 100) * 100 // Round up to nearest 100
  ].filter((v, i, a) => a.indexOf(v) === i); // Remove duplicates

  const handleQuickAmount = (amount: number) => {
    setAmountReceived(amount.toString());
  };

  const handleProcessPayment = async () => {
    setProcessing(true);
    setError(null);

    try {
      const request: QuickPaymentRequest = {
        invoiceId,
        paymentMethod,
        amountReceived: parseFloat(amountReceived),
        upiReference: paymentMethod === 'UPI' ? upiReference : undefined,
        cardReference: paymentMethod === 'CARD' ? cardReference : undefined
      };

      const result = await quickPaymentService.processPayment(request);

      if (result.success) {
        onPaymentComplete(result);
        onClose();
      } else {
        setError(result.error || 'Payment failed');
      }
    } catch (err) {
      setError('Failed to process payment');
    } finally {
      setProcessing(false);
    }
  };

  const handleClose = () => {
    if (!processing) {
      onClose();
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <PaymentIcon sx={{ mr: 1 }} />
          Quick Payment
        </Box>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {/* Total Amount */}
        <Paper sx={{ p: 2, mb: 3, bgcolor: 'primary.light', textAlign: 'center' }}>
          <Typography variant="subtitle2" color="primary.contrastText">
            Total Amount
          </Typography>
          <Typography variant="h3" fontWeight="bold" color="primary.contrastText">
            ₹{totalAmount.toFixed(2)}
          </Typography>
        </Paper>

        {/* Payment Method Selection */}
        <Typography variant="subtitle1" gutterBottom>
          Payment Method:
        </Typography>
        <Grid container spacing={1} sx={{ mb: 3 }}>
          <Grid item xs={4}>
            <Button
              fullWidth
              variant={paymentMethod === 'CASH' ? 'contained' : 'outlined'}
              onClick={() => setPaymentMethod('CASH')}
              sx={{ height: 80, flexDirection: 'column' }}
            >
              <CashIcon sx={{ fontSize: 32, mb: 1 }} />
              Cash
            </Button>
          </Grid>
          <Grid item xs={4}>
            <Button
              fullWidth
              variant={paymentMethod === 'UPI' ? 'contained' : 'outlined'}
              onClick={() => setPaymentMethod('UPI')}
              sx={{ height: 80, flexDirection: 'column' }}
            >
              <UPIIcon sx={{ fontSize: 32, mb: 1 }} />
              UPI
            </Button>
          </Grid>
          <Grid item xs={4}>
            <Button
              fullWidth
              variant={paymentMethod === 'CARD' ? 'contained' : 'outlined'}
              onClick={() => setPaymentMethod('CARD')}
              sx={{ height: 80, flexDirection: 'column' }}
            >
              <CardIcon sx={{ fontSize: 32, mb: 1 }} />
              Card
            </Button>
          </Grid>
        </Grid>

        {/* Amount Received */}
        <TextField
          fullWidth
          label="Amount Received"
          type="number"
          value={amountReceived}
          onChange={(e) => setAmountReceived(e.target.value)}
          sx={{ mb: 2 }}
          InputProps={{
            startAdornment: <Typography sx={{ mr: 1 }}>₹</Typography>
          }}
        />

        {/* Quick Amount Buttons */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="caption" color="text.secondary" gutterBottom>
            Quick amounts:
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {quickAmounts.map((amount) => (
              <Chip
                key={amount}
                label={`₹${amount}`}
                onClick={() => handleQuickAmount(amount)}
                color={parseFloat(amountReceived) === amount ? 'primary' : 'default'}
              />
            ))}
          </Box>
        </Box>

        {/* Reference Number for UPI/Card */}
        {paymentMethod === 'UPI' && (
          <TextField
            fullWidth
            label="UPI Transaction ID (Optional)"
            value={upiReference}
            onChange={(e) => setUpiReference(e.target.value)}
            sx={{ mb: 2 }}
          />
        )}

        {paymentMethod === 'CARD' && (
          <TextField
            fullWidth
            label="Card Transaction ID (Optional)"
            value={cardReference}
            onChange={(e) => setCardReference(e.target.value)}
            sx={{ mb: 2 }}
          />
        )}

        {/* Change Calculation */}
        {changeAmount > 0 && (
          <Paper sx={{ p: 2, bgcolor: 'success.light' }}>
            <Typography variant="h6" color="success.contrastText" gutterBottom>
              Change to Return: ₹{changeAmount.toFixed(2)}
            </Typography>

            {denominations && (
              <Box sx={{ mt: 2 }}>
                {denominations.notes.length > 0 && (
                  <Box sx={{ mb: 1 }}>
                    <Typography variant="caption" color="success.contrastText">
                      Notes:
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 0.5 }}>
                      {denominations.notes.map((note: any, index: number) => (
                        <Chip
                          key={index}
                          label={`₹${note.value} × ${note.count}`}
                          size="small"
                          sx={{ bgcolor: 'success.dark', color: 'white' }}
                        />
                      ))}
                    </Box>
                  </Box>
                )}

                {denominations.coins.length > 0 && (
                  <Box>
                    <Typography variant="caption" color="success.contrastText">
                      Coins:
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 0.5 }}>
                      {denominations.coins.map((coin: any, index: number) => (
                        <Chip
                          key={index}
                          label={`₹${coin.value} × ${coin.count}`}
                          size="small"
                          sx={{ bgcolor: 'success.dark', color: 'white' }}
                        />
                      ))}
                    </Box>
                  </Box>
                )}
              </Box>
            )}
          </Paper>
        )}

        {parseFloat(amountReceived) < totalAmount && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            Amount received is less than total amount
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ p: 2 }}>
        <Button onClick={handleClose} disabled={processing}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleProcessPayment}
          disabled={processing || parseFloat(amountReceived) < totalAmount}
          size="large"
        >
          {processing ? 'Processing...' : 'Complete Payment'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
