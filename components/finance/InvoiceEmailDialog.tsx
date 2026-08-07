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
  Chip,
} from '@mui/material';
import { Send as SendIcon } from '@mui/icons-material';
import type { Invoice } from '@/lib/services/invoice';

interface InvoiceEmailDialogProps {
  open: boolean;
  invoice: Invoice | null;
  onClose: () => void;
  onSend: (emailData: EmailData) => Promise<void>;
}

export interface EmailData {
  to: string[];
  cc?: string[];
  subject: string;
  body: string;
  attachPDF: boolean;
}

/**
 * Invoice Email Dialog Component
 * 
 * Provides a dialog for composing and sending invoice emails.
 * Requirement 5.7: Email invoice to customer
 */
export default function InvoiceEmailDialog({
  open,
  invoice,
  onClose,
  onSend,
}: InvoiceEmailDialogProps) {
  const [loading, setLoading] = useState(false);
  const [emailData, setEmailData] = useState<EmailData>({
    to: [],
    cc: [],
    subject: '',
    body: '',
    attachPDF: true,
  });

  React.useEffect(() => {
    if (invoice && open) {
      // Pre-fill email data based on invoice
      const defaultSubject = `Invoice ${invoice.invoice_number} from ${invoice.company_id}`;
      const defaultBody = `Dear Customer,

Please find attached invoice ${invoice.invoice_number} dated ${new Date(invoice.invoice_date).toLocaleDateString()}.

Invoice Details:
- Invoice Number: ${invoice.invoice_number}
- Invoice Date: ${new Date(invoice.invoice_date).toLocaleDateString()}
- Due Date: ${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'N/A'}
- Total Amount: ${invoice.total_amount}

Please make the payment by the due date.

Thank you for your business!

Best regards,
${invoice.company_id}`;

      setEmailData({
        to: [],
        cc: [],
        subject: defaultSubject,
        body: defaultBody,
        attachPDF: true,
      });
    }
  }, [invoice, open]);

  const handleSend = async () => {
    if (emailData.to.length === 0) {
      alert('Please enter at least one recipient email address');
      return;
    }

    try {
      setLoading(true);
      await onSend(emailData);
      onClose();
    } catch (error) {
      console.error('Error sending email:', error);
      alert('Failed to send email');
    } finally {
      setLoading(false);
    }
  };

  const handleAddEmail = (field: 'to' | 'cc', email: string) => {
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailData({
        ...emailData,
        [field]: [...emailData[field]!, email],
      });
    }
  };

  const handleRemoveEmail = (field: 'to' | 'cc', index: number) => {
    setEmailData({
      ...emailData,
      [field]: emailData[field]!.filter((_, i) => i !== index),
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Send Invoice via Email</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2 }}>
          {/* Invoice Info */}
          <Box sx={{ mb: 3, p: 2, backgroundColor: '#f5f5f5', borderRadius: 1 }}>
            <Typography variant="subtitle2" gutterBottom>
              Invoice: {invoice?.invoice_number}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              Date: {invoice?.invoice_date ? new Date(invoice.invoice_date).toLocaleDateString() : ''}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              Amount: {invoice?.total_amount}
            </Typography>
          </Box>

          {/* To Field */}
          <Box sx={{ mb: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              To: *
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1 }}>
              {emailData.to.map((email, index) => (
                <Chip
                  key={index}
                  label={email}
                  onDelete={() => handleRemoveEmail('to', index)}
                  size="small"
                />
              ))}
            </Box>
            <TextField
              fullWidth
              size="small"
              placeholder="Enter email and press Enter"
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const target = e.target as HTMLInputElement;
                  handleAddEmail('to', target.value);
                  target.value = '';
                }
              }}
            />
          </Box>

          {/* CC Field */}
          <Box sx={{ mb: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              CC:
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1 }}>
              {emailData.cc?.map((email, index) => (
                <Chip
                  key={index}
                  label={email}
                  onDelete={() => handleRemoveEmail('cc', index)}
                  size="small"
                />
              ))}
            </Box>
            <TextField
              fullWidth
              size="small"
              placeholder="Enter email and press Enter"
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const target = e.target as HTMLInputElement;
                  handleAddEmail('cc', target.value);
                  target.value = '';
                }
              }}
            />
          </Box>

          {/* Subject */}
          <TextField
            fullWidth
            label="Subject"
            value={emailData.subject}
            onChange={(e) => setEmailData({ ...emailData, subject: e.target.value })}
            sx={{ mb: 2 }}
          />

          {/* Body */}
          <TextField
            fullWidth
            multiline
            rows={10}
            label="Message"
            value={emailData.body}
            onChange={(e) => setEmailData({ ...emailData, body: e.target.value })}
            sx={{ mb: 2 }}
          />

          {/* Attachment Info */}
          <Box sx={{ p: 2, backgroundColor: '#e3f2fd', borderRadius: 1 }}>
            <Typography variant="body2">
              📎 Invoice PDF will be attached to this email
            </Typography>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleSend}
          variant="contained"
          startIcon={<SendIcon />}
          disabled={loading}
        >
          {loading ? 'Sending...' : 'Send Email'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
