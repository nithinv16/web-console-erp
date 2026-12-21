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
  TextField,
  InputAdornment,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Visibility as ViewIcon,
  Search as SearchIcon,
  Block as BlockIcon,
  CheckCircle as ActiveIcon,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { Customer, customerService } from '@/lib/services/customer';
import CustomerForm from '@/components/customers/CustomerForm';
import { formatCurrency } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

export default function CustomersPage() {
  const router = useRouter();
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [territoryFilter, setTerritoryFilter] = useState<string>('all');

  // Dialog state
  const [formOpen, setFormOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    if (sellerId) {
      loadCustomers();
    }
  }, [user, statusFilter, typeFilter, territoryFilter]);

  const loadCustomers = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      setError(null);

      const filters: any = {};
      if (statusFilter !== 'all') {
        filters.status = statusFilter;
      }
      if (typeFilter !== 'all') {
        filters.customer_type = typeFilter;
      }
      if (territoryFilter !== 'all') {
        filters.territory = territoryFilter;
      }

      const data = await customerService.getCustomers(sellerId, filters);
      setCustomers(data);
    } catch (err) {
      console.error('Error loading customers:', err);
      setError('Failed to load customers');
    } finally {
      setLoading(false);
    }
  };

  const handleAddCustomer = () => {
    setSelectedCustomer(null);
    setFormOpen(true);
  };

  const handleEditCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setFormOpen(true);
  };

  const handleViewCustomer = (customerId: string) => {
    router.push(`/sales/customers/${customerId}`);
  };

  const handleSaveCustomer = async (customer: Customer) => {
    setFormOpen(false);
    await loadCustomers();
  };

  const handleBlockCustomer = async (customerId: string) => {
    if (!confirm('Are you sure you want to block this customer?')) return;

    try {
      await customerService.blockCustomer(customerId, 'Blocked by user');
      await loadCustomers();
    } catch (err) {
      console.error('Error blocking customer:', err);
      alert('Failed to block customer');
    }
  };

  const filteredCustomers = customers.filter(customer => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      customer.name.toLowerCase().includes(search) ||
      customer.customer_code.toLowerCase().includes(search) ||
      customer.email?.toLowerCase().includes(search) ||
      customer.phone?.toLowerCase().includes(search)
    );
  });

  // Get unique territories for filter
  const territories = Array.from(new Set(customers.map(c => c.territory).filter(Boolean)));

  if (loading && customers.length === 0) {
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
          Customer Management
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleAddCustomer}
        >
          Add Customer
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Advanced Search and Filters */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Search & Filters
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              placeholder="Search by name, code, email, or phone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>

          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                value={statusFilter}
                label="Status"
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="all">All Status</MenuItem>
                <MenuItem value="active">Active</MenuItem>
                <MenuItem value="inactive">Inactive</MenuItem>
                <MenuItem value="blocked">Blocked</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>Type</InputLabel>
              <Select
                value={typeFilter}
                label="Type"
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <MenuItem value="all">All Types</MenuItem>
                <MenuItem value="retail">Retail</MenuItem>
                <MenuItem value="wholesale">Wholesale</MenuItem>
                <MenuItem value="distributor">Distributor</MenuItem>
                <MenuItem value="manufacturer">Manufacturer</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>Territory</InputLabel>
              <Select
                value={territoryFilter}
                label="Territory"
                onChange={(e) => setTerritoryFilter(e.target.value)}
              >
                <MenuItem value="all">All Territories</MenuItem>
                {territories.map(territory => (
                  <MenuItem key={territory} value={territory}>
                    {territory}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} md={2}>
            <Button
              fullWidth
              variant="outlined"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('all');
                setTypeFilter('all');
                setTerritoryFilter('all');
              }}
              sx={{ height: '56px' }}
            >
              Clear Filters
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Customer List */}
      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Customer Code</TableCell>
                <TableCell>Name</TableCell>
                <TableCell>Contact</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Territory</TableCell>
                <TableCell>Credit Limit</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Rating</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredCustomers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} align="center">
                    <Typography variant="body2" color="text.secondary">
                      No customers found
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                filteredCustomers.map((customer) => (
                  <TableRow key={customer.id} hover>
                    <TableCell>{customer.customer_code}</TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {customer.name}
                      </Typography>
                      {customer.contact_person && (
                        <Typography variant="caption" color="text.secondary">
                          {customer.contact_person}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      {customer.email && (
                        <Typography variant="body2">{customer.email}</Typography>
                      )}
                      {customer.phone && (
                        <Typography variant="caption" color="text.secondary">
                          {customer.phone}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={customer.customer_type || 'N/A'}
                        size="small"
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>{customer.territory || '-'}</TableCell>
                    <TableCell>
                      {customer.credit_limit ? formatCurrency(customer.credit_limit) : '-'}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={customer.status}
                        color={
                          customer.status === 'active'
                            ? 'success'
                            : customer.status === 'inactive'
                            ? 'default'
                            : 'error'
                        }
                        size="small"
                        icon={customer.status === 'active' ? <ActiveIcon /> : <BlockIcon />}
                      />
                    </TableCell>
                    <TableCell>
                      {'⭐'.repeat(customer.rating || 0)}
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        onClick={() => handleViewCustomer(customer.id)}
                        title="View Details"
                      >
                        <ViewIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => handleEditCustomer(customer)}
                        title="Edit"
                      >
                        <EditIcon />
                      </IconButton>
                      {customer.status === 'active' && (
                        <IconButton
                          size="small"
                          onClick={() => handleBlockCustomer(customer.id)}
                          title="Block Customer"
                          color="error"
                        >
                          <BlockIcon />
                        </IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Customer Form Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          {selectedCustomer ? 'Edit Customer' : 'Add New Customer'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <CustomerForm
              customer={selectedCustomer}
              onSave={handleSaveCustomer}
              onCancel={() => setFormOpen(false)}
            />
          </Box>
        </DialogContent>
      </Dialog>
    </Container>
  );
}
