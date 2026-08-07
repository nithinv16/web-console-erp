// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  TextField,
  InputAdornment,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Alert,
  CircularProgress,
  Tooltip,
  Card,
  CardContent,
  Grid,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  AccountBalance as AccountBalanceIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { accountingService, AccountFilters } from '@/lib/services/accounting';
import type { Account, AccountType, AccountBalance } from '@/types/erp';
import AccountForm from '@/components/finance/AccountForm';
import { useAuth } from '@/contexts/AuthContext';

export default function ChartOfAccountsPage() {
  const { user } = useAuth();
  const companyId = user?.business_details?.company_id;

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [balanceSummary, setBalanceSummary] = useState<AccountBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [parentAccount, setParentAccount] = useState<Account | null>(null);

  const [filters, setFilters] = useState<AccountFilters>({
    account_type: undefined,
    is_active: true,
    search: '',
  });

  useEffect(() => {
    if (companyId) {
      loadAccounts();
      loadBalanceSummary();
    }
  }, [companyId, filters]);

  const loadAccounts = async () => {
    if (!companyId) return;

    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await accountingService.getAccounts(
      companyId,
      filters
    );

    if (fetchError) {
      setError('Failed to load accounts');
    } else if (data) {
      setAccounts(data);
    }

    setLoading(false);
  };

  const loadBalanceSummary = async () => {
    if (!companyId) return;

    const { data } = await accountingService.getBalanceSummary(companyId);
    if (data) {
      setBalanceSummary(data);
    }
  };

  const handleCreateAccount = () => {
    setSelectedAccount(null);
    setParentAccount(null);
    setFormOpen(true);
  };

  const handleEditAccount = (account: Account) => {
    setSelectedAccount(account);
    setParentAccount(null);
    setFormOpen(true);
  };

  const handleCreateSubAccount = (parent: Account) => {
    setSelectedAccount(null);
    setParentAccount(parent);
    setFormOpen(true);
  };

  const handleDeleteAccount = async (account: Account) => {
    if (
      !confirm(
        `Are you sure you want to delete account "${account.account_name}"?`
      )
    ) {
      return;
    }

    const { success, error: deleteError } =
      await accountingService.deleteAccount(account.id);

    if (deleteError) {
      alert(deleteError.message || 'Failed to delete account');
    } else if (success) {
      loadAccounts();
      loadBalanceSummary();
    }
  };

  const handleFormSuccess = () => {
    loadAccounts();
    loadBalanceSummary();
  };

  const getAccountTypeColor = (type: AccountType): string => {
    const colors: Record<AccountType, string> = {
      asset: 'success',
      liability: 'error',
      equity: 'info',
      revenue: 'primary',
      expense: 'warning',
    };
    return colors[type];
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const getIndentation = (level: number): string => {
    return `${level * 24}px`;
  };

  if (!companyId) {
    return (
      <Box p={3}>
        <Alert severity="warning">
          Please select a company to view chart of accounts
        </Alert>
      </Box>
    );
  }

  return (
    <Box p={3}>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Chart of Accounts
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage your company's financial accounts
          </Typography>
        </Box>
        <Box display="flex" gap={2}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => {
              loadAccounts();
              loadBalanceSummary();
            }}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleCreateAccount}
          >
            New Account
          </Button>
        </Box>
      </Box>

      {/* Balance Summary Cards */}
      <Grid container spacing={2} mb={3}>
        {balanceSummary.map((summary) => (
          <Grid item xs={12} sm={6} md={2.4} key={summary.account_type}>
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" mb={1}>
                  <AccountBalanceIcon
                    color={getAccountTypeColor(summary.account_type) as any}
                    sx={{ mr: 1 }}
                  />
                  <Typography variant="caption" color="text.secondary">
                    {summary.account_type.toUpperCase()}
                  </Typography>
                </Box>
                <Typography variant="h6">
                  {formatCurrency(summary.total_balance)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {summary.accounts.length} accounts
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={6} md={4}>
            <TextField
              fullWidth
              placeholder="Search accounts..."
              value={filters.search}
              onChange={(e) =>
                setFilters({ ...filters, search: e.target.value })
              }
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth>
              <InputLabel>Account Type</InputLabel>
              <Select
                value={filters.account_type || ''}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    account_type: e.target.value as AccountType | undefined,
                  })
                }
                label="Account Type"
              >
                <MenuItem value="">All Types</MenuItem>
                <MenuItem value="asset">Asset</MenuItem>
                <MenuItem value="liability">Liability</MenuItem>
                <MenuItem value="equity">Equity</MenuItem>
                <MenuItem value="revenue">Revenue</MenuItem>
                <MenuItem value="expense">Expense</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                value={filters.is_active === undefined ? 'all' : filters.is_active ? 'active' : 'inactive'}
                onChange={(e) => {
                  const value = e.target.value;
                  setFilters({
                    ...filters,
                    is_active: value === 'all' ? undefined : value === 'active',
                  });
                }}
                label="Status"
              >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="active">Active</MenuItem>
                <MenuItem value="inactive">Inactive</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Accounts Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Account Code</TableCell>
              <TableCell>Account Name</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Subtype</TableCell>
              <TableCell align="right">Debit Balance</TableCell>
              <TableCell align="right">Credit Balance</TableCell>
              <TableCell align="right">Net Balance</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  <CircularProgress />
                </TableCell>
              </TableRow>
            ) : accounts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  <Typography color="text.secondary">
                    No accounts found
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              accounts.map((account) => (
                <TableRow key={account.id} hover>
                  <TableCell>
                    <Box sx={{ pl: getIndentation(account.level) }}>
                      <Typography variant="body2" fontWeight="medium">
                        {account.account_code}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {account.account_name}
                    </Typography>
                    {account.description && (
                      <Typography variant="caption" color="text.secondary">
                        {account.description}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={account.account_type}
                      size="small"
                      color={getAccountTypeColor(account.account_type) as any}
                    />
                  </TableCell>
                  <TableCell>
                    {account.account_subtype && (
                      <Typography variant="caption">
                        {account.account_subtype}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2">
                      {formatCurrency(account.debit_balance)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2">
                      {formatCurrency(account.credit_balance)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Box display="flex" alignItems="center" justifyContent="flex-end">
                      {account.balance > 0 ? (
                        <TrendingUpIcon fontSize="small" color="success" />
                      ) : account.balance < 0 ? (
                        <TrendingDownIcon fontSize="small" color="error" />
                      ) : null}
                      <Typography
                        variant="body2"
                        fontWeight="medium"
                        ml={0.5}
                      >
                        {formatCurrency(Math.abs(account.balance))}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={account.is_active ? 'Active' : 'Inactive'}
                      size="small"
                      color={account.is_active ? 'success' : 'default'}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Add Sub-Account">
                      <IconButton
                        size="small"
                        onClick={() => handleCreateSubAccount(account)}
                        disabled={account.level >= 3}
                      >
                        <AddIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Edit">
                      <IconButton
                        size="small"
                        onClick={() => handleEditAccount(account)}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <IconButton
                        size="small"
                        onClick={() => handleDeleteAccount(account)}
                        disabled={account.is_system_account}
                        color="error"
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Account Form Dialog */}
      <AccountForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={handleFormSuccess}
        companyId={companyId}
        account={selectedAccount}
        parentAccount={parentAccount}
      />
    </Box>
  );
}
