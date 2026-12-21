'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  TextField,
  Grid,
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Alert,
  Autocomplete,
  Chip,
} from '@mui/material';
import {
  Save as SaveIcon,
  Cancel as CancelIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { JournalEntry, journalService } from '@/lib/services/journal';
import { AccountingService } from '@/lib/services/accounting';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { formatCurrency } from '@/lib/utils/formatting';
import { createClient as createSessionClient } from '@/lib/supabase';

const supabase = createSessionClient();
const accountingService = new AccountingService();

interface JournalEntryFormProps {
  journalEntry?: JournalEntry | null;
  onSave: (entry: JournalEntry) => void;
  onCancel: () => void;
}

interface JournalLineRow {
  account_id: string;
  account_code: string;
  account_name: string;
  description: string;
  debit_amount: number;
  credit_amount: number;
  line_number: number;
}

export default function JournalEntryForm({ journalEntry, onSave, onCancel }: JournalEntryFormProps) {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<any[]>([]);

  const [formData, setFormData] = useState({
    entry_date: new Date().toISOString().split('T')[0],
    description: '',
  });

  const [lines, setLines] = useState<JournalLineRow[]>([]);

  useEffect(() => {
    loadAccounts();
  }, [user]);

  useEffect(() => {
    if (journalEntry) {
      setFormData({
        entry_date: journalEntry.entry_date.split('T')[0],
        description: journalEntry.description,
      });

      setLines(journalEntry.lines.map(line => ({
        account_id: line.account_id,
        account_code: line.account_code || '',
        account_name: line.account_name || '',
        description: line.description || '',
        debit_amount: line.debit_amount,
        credit_amount: line.credit_amount,
        line_number: line.line_number,
      })));
    }
  }, [journalEntry]);

  const loadAccounts = async () => {
    if (!sellerId) return;

    try {
      const { data, error } = await accountingService.getAccounts(sellerId);
      if (error) throw error;
      setAccounts(data || []);
    } catch (err) {
      console.error('Error loading accounts:', err);
    }
  };

  const handleAddLine = () => {
    setLines([
      ...lines,
      {
        account_id: '',
        account_code: '',
        account_name: '',
        description: '',
        debit_amount: 0,
        credit_amount: 0,
        line_number: lines.length + 1,
      },
    ]);
  };

  const handleRemoveLine = (index: number) => {
    setLines(lines.filter((_, i) => i !== index));
  };

  const handleLineChange = (index: number, field: string, value: any) => {
    const newLines = [...lines];
    newLines[index] = { ...newLines[index], [field]: value };
    setLines(newLines);
  };

  const handleAccountSelect = (index: number, account: any) => {
    if (account) {
      handleLineChange(index, 'account_id', account.id);
      handleLineChange(index, 'account_code', account.account_code);
      handleLineChange(index, 'account_name', account.account_name);
    }
  };

  const calculateTotals = () => {
    const totalDebit = lines.reduce((sum, line) => sum + (line.debit_amount || 0), 0);
    const totalCredit = lines.reduce((sum, line) => sum + (line.credit_amount || 0), 0);
    const difference = totalDebit - totalCredit;
    const isBalanced = Math.abs(difference) < 0.01;

    return { totalDebit, totalCredit, difference, isBalanced };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!sellerId) {
      setError('Company ID not found');
      return;
    }

    if (lines.length === 0) {
      setError('Please add at least one journal line');
      return;
    }

    const totals = calculateTotals();
    if (!totals.isBalanced) {
      setError(`Journal entry is not balanced. Difference: ${formatCurrency(Math.abs(totals.difference))}`);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const journalData: any = {
        company_id: sellerId,
        entry_date: formData.entry_date,
        description: formData.description,
        lines: lines.map(line => ({
          account_id: line.account_id,
          description: line.description,
          debit_amount: line.debit_amount || 0,
          credit_amount: line.credit_amount || 0,
          line_number: line.line_number,
        })),
        created_by: sellerId,
      };

      let savedEntry: JournalEntry;
      if (journalEntry?.id) {
        savedEntry = await journalService.updateJournalEntry(journalEntry.id, journalData);
      } else {
        savedEntry = await journalService.createJournalEntry(journalData);
      }

      onSave(savedEntry);
    } catch (err: any) {
      console.error('Error saving journal entry:', err);
      setError(err.message || 'Failed to save journal entry');
    } finally {
      setLoading(false);
    }
  };

  const totals = calculateTotals();

  return (
    <Paper sx={{ p: 3 }}>
      <Typography variant="h6" gutterBottom>
        {journalEntry ? 'Edit Journal Entry' : 'New Journal Entry'}
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {!totals.isBalanced && lines.length > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Entry is not balanced. Debit: {formatCurrency(totals.totalDebit)}, Credit: {formatCurrency(totals.totalCredit)}, Difference: {formatCurrency(Math.abs(totals.difference))}
        </Alert>
      )}

      <form onSubmit={handleSubmit}>
        <Grid container spacing={3}>
          {/* Header Information */}
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              type="date"
              label="Entry Date"
              value={formData.entry_date}
              onChange={(e) => setFormData({ ...formData, entry_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              required
            />
          </Grid>

          <Grid item xs={12}>
            <TextField
              fullWidth
              label="Description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              required
            />
          </Grid>

          {/* Journal Lines Table */}
          <Grid item xs={12}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="subtitle1">Journal Lines</Typography>
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={handleAddLine}
              >
                Add Line
              </Button>
            </Box>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell width="200px">Account</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell width="150px" align="right">Debit</TableCell>
                    <TableCell width="150px" align="right">Credit</TableCell>
                    <TableCell width="50px"></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lines.map((line, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Autocomplete
                          options={accounts}
                          getOptionLabel={(option) => `${option.account_code} - ${option.account_name}`}
                          value={accounts.find(a => a.id === line.account_id) || null}
                          onChange={(e, value) => handleAccountSelect(index, value)}
                          renderInput={(params) => (
                            <TextField {...params} size="small" required />
                          )}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          value={line.description}
                          onChange={(e) => handleLineChange(index, 'description', e.target.value)}
                          fullWidth
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          value={line.debit_amount || ''}
                          onChange={(e) => {
                            handleLineChange(index, 'debit_amount', parseFloat(e.target.value) || 0);
                            if (parseFloat(e.target.value) > 0) {
                              handleLineChange(index, 'credit_amount', 0);
                            }
                          }}
                          inputProps={{ min: 0, step: 0.01 }}
                          fullWidth
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          value={line.credit_amount || ''}
                          onChange={(e) => {
                            handleLineChange(index, 'credit_amount', parseFloat(e.target.value) || 0);
                            if (parseFloat(e.target.value) > 0) {
                              handleLineChange(index, 'debit_amount', 0);
                            }
                          }}
                          inputProps={{ min: 0, step: 0.01 }}
                          fullWidth
                        />
                      </TableCell>
                      <TableCell>
                        <IconButton
                          size="small"
                          onClick={() => handleRemoveLine(index)}
                          color="error"
                        >
                          <DeleteIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                  {lines.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        <Typography variant="body2" color="text.secondary">
                          No lines added. Click &quot;Add Line&quot; to get started.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>

          {/* Totals */}
          <Grid item xs={12}>
            <Box display="flex" justifyContent="flex-end">
              <Box sx={{ minWidth: 400 }}>
                <Grid container spacing={1}>
                  <Grid item xs={6}>
                    <Typography variant="body1" fontWeight="bold">Total Debit:</Typography>
                  </Grid>
                  <Grid item xs={6} textAlign="right">
                    <Typography variant="body1" fontWeight="bold">{formatCurrency(totals.totalDebit)}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="body1" fontWeight="bold">Total Credit:</Typography>
                  </Grid>
                  <Grid item xs={6} textAlign="right">
                    <Typography variant="body1" fontWeight="bold">{formatCurrency(totals.totalCredit)}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="h6" color={totals.isBalanced ? 'success.main' : 'error.main'}>
                      Difference:
                    </Typography>
                  </Grid>
                  <Grid item xs={6} textAlign="right">
                    <Typography variant="h6" color={totals.isBalanced ? 'success.main' : 'error.main'}>
                      {formatCurrency(Math.abs(totals.difference))}
                    </Typography>
                  </Grid>
                  {totals.isBalanced && (
                    <Grid item xs={12} textAlign="center">
                      <Chip label="Balanced ✓" color="success" />
                    </Grid>
                  )}
                </Grid>
              </Box>
            </Box>
          </Grid>

          {/* Actions */}
          <Grid item xs={12}>
            <Box display="flex" gap={2} justifyContent="flex-end">
              <Button
                variant="outlined"
                startIcon={<CancelIcon />}
                onClick={onCancel}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="contained"
                startIcon={<SaveIcon />}
                disabled={loading || !totals.isBalanced}
              >
                {loading ? 'Saving...' : 'Save Journal Entry'}
              </Button>
            </Box>
          </Grid>
        </Grid>
      </form>
    </Paper>
  );
}
