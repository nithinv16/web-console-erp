'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Paper,
  Typography,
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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import SendIcon from '@mui/icons-material/Send';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import FilterListIcon from '@mui/icons-material/FilterList';
import { useRouter } from 'next/navigation';
import { purchaseOrderService, PurchaseOrderWithDetails } from '@/lib/services/purchase-order';
import { formatCurrency, formatDate } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrderWithDetails | null>(null);
  const [actionDialog, setActionDialog] = useState<{
    open: boolean;
    action: 'send' | 'approve' | 'cancel' | null;
    po: PurchaseOrderWithDetails | null;
  }>({ open: false, action: null, po: null });

  // Filters
  const [filters, setFilters] = useState({
    status: '',
    supplier_id: '',
    from_date: '',
    to_date: '',
    search: '',
  });

  // Re-run once the seller id resolves; on first render the auth context may still be
  // loading, and a one-shot effect would leave the error state up for good.
  useEffect(() => {
    if (sellerId) loadPurchaseOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerId]);

  const loadPurchaseOrders = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!sellerId) {
        throw new Error('You must be signed in to view purchase orders');
      }

      const filterParams = {
        status: filters.status || undefined,
        supplier_id: filters.supplier_id || undefined,
        from_date: filters.from_date || undefined,
        to_date: filters.to_date || undefined,
        search: filters.search || undefined,
      };

      const data = await purchaseOrderService.getPurchaseOrders(
        sellerId,
        filterParams as any
      );
      setPurchaseOrders(data);
    } catch (err: any) {
      console.error('Error loading purchase orders:', err);
      setError(err.message || 'Failed to load purchase orders');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateNew = () => {
    router.push('/procurement/purchase-orders/new');
  };

  const handleView = (po: PurchaseOrderWithDetails) => {
    router.push(`/procurement/purchase-orders/${po.id}`);
  };

  const handleEdit = (po: PurchaseOrderWithDetails) => {
    if (po.status === 'draft') {
      router.push(`/procurement/purchase-orders/${po.id}/edit`);
    }
  };

  const handleSend = async (po: PurchaseOrderWithDetails) => {
    setActionDialog({ open: true, action: 'send', po });
  };

  const handleApprove = async (po: PurchaseOrderWithDetails) => {
    setActionDialog({ open: true, action: 'approve', po });
  };

  const handleCancel = async (po: PurchaseOrderWithDetails) => {
    setActionDialog({ open: true, action: 'cancel', po });
  };

  const executeAction = async () => {
    if (!actionDialog.po || !actionDialog.action || !user) return;

    try {
      switch (actionDialog.action) {
        case 'send':
          await purchaseOrderService.sendPurchaseOrder(actionDialog.po.id, user.id);
          break;
        case 'approve':
          await purchaseOrderService.approvePurchaseOrder(actionDialog.po.id, user.id);
          break;
        case 'cancel':
          await purchaseOrderService.cancelPurchaseOrder(actionDialog.po.id);
          break;
      }

      setActionDialog({ open: false, action: null, po: null });
      loadPurchaseOrders();
    } catch (err: any) {
      console.error('Error executing action:', err);
      setError(err.message || 'Failed to execute action');
    }
  };

  const getStatusColor = (status: string): 'default' | 'primary' | 'success' | 'warning' | 'error' => {
    switch (status) {
      case 'draft':
        return 'default';
      case 'sent':
        return 'primary';
      case 'confirmed':
        return 'primary';
      case 'partial':
        return 'warning';
      case 'received':
        return 'success';
      case 'cancelled':
        return 'error';
      default:
        return 'default';
    }
  };

  const getStatusLabel = (status: string): string => {
    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Purchase Orders
        </Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<FilterListIcon />}
            onClick={() => setShowFilters(!showFilters)}
          >
            Filters
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleCreateNew}
          >
            New Purchase Order
          </Button>
        </Box>
      </Box>

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Filters */}
      {showFilters && (
        <Paper sx={{ p: 2, mb: 3 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                label="Status"
                select
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              >
                <MenuItem value="">All</MenuItem>
                <MenuItem value="draft">Draft</MenuItem>
                <MenuItem value="sent">Sent</MenuItem>
                <MenuItem value="confirmed">Confirmed</MenuItem>
                <MenuItem value="partial">Partial</MenuItem>
                <MenuItem value="received">Received</MenuItem>
                <MenuItem value="cancelled">Cancelled</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                label="From Date"
                type="date"
                InputLabelProps={{ shrink: true }}
                value={filters.from_date}
                onChange={(e) => setFilters({ ...filters, from_date: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                label="To Date"
                type="date"
                InputLabelProps={{ shrink: true }}
                value={filters.to_date}
                onChange={(e) => setFilters({ ...filters, to_date: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                label="Search"
                placeholder="PO Number, Notes..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                <Button
                  variant="outlined"
                  onClick={() => setFilters({
                    status: '',
                    supplier_id: '',
                    from_date: '',
                    to_date: '',
                    search: '',
                  })}
                >
                  Clear
                </Button>
                <Button variant="contained" onClick={loadPurchaseOrders}>
                  Apply Filters
                </Button>
              </Box>
            </Grid>
          </Grid>
        </Paper>
      )}

      {/* Purchase Orders Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>PO Number</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Supplier</TableCell>
              <TableCell>Warehouse</TableCell>
              <TableCell align="right">Total Amount</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Expected Delivery</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  Loading...
                </TableCell>
              </TableRow>
            ) : purchaseOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  No purchase orders found
                </TableCell>
              </TableRow>
            ) : (
              purchaseOrders.map((po) => (
                <TableRow key={po.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight="medium">
                      {po.po_number}
                    </Typography>
                  </TableCell>
                  <TableCell>{formatDate(po.order_date)}</TableCell>
                  <TableCell>{po.supplier?.name || 'N/A'}</TableCell>
                  <TableCell>{po.warehouse?.name || 'N/A'}</TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" fontWeight="medium">
                      {formatCurrency(po.total_amount)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={getStatusLabel(po.status)}
                      color={getStatusColor(po.status)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    {po.expected_delivery_date
                      ? formatDate(po.expected_delivery_date)
                      : 'Not set'}
                  </TableCell>
                  <TableCell align="right">
                    <IconButton size="small" onClick={() => handleView(po)} title="View">
                      <VisibilityIcon fontSize="small" />
                    </IconButton>
                    {po.status === 'draft' && (
                      <>
                        <IconButton size="small" onClick={() => handleEdit(po)} title="Edit">
                          <EditIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleSend(po)}
                          title="Send to Supplier"
                        >
                          <SendIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleApprove(po)}
                          title="Approve"
                        >
                          <CheckCircleIcon fontSize="small" />
                        </IconButton>
                      </>
                    )}
                    {['draft', 'sent'].includes(po.status) && (
                      <IconButton
                        size="small"
                        onClick={() => handleCancel(po)}
                        title="Cancel"
                        color="error"
                      >
                        <CancelIcon fontSize="small" />
                      </IconButton>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Action Confirmation Dialog */}
      <Dialog open={actionDialog.open} onClose={() => setActionDialog({ open: false, action: null, po: null })}>
        <DialogTitle>
          Confirm {actionDialog.action?.charAt(0).toUpperCase()}{actionDialog.action?.slice(1)}
        </DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to {actionDialog.action} purchase order{' '}
            <strong>{actionDialog.po?.po_number}</strong>?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActionDialog({ open: false, action: null, po: null })}>
            Cancel
          </Button>
          <Button onClick={executeAction} variant="contained" color="primary">
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
