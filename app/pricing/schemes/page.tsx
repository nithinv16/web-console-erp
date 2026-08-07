// @ts-nocheck
'use client';

/**
 * Scheme Management Page
 * 
 * Main page for managing promotional schemes and discounts
 * Features: list view, search, filter, create/edit/delete, performance metrics
 * 
 * Requirements: 1.4, 1.5, 1.6, 1.10
 */

import { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  TextField,
  InputAdornment,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  Tabs,
  Tab,
  Grid,
} from '@mui/material';
import {
  Add as AddIcon,
  Search as SearchIcon,
  MoreVert as MoreVertIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Visibility as VisibilityIcon,
  FilterList as FilterIcon,
} from '@mui/icons-material';
import SchemeWizard from '@/components/pricing/SchemeWizard';
import SchemePerformanceDashboard from '@/components/pricing/SchemePerformanceDashboard';
import SchemeActivation from '@/components/pricing/SchemeActivation';
import type { Scheme, SchemeType } from '@/lib/services/scheme-engine';

export default function SchemesPage() {
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive' | 'expiring'>('all');
  const [filterType, setFilterType] = useState<SchemeType | 'all'>('all');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [activeTab, setActiveTab] = useState(0);
  
  // Dialogs
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingScheme, setEditingScheme] = useState<Scheme | null>(null);
  const [viewingScheme, setViewingScheme] = useState<Scheme | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [schemeToDelete, setSchemeToDelete] = useState<Scheme | null>(null);
  
  // Menu
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [selectedScheme, setSelectedScheme] = useState<Scheme | null>(null);

  // Mock company ID - in real app, get from auth context
  const companyId = 'mock-company-id';

  useEffect(() => {
    fetchSchemes();
  }, []);

  const fetchSchemes = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/schemes?company_id=${companyId}&active_only=false`);
      if (!response.ok) throw new Error('Failed to fetch schemes');
      
      const data = await response.json();
      setSchemes(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load schemes');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateScheme = async (schemeData: Partial<Scheme>) => {
    try {
      const response = await fetch('/api/schemes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schemeData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create scheme');
      }

      await fetchSchemes();
      setWizardOpen(false);
    } catch (err: any) {
      throw err;
    }
  };

  const handleUpdateScheme = async (schemeId: string, updates: Partial<Scheme>) => {
    try {
      const response = await fetch(`/api/schemes/${schemeId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (!response.ok) throw new Error('Failed to update scheme');
      
      await fetchSchemes();
    } catch (err: any) {
      console.error('Failed to update scheme:', err);
      throw err;
    }
  };

  const handleDeleteScheme = async () => {
    if (!schemeToDelete) return;

    try {
      const response = await fetch(`/api/schemes/${schemeToDelete.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) throw new Error('Failed to delete scheme');
      
      await fetchSchemes();
      setDeleteDialogOpen(false);
      setSchemeToDelete(null);
    } catch (err: any) {
      setError(err.message || 'Failed to delete scheme');
    }
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, scheme: Scheme) => {
    setAnchorEl(event.currentTarget);
    setSelectedScheme(scheme);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setSelectedScheme(null);
  };

  const handleEdit = () => {
    if (selectedScheme) {
      setEditingScheme(selectedScheme);
      setWizardOpen(true);
    }
    handleMenuClose();
  };

  const handleView = () => {
    if (selectedScheme) {
      setViewingScheme(selectedScheme);
    }
    handleMenuClose();
  };

  const handleDeleteClick = () => {
    if (selectedScheme) {
      setSchemeToDelete(selectedScheme);
      setDeleteDialogOpen(true);
    }
    handleMenuClose();
  };

  // Filter schemes
  const filteredSchemes = schemes.filter((scheme) => {
    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      if (
        !scheme.code.toLowerCase().includes(query) &&
        !scheme.name.toLowerCase().includes(query)
      ) {
        return false;
      }
    }

    // Status filter
    if (filterStatus !== 'all') {
      const daysUntilExpiry = Math.ceil(
        (new Date(scheme.end_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
      );
      
      switch (filterStatus) {
        case 'active':
          if (!scheme.is_active || daysUntilExpiry < 0) return false;
          break;
        case 'inactive':
          if (scheme.is_active) return false;
          break;
        case 'expiring':
          if (!scheme.is_active || daysUntilExpiry > 7 || daysUntilExpiry < 0) return false;
          break;
      }
    }

    // Type filter
    if (filterType !== 'all' && scheme.scheme_type !== filterType) {
      return false;
    }

    return true;
  });

  // Paginate
  const paginatedSchemes = filteredSchemes.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage
  );

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  if (loading && schemes.length === 0) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Scheme Management</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => {
            setEditingScheme(null);
            setWizardOpen(true);
          }}
        >
          Create Scheme
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)} sx={{ mb: 2 }}>
        <Tab label="All Schemes" />
        <Tab label="Performance Overview" />
      </Tabs>

      {/* Schemes List Tab */}
      {activeTab === 0 && (
        <>
          {/* Filters */}
          <Card sx={{ mb: 2 }}>
            <CardContent>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} md={4}>
                  <TextField
                    placeholder="Search schemes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    fullWidth
                    size="small"
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Status</InputLabel>
                    <Select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value as any)}
                      label="Status"
                    >
                      <MenuItem value="all">All</MenuItem>
                      <MenuItem value="active">Active</MenuItem>
                      <MenuItem value="inactive">Inactive</MenuItem>
                      <MenuItem value="expiring">Expiring Soon</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Type</InputLabel>
                    <Select
                      value={filterType}
                      onChange={(e) => setFilterType(e.target.value as any)}
                      label="Type"
                    >
                      <MenuItem value="all">All Types</MenuItem>
                      <MenuItem value="flat_discount">Flat Discount</MenuItem>
                      <MenuItem value="percentage">Percentage</MenuItem>
                      <MenuItem value="buy_x_get_y">Buy X Get Y</MenuItem>
                      <MenuItem value="volume_slab">Volume Slab</MenuItem>
                      <MenuItem value="value_slab">Value Slab</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={2}>
                  <Typography variant="body2" color="text.secondary">
                    {filteredSchemes.length} scheme{filteredSchemes.length !== 1 ? 's' : ''}
                  </Typography>
                </Grid>
              </Grid>
            </CardContent>
          </Card>

          {/* Schemes Table */}
          <Card>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Code</TableCell>
                    <TableCell>Name</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Period</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Budget</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedSchemes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center">
                        <Typography variant="body2" color="text.secondary" sx={{ py: 4 }}>
                          No schemes found. Create your first scheme to get started.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedSchemes.map((scheme) => (
                      <TableRow key={scheme.id} hover>
                        <TableCell>
                          <Typography variant="body2" fontWeight="medium">
                            {scheme.code}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{scheme.name}</Typography>
                          {scheme.description && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              {scheme.description}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip label={scheme.scheme_type} size="small" variant="outlined" />
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" display="block">
                            {new Date(scheme.start_date).toLocaleDateString()}
                          </Typography>
                          <Typography variant="caption" display="block">
                            to {new Date(scheme.end_date).toLocaleDateString()}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <SchemeActivation
                            scheme={scheme}
                            onUpdate={(updates) => handleUpdateScheme(scheme.id, updates)}
                            showDetails={false}
                          />
                        </TableCell>
                        <TableCell>
                          {scheme.budget_limit ? (
                            <Box>
                              <Typography variant="caption" display="block">
                                {formatCurrency(scheme.budget_used)} / {formatCurrency(scheme.budget_limit)}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {((scheme.budget_used / scheme.budget_limit) * 100).toFixed(0)}% used
                              </Typography>
                            </Box>
                          ) : (
                            <Typography variant="caption" color="text.secondary">
                              No limit
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            onClick={(e) => handleMenuOpen(e, scheme)}
                          >
                            <MoreVertIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={filteredSchemes.length}
              page={page}
              onPageChange={(_, newPage) => setPage(newPage)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(e) => {
                setRowsPerPage(parseInt(e.target.value, 10));
                setPage(0);
              }}
              rowsPerPageOptions={[10, 25, 50]}
            />
          </Card>
        </>
      )}

      {/* Performance Overview Tab */}
      {activeTab === 1 && (
        <Box>
          <Alert severity="info" sx={{ mb: 2 }}>
            Select a scheme from the list to view detailed performance metrics
          </Alert>
          {schemes.length > 0 && (
            <Grid container spacing={2}>
              {schemes.slice(0, 6).map((scheme) => (
                <Grid item xs={12} md={6} key={scheme.id}>
                  <Card>
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', mb: 2 }}>
                        <Box>
                          <Typography variant="h6">{scheme.name}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {scheme.code}
                          </Typography>
                        </Box>
                        <Button
                          size="small"
                          startIcon={<VisibilityIcon />}
                          onClick={() => setViewingScheme(scheme)}
                        >
                          View Details
                        </Button>
                      </Box>
                      <SchemeActivation
                        scheme={scheme}
                        onUpdate={(updates) => handleUpdateScheme(scheme.id, updates)}
                      />
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          )}
        </Box>
      )}

      {/* Action Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
      >
        <MenuItem onClick={handleView}>
          <VisibilityIcon fontSize="small" sx={{ mr: 1 }} />
          View Performance
        </MenuItem>
        <MenuItem onClick={handleEdit}>
          <EditIcon fontSize="small" sx={{ mr: 1 }} />
          Edit
        </MenuItem>
        <MenuItem onClick={handleDeleteClick} sx={{ color: 'error.main' }}>
          <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
          Delete
        </MenuItem>
      </Menu>

      {/* Scheme Wizard Dialog */}
      <SchemeWizard
        open={wizardOpen}
        onClose={() => {
          setWizardOpen(false);
          setEditingScheme(null);
        }}
        onSave={editingScheme
          ? (updates) => handleUpdateScheme(editingScheme.id, updates)
          : handleCreateScheme
        }
        initialData={editingScheme || undefined}
        companyId={companyId}
      />

      {/* Performance View Dialog */}
      <Dialog
        open={Boolean(viewingScheme)}
        onClose={() => setViewingScheme(null)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>
          Scheme Performance
        </DialogTitle>
        <DialogContent>
          {viewingScheme && (
            <SchemePerformanceDashboard
              schemeId={viewingScheme.id}
              companyId={companyId}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewingScheme(null)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Scheme</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the scheme "{schemeToDelete?.name}"?
            This action cannot be undone.
          </Typography>
          <Alert severity="warning" sx={{ mt: 2 }}>
            Deleting a scheme will not affect historical transactions that already used this scheme.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleDeleteScheme}
            color="error"
            variant="contained"
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}