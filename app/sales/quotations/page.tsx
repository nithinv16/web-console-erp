// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  CircularProgress,
  Alert,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  Menu,
  MenuItem,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Visibility as ViewIcon,
  Send as SendIcon,
  CheckCircle as AcceptIcon,
  Cancel as RejectIcon,
  ShoppingCart as ConvertIcon,
  MoreVert as MoreIcon,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { Quotation, quotationService } from '@/lib/services/quotation';
import QuotationForm from '@/components/quotations/QuotationForm';
import { formatCurrency, formatDate } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';

export default function QuotationsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [menuQuotation, setMenuQuotation] = useState<Quotation | null>(null);

  useEffect(() => {
    if (user?.company_id) {
      loadQuotations();
    }
  }, [user]);

  const loadQuotations = async () => {
    if (!user?.company_id) return;

    try {
      setLoading(true);
      setError(null);

      const data = await quotationService.getQuotations(user.company_id);
      setQuotations(data);
    } catch (err) {
      console.error('Error loading quotations:', err);
      setError('Failed to load quotations');
    } finally {
      setLoading(false);
    }
  };

  const handleAddQuotation = () => {
    setSelectedQuotation(null);
    setFormOpen(true);
  };

  const handleEditQuotation = (quotation: Quotation) => {
    setSelectedQuotation(quotation);
    setFormOpen(true);
  };

  const handleViewQuotation = (quotationId: string) => {
    router.push(`/sales/quotations/${quotationId}`);
  };

  const handleSaveQuotation = async (quotation: Quotation) => {
    setFormOpen(false);
    await loadQuotations();
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, quotation: Quotation) => {
    setAnchorEl(event.currentTarget);
    setMenuQuotation(quotation);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setMenuQuotation(null);
  };

  const handleSendQuotation = async (quotation: Quotation) => {
    try {
      await quotationService.sendQuotation(quotation.id);
      await loadQuotations();
      handleMenuClose();
    } catch (err) {
      console.error('Error sending quotation:', err);
      alert('Failed to send quotation');
    }
  };

  const handleAcceptQuotation = async (quotation: Quotation) => {
    try {
      await quotationService.acceptQuotation(quotation.id);
      await loadQuotations();
      handleMenuClose();
    } catch (err) {
      console.error('Error accepting quotation:', err);
      alert('Failed to accept quotation');
    }
  };

  const handleRejectQuotation = async (quotation: Quotation) => {
    const reason = prompt('Enter rejection reason (optional):');
    try {
      await quotationService.rejectQuotation(quotation.id, reason || undefined);
      await loadQuotations();
      handleMenuClose();
    } catch (err) {
      console.error('Error rejecting quotation:', err);
      alert('Failed to reject quotation');
    }
  };

  const handleConvertToSalesOrder = async (quotation: Quotation) => {
    if (!confirm('Convert this quotation to a sales order?')) return;

    try {
      const salesOrder = await quotationService.convertToSalesOrder(quotation.id, user!.id);
      await loadQuotations();
      handleMenuClose();
      router.push(`/sales/orders/${salesOrder.id}`);
    } catch (err: any) {
      console.error('Error converting quotation:', err);
      alert(err.message || 'Failed to convert quotation');
    }
  };

  const getStatusColor = (status: string): 'default' | 'primary' | 'success' | 'error' | 'warning' | 'info' => {
    switch (status) {
      case 'draft': return 'default';
      case 'sent': return 'info';
      case 'accepted': return 'success';
      case 'rejected': return 'error';
      case 'expired': return 'warning';
      case 'converted': return 'primary';
      default: return 'default';
    }
  };

  if (loading && quotations.length === 0) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">
          Quotations
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleAddQuotation}
        >
          New Quotation
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Quotation #</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Valid Until</TableCell>
                <TableCell>Customer</TableCell>
                <TableCell align="right">Amount</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {quotations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center">
                    <Typography variant="body2" color="text.secondary">
                      No quotations found
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                quotations.map((quotation) => (
                  <TableRow key={quotation.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {quotation.quotation_number}
                      </Typography>
                    </TableCell>
                    <TableCell>{formatDate(quotation.quotation_date)}</TableCell>
                    <TableCell>{formatDate(quotation.valid_until)}</TableCell>
                    <TableCell>{quotation.customer_id}</TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {formatCurrency(quotation.total_amount)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={quotation.status}
                        color={getStatusColor(quotation.status)}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        onClick={() => handleViewQuotation(quotation.id)}
                        title="View"
                      >
                        <ViewIcon />
                      </IconButton>
                      {quotation.status === 'draft' && (
                        <IconButton
                          size="small"
                          onClick={() => handleEditQuotation(quotation)}
                          title="Edit"
                        >
                          <EditIcon />
                        </IconButton>
                      )}
                      <IconButton
                        size="small"
                        onClick={(e) => handleMenuOpen(e, quotation)}
                        title="More Actions"
                      >
                        <MoreIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Actions Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
      >
        {menuQuotation?.status === 'draft' && (
          <MenuItem onClick={() => menuQuotation && handleSendQuotation(menuQuotation)}>
            <SendIcon sx={{ mr: 1 }} fontSize="small" />
            Send to Customer
          </MenuItem>
        )}
        {menuQuotation?.status === 'sent' && [
          <MenuItem key="accept" onClick={() => menuQuotation && handleAcceptQuotation(menuQuotation)}>
            <AcceptIcon sx={{ mr: 1 }} fontSize="small" />
            Mark as Accepted
          </MenuItem>,
          <MenuItem key="reject" onClick={() => menuQuotation && handleRejectQuotation(menuQuotation)}>
            <RejectIcon sx={{ mr: 1 }} fontSize="small" />
            Mark as Rejected
          </MenuItem>
        ]}
        {menuQuotation?.status === 'accepted' && (
          <MenuItem onClick={() => menuQuotation && handleConvertToSalesOrder(menuQuotation)}>
            <ConvertIcon sx={{ mr: 1 }} fontSize="small" />
            Convert to Sales Order
          </MenuItem>
        )}
      </Menu>

      {/* Quotation Form Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>
          {selectedQuotation ? 'Edit Quotation' : 'New Quotation'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <QuotationForm
              quotation={selectedQuotation}
              onSave={handleSaveQuotation}
              onCancel={() => setFormOpen(false)}
            />
          </Box>
        </DialogContent>
      </Dialog>
    </Container>
  );
}
