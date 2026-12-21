// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Grid,
  Card,
  CardContent,
  Alert,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  CircularProgress,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  PlayArrow as StartIcon,
  Stop as StopIcon,
  CheckCircle as CompleteIcon,
  Refresh as RefreshIcon,
  Inventory as InventoryIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { productionService, type ProductionOrder, type MaterialRequirement } from '@/lib/services/production';
import { formatDate, formatCurrency } from '@/lib/utils/formatting';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function ProductionOrdersPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null);
  const [tabValue, setTabValue] = useState(0);
  
  // Dialog states
  const [formDialogOpen, setFormDialogOpen] = useState(false);
  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [materialRequirements, setMaterialRequirements] = useState<MaterialRequirement[]>([]);
  
  // Form state
  const [formData, setFormData] = useState<Partial<ProductionOrder>>({
    product_id: '',
    quantity_to_produce: 0,
    priority: 'medium',
    status: 'planned',
  });
  const [formError, setFormError] = useState('');

  useEffect(() => {
    loadOrders();
  }, [user, tabValue]);

  const loadOrders = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      const statusFilter = getStatusFilterForTab(tabValue);
      const { data, error } = await productionService.getProductionOrders(
        sellerId,
        statusFilter ? { status: statusFilter } : undefined
      );

      if (error) throw error;

      setOrders(data || []);
    } catch (error) {
      console.error('Error loading production orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusFilterForTab = (tab: number): string[] | undefined => {
    switch (tab) {
      case 0: return ['planned', 'released'];
      case 1: return ['in_progress'];
      case 2: return ['completed'];
      case 3: return ['on_hold', 'cancelled'];
      default: return undefined;
    }
  };

  const handleOpenForm = (order?: ProductionOrder) => {
    if (order) {
      setFormData(order);
      setSelectedOrder(order);
    } else {
      setFormData({
        product_id: '',
        quantity_to_produce: 0,
        priority: 'medium',
        status: 'planned',
        company_id: sellerId,
        work_order_number: '',
        quantity_produced: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      setSelectedOrder(null);
    }
    setFormError('');
    setFormDialogOpen(true);
  };

  const handleCloseForm = () => {
    setFormDialogOpen(false);
    setFormData({});
    setSelectedOrder(null);
    setFormError('');
  };

  const handleSubmit = async () => {
    try {
      setFormError('');
      setLoading(true);

      if (!formData.product_id || !formData.quantity_to_produce) {
        setFormError('Please fill in all required fields');
        return;
      }

      if (selectedOrder) {
        const { error } = await productionService.updateProductionOrder(
          selectedOrder.id,
          formData
        );
        if (error) throw error;
      } else {
        const { error } = await productionService.createProductionOrder({
          ...formData,
          company_id: sellerId || '',
          work_order_number: formData.work_order_number || '',
          quantity_produced: 0,
          status: 'planned',
          priority: formData.priority || 'medium',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as Omit<ProductionOrder, 'id'>);
        if (error) throw error;
      }

      handleCloseForm();
      loadOrders();
    } catch (error: any) {
      console.error('Error saving production order:', error);
      setFormError(error.message || 'Failed to save production order');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedOrder) return;

    try {
      setLoading(true);
      const { error } = await productionService.deleteProductionOrder(selectedOrder.id);
      if (error) throw error;

      setDeleteDialogOpen(false);
      setSelectedOrder(null);
      loadOrders();
    } catch (error) {
      console.error('Error deleting production order:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleChangeStatus = async (order: ProductionOrder, newStatus: ProductionOrder['status']) => {
    try {
      setLoading(true);
      const { error } = await productionService.changeStatus(
        order.id,
        newStatus,
        user?.id || ''
      );
      if (error) throw error;

      loadOrders();
    } catch (error) {
      console.error('Error changing status:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckMaterials = async (order: ProductionOrder) => {
    try {
      setLoading(true);
      setSelectedOrder(order);
      
      const { data, error } = await productionService.checkMaterialAvailability(
        order.company_id,
        order.product_id,
        order.quantity_to_produce,
        order.warehouse_id
      );

      if (error) throw error;

      setMaterialRequirements(data || []);
      setMaterialDialogOpen(true);
    } catch (error) {
      console.error('Error checking materials:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'planned': return 'default';
      case 'released': return 'info';
      case 'in_progress': return 'warning';
      case 'completed': return 'success';
      case 'cancelled': return 'error';
      case 'on_hold': return 'default';
      default: return 'default';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'error';
      case 'high': return 'warning';
      case 'medium': return 'info';
      case 'low': return 'default';
      default: return 'default';
    }
  };

  if (loading && orders.length === 0) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1">
          Production Orders
        </Typography>
        <Box display="flex" gap={2}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={loadOrders}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenForm()}
          >
            New Production Order
          </Button>
        </Box>
      </Box>

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={(_e, v) => setTabValue(v)}>
          <Tab label="Planned & Released" />
          <Tab label="In Progress" />
          <Tab label="Completed" />
          <Tab label="On Hold & Cancelled" />
        </Tabs>

        <TabPanel value={tabValue} index={tabValue}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Work Order #</TableCell>
                  <TableCell>Product</TableCell>
                  <TableCell align="right">Quantity</TableCell>
                  <TableCell align="right">Produced</TableCell>
                  <TableCell>Priority</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Due Date</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>{order.work_order_number}</TableCell>
                    <TableCell>{order.product_id}</TableCell>
                    <TableCell align="right">{order.quantity_to_produce}</TableCell>
                    <TableCell align="right">{order.quantity_produced}</TableCell>
                    <TableCell>
                      <Chip
                        label={order.priority.toUpperCase()}
                        color={getPriorityColor(order.priority)}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={order.status.replace('_', ' ').toUpperCase()}
                        color={getStatusColor(order.status)}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      {order.due_date ? formatDate(order.due_date) : '-'}
                    </TableCell>
                    <TableCell align="center">
                      <IconButton
                        size="small"
                        onClick={() => handleCheckMaterials(order)}
                        title="Check Materials"
                      >
                        <InventoryIcon />
                      </IconButton>
                      {order.status === 'planned' && (
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => handleChangeStatus(order, 'in_progress')}
                          title="Start Production"
                        >
                          <StartIcon />
                        </IconButton>
                      )}
                      {order.status === 'in_progress' && (
                        <IconButton
                          size="small"
                          color="success"
                          onClick={() => handleChangeStatus(order, 'completed')}
                          title="Complete"
                        >
                          <CompleteIcon />
                        </IconButton>
                      )}
                      <IconButton
                        size="small"
                        onClick={() => handleOpenForm(order)}
                        title="Edit"
                      >
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => {
                          setSelectedOrder(order);
                          setDeleteDialogOpen(true);
                        }}
                        title="Delete"
                      >
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
                {orders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No production orders found
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>
      </Paper>

      {/* Form Dialog */}
      <Dialog open={formDialogOpen} onClose={handleCloseForm} maxWidth="md" fullWidth>
        <DialogTitle>
          {selectedOrder ? 'Edit Production Order' : 'New Production Order'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            {formError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {formError}
              </Alert>
            )}
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Product ID"
                  value={formData.product_id || ''}
                  onChange={(e) => setFormData({ ...formData, product_id: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Quantity to Produce"
                  type="number"
                  value={formData.quantity_to_produce || 0}
                  onChange={(e) =>
                    setFormData({ ...formData, quantity_to_produce: parseFloat(e.target.value) })
                  }
                  required
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Priority</InputLabel>
                  <Select
                    value={formData.priority || 'medium'}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                    label="Priority"
                  >
                    <MenuItem value="low">Low</MenuItem>
                    <MenuItem value="medium">Medium</MenuItem>
                    <MenuItem value="high">High</MenuItem>
                    <MenuItem value="urgent">Urgent</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Due Date"
                  type="date"
                  value={formData.due_date?.split('T')[0] || ''}
                  onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Notes"
                  multiline
                  rows={3}
                  value={formData.notes || ''}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseForm}>Cancel</Button>
          <Button onClick={handleSubmit} variant="contained" disabled={loading}>
            {selectedOrder ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Material Availability Dialog */}
      <Dialog open={materialDialogOpen} onClose={() => setMaterialDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Material Availability</DialogTitle>
        <DialogContent>
          <List>
            {materialRequirements.map((req) => (
              <ListItem key={req.id}>
                <ListItemText
                  primary={`${req.product_name} (${req.sku})`}
                  secondary={
                    <>
                      Required: {req.required_quantity} {req.unit_of_measure} | 
                      Available: {req.available_quantity} {req.unit_of_measure}
                      {req.shortage > 0 && ` | Shortage: ${req.shortage} ${req.unit_of_measure}`}
                    </>
                  }
                />
                <Chip
                  label={req.is_available ? 'Available' : 'Shortage'}
                  color={req.is_available ? 'success' : 'error'}
                  size="small"
                />
              </ListItem>
            ))}
            {materialRequirements.length === 0 && (
              <ListItem>
                <ListItemText primary="No material requirements found" />
              </ListItem>
            )}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMaterialDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete production order {selectedOrder?.work_order_number}?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleDelete} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
