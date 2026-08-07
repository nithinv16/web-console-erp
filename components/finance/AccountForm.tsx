'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  FormControlLabel,
  Checkbox,
  Alert,
  CircularProgress,
  Autocomplete,
} from '@mui/material';
import { accountingService, CreateAccountInput, UpdateAccountInput } from '@/lib/services/accounting';
import type { Account, AccountType } from '@/types/erp';

interface AccountFormProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  companyId: string;
  account?: Account | null;
  parentAccount?: Account | null;
}

const accountTypes: { value: AccountType; label: string }[] = [
  { value: 'asset', label: 'Asset' },
  { value: 'liability', label: 'Liability' },
  { value: 'equity', label: 'Equity' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'expense', label: 'Expense' },
];

const accountSubtypes: Record<AccountType, string[]> = {
  asset: ['Current', 'Fixed', 'Intangible', 'Other'],
  liability: ['Current', 'Long-term', 'Other'],
  equity: ['Capital', 'Retained Earnings', 'Other'],
  revenue: ['Operating', 'Non-operating', 'Other'],
  expense: ['Operating', 'Non-operating', 'Cost of Goods Sold', 'Other'],
};

export default function AccountForm({
  open,
  onClose,
  onSuccess,
  companyId,
  account,
  parentAccount,
}: AccountFormProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [generatingCode, setGeneratingCode] = useState(false);

  const [formData, setFormData] = useState({
    account_code: '',
    account_name: '',
    account_type: 'asset' as AccountType,
    account_subtype: '',
    parent_id: parentAccount?.id || '',
    description: '',
    tax_applicable: false,
    currency: 'INR',
  });

  useEffect(() => {
    if (open) {
      loadAccounts();
      if (account) {
        // Edit mode
        setFormData({
          account_code: account.account_code,
          account_name: account.account_name,
          account_type: account.account_type,
          account_subtype: account.account_subtype || '',
          parent_id: account.parent_id || '',
          description: account.description || '',
          tax_applicable: account.tax_applicable || false,
          currency: account.currency,
        });
      } else if (parentAccount) {
        // Creating child account
        setFormData((prev) => ({
          ...prev,
          account_type: parentAccount.account_type,
          parent_id: parentAccount.id,
        }));
        generateAccountCode(parentAccount.id);
      } else {
        // New root account
        resetForm();
      }
    }
  }, [open, account, parentAccount]);

  const loadAccounts = async () => {
    const { data } = await accountingService.getAccounts(companyId);
    if (data) {
      setAccounts(data);
    }
  };

  const generateAccountCode = async (parentId?: string) => {
    setGeneratingCode(true);
    const { data, error } = await accountingService.generateNextAccountCode(
      companyId,
      parentId
    );
    setGeneratingCode(false);

    if (data) {
      setFormData((prev) => ({ ...prev, account_code: data }));
    }
  };

  const resetForm = () => {
    setFormData({
      account_code: '',
      account_name: '',
      account_type: 'asset',
      account_subtype: '',
      parent_id: '',
      description: '',
      tax_applicable: false,
      currency: 'INR',
    });
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (account) {
        // Update existing account
        const updateData: UpdateAccountInput = {
          account_name: formData.account_name,
          account_subtype: formData.account_subtype || undefined,
          parent_id: formData.parent_id || undefined,
          description: formData.description || undefined,
          tax_applicable: formData.tax_applicable,
        };

        const { error: updateError } = await accountingService.updateAccount(
          account.id,
          updateData
        );

        if (updateError) {
          setError(updateError.message || 'Failed to update account');
          setLoading(false);
          return;
        }
      } else {
        // Create new account
        const createData: CreateAccountInput = {
          company_id: companyId,
          account_code: formData.account_code,
          account_name: formData.account_name,
          account_type: formData.account_type,
          account_subtype: formData.account_subtype || undefined,
          parent_id: formData.parent_id || undefined,
          description: formData.description || undefined,
          tax_applicable: formData.tax_applicable,
          currency: formData.currency,
        };

        const { error: createError } = await accountingService.createAccount(
          createData
        );

        if (createError) {
          setError(createError.message || 'Failed to create account');
          setLoading(false);
          return;
        }
      }

      setLoading(false);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'An error occurred');
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading) {
      resetForm();
      onClose();
    }
  };

  const getParentAccountOptions = () => {
    // Filter accounts by type and exclude the current account (in edit mode)
    return accounts.filter(
      (acc) =>
        acc.account_type === formData.account_type &&
        acc.id !== account?.id &&
        !acc.parent_id // Only show root accounts as parent options
    );
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {account ? 'Edit Account' : 'Create New Account'}
        </DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <TextField
            fullWidth
            label="Account Code"
            value={formData.account_code}
            onChange={(e) =>
              setFormData({ ...formData, account_code: e.target.value.toUpperCase() })
            }
            required
            disabled={!!account || generatingCode}
            margin="normal"
            helperText={
              generatingCode
                ? 'Generating code...'
                : 'Unique code for the account (e.g., 1100, 2000)'
            }
            InputProps={{
              endAdornment: !account && (
                <Button
                  size="small"
                  onClick={() => generateAccountCode(formData.parent_id)}
                  disabled={generatingCode}
                >
                  Generate
                </Button>
              ),
            }}
          />

          <TextField
            fullWidth
            label="Account Name"
            value={formData.account_name}
            onChange={(e) =>
              setFormData({ ...formData, account_name: e.target.value })
            }
            required
            margin="normal"
          />

          <FormControl fullWidth margin="normal" required disabled={!!account}>
            <InputLabel>Account Type</InputLabel>
            <Select
              value={formData.account_type}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  account_type: e.target.value as AccountType,
                  account_subtype: '',
                  parent_id: '',
                })
              }
              label="Account Type"
            >
              {accountTypes.map((type) => (
                <MenuItem key={type.value} value={type.value}>
                  {type.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl fullWidth margin="normal">
            <InputLabel>Account Subtype</InputLabel>
            <Select
              value={formData.account_subtype}
              onChange={(e) =>
                setFormData({ ...formData, account_subtype: e.target.value })
              }
              label="Account Subtype"
            >
              <MenuItem value="">
                <em>None</em>
              </MenuItem>
              {accountSubtypes[formData.account_type].map((subtype) => (
                <MenuItem key={subtype} value={subtype.toLowerCase()}>
                  {subtype}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Autocomplete
            options={getParentAccountOptions()}
            getOptionLabel={(option) =>
              `${option.account_code} - ${option.account_name}`
            }
            value={
              accounts.find((acc) => acc.id === formData.parent_id) || null
            }
            onChange={(_, newValue) =>
              setFormData({ ...formData, parent_id: newValue?.id || '' })
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="Parent Account"
                margin="normal"
                helperText="Optional: Select a parent account to create a sub-account"
              />
            )}
            disabled={!!account}
          />

          <TextField
            fullWidth
            label="Description"
            value={formData.description}
            onChange={(e) =>
              setFormData({ ...formData, description: e.target.value })
            }
            margin="normal"
            multiline
            rows={2}
          />

          <FormControlLabel
            control={
              <Checkbox
                checked={formData.tax_applicable}
                onChange={(e) =>
                  setFormData({ ...formData, tax_applicable: e.target.checked })
                }
              />
            }
            label="Tax Applicable"
          />

          {!account && (
            <TextField
              fullWidth
              label="Currency"
              value={formData.currency}
              onChange={(e) =>
                setFormData({ ...formData, currency: e.target.value })
              }
              margin="normal"
              disabled
              helperText="Currency is set to INR by default"
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={loading || generatingCode}
          >
            {loading ? (
              <CircularProgress size={24} />
            ) : account ? (
              'Update'
            ) : (
              'Create'
            )}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
