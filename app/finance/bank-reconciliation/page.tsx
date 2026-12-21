'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Button,
  Grid,
  Card,
  CardContent,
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
  Alert,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
  CircularProgress,
} from '@mui/material';
import {
  Upload as UploadIcon,
  Link as LinkIcon,
  Assessment as AssessmentIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { bankReconciliationService, type BankAccount, type BankTransaction, type Reconciliation } from '@/lib/services/bank-reconciliation';
import { formatCurrency, formatDate } from '@/lib/utils/formatting';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`tabpanel-${index}`}
      aria-labelledby={`tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function BankReconciliationPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [loading, setLoading] = useState(true);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [tabValue, setTabValue] = useState(0);
  const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>([]);
  const [bookTransactions, setBookTransactions] = useState<any[]>([]);
  const [currentReconciliation, setCurrentReconciliation] = useState<Reconciliation | null>(null);
  
  // Dialog states
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [matchDialogOpen, setMatchDialogOpen] = useState(false);
  const [selectedBankTxn, setSelectedBankTxn] = useState<BankTransaction | null>(null);
  const [matchSuggestions, setMatchSuggestions] = useState<any[]>([]);
  
  // Import form
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importDate, setImportDate] = useState(new Date().toISOString().split('T')[0]);
  const [importError, setImportError] = useState('');

  useEffect(() => {
    loadBankAccounts();
  }, [user]);

  useEffect(() => {
    if (selectedAccount) {
      loadReconciliationData();
    }
  }, [selectedAccount]);

  const loadBankAccounts = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      const { data, error } = await bankReconciliationService.getBankAccounts(
        sellerId,
        { status: 'active' }
      );

      if (error) throw error;

      setBankAccounts(data || []);
      if (data && data.length > 0) {
        setSelectedAccount(data[0].id);
      }
    } catch (error) {
      console.error('Error loading bank accounts:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadReconciliationData = async () => {
    if (!selectedAccount) return;

    try {
      setLoading(true);
      
      // Load unmatched bank transactions
      const { data: bankTxns } = await bankReconciliationService.getBankTransactions(
        selectedAccount,
        { matched: false }
      );
      setBankTransactions(bankTxns || []);

      // Load unmatched book transactions
      const dateFrom = new Date();
      dateFrom.setMonth(dateFrom.getMonth() - 3);
      const { data: bookTxns } = await bankReconciliationService.getUnmatchedBookTransactions(
        sellerId || '',
        selectedAccount,
        dateFrom.toISOString().split('T')[0],
        new Date().toISOString().split('T')[0]
      );
      setBookTransactions(bookTxns || []);
    } catch (error) {
      console.error('Error loading reconciliation data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleImportStatement = async () => {
    if (!importFile || !selectedAccount) return;

    try {
      setImportError('');
      setLoading(true);

      const fileBuffer = await importFile.arrayBuffer();
      let transactions;

      if (importFile.name.endsWith('.csv')) {
        const text = new TextDecoder().decode(fileBuffer);
        transactions = bankReconciliationService.parseCsvStatement(text);
      } else if (importFile.name.endsWith('.xlsx') || importFile.name.endsWith('.xls')) {
        transactions = await bankReconciliationService.parseExcelStatement(fileBuffer);
      } else {
        setImportError('Unsupported file format. Please upload CSV or Excel file.');
        return;
      }

      const { data, error } = await bankReconciliationService.importBankStatement(
        selectedAccount,
        transactions,
        importDate,
        user?.id || '',
        importFile.name
      );

      if (error) throw error;

      setImportDialogOpen(false);
      setImportFile(null);
      loadReconciliationData();
    } catch (error: any) {
      console.error('Error importing statement:', error);
      setImportError(error.message || 'Failed to import statement');
    } finally {
      setLoading(false);
    }
  };

  const handleMatchTransaction = async (bankTxnId: string, journalEntryId: string) => {
    try {
      setLoading(true);
      const { error } = await bankReconciliationService.matchTransaction(
        bankTxnId,
        journalEntryId,
        user?.id || ''
      );

      if (error) throw error;

      setMatchDialogOpen(false);
      loadReconciliationData();
    } catch (error) {
      console.error('Error matching transaction:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleShowMatchSuggestions = async (bankTxn: BankTransaction) => {
    try {
      setSelectedBankTxn(bankTxn);
      setLoading(true);
      
      const { data, error } = await bankReconciliationService.suggestMatches(bankTxn.id);
      
      if (error) throw error;
      
      setMatchSuggestions(data || []);
      setMatchDialogOpen(true);
    } catch (error) {
      console.error('Error loading match suggestions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartReconciliation = async () => {
    if (!selectedAccount) return;

    try {
      setLoading(true);
      const { data, error } = await bankReconciliationService.createReconciliation(
        selectedAccount,
        new Date().toISOString().split('T')[0],
        user?.id || ''
      );

      if (error) throw error;

      setCurrentReconciliation(data);
    } catch (error) {
      console.error('Error starting reconciliation:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteReconciliation = async () => {
    if (!currentReconciliation) return;

    try {
      setLoading(true);
      const { error } = await bankReconciliationService.completeReconciliation(
        currentReconciliation.id
      );

      if (error) throw error;

      setCurrentReconciliation(null);
      loadReconciliationData();
    } catch (error) {
      console.error('Error completing reconciliation:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading && bankAccounts.length === 0) {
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
          Bank Reconciliation
        </Typography>
        <Box display="flex" gap={2}>
          <Button
            variant="outlined"
            startIcon={<UploadIcon />}
            onClick={() => setImportDialogOpen(true)}
            disabled={!selectedAccount}
          >
            Import Statement
          </Button>
          <Button
            variant="contained"
            startIcon={<AssessmentIcon />}
            onClick={handleStartReconciliation}
            disabled={!selectedAccount || !!currentReconciliation}
          >
            Start Reconciliation
          </Button>
        </Box>
      </Box>

      {/* Bank Account Selector */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={3} alignItems="center">
          <Grid item xs={12} md={6}>
            <FormControl fullWidth>
              <InputLabel>Bank Account</InputLabel>
              <Select
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                label="Bank Account"
              >
                {bankAccounts.map((account) => (
                  <MenuItem key={account.id} value={account.id}>
                    {account.bank_name} - {account.account_number}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={6}>
            {selectedAccount && (
              <Card variant="outlined">
                <CardContent>
                  <Typography variant="body2" color="text.secondary">
                    Current Balance
                  </Typography>
                  <Typography variant="h6">
                    {formatCurrency(
                      bankAccounts.find((a) => a.id === selectedAccount)?.current_balance || 0
                    )}
                  </Typography>
                  {bankAccounts.find((a) => a.id === selectedAccount)?.last_reconciled_date && (
                    <Typography variant="caption" color="text.secondary">
                      Last reconciled:{' '}
                      {formatDate(
                        bankAccounts.find((a) => a.id === selectedAccount)!.last_reconciled_date!
                      )}
                    </Typography>
                  )}
                </CardContent>
              </Card>
            )}
          </Grid>
        </Grid>
      </Paper>

      {/* Reconciliation Status */}
      {currentReconciliation && (
        <Alert
          severity="info"
          sx={{ mb: 3 }}
          action={
            <Button color="inherit" size="small" onClick={handleCompleteReconciliation}>
              Complete
            </Button>
          }
        >
          Reconciliation in progress - Difference:{' '}
          {formatCurrency(currentReconciliation.difference)}
        </Alert>
      )}

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={(_e, v) => setTabValue(v)}>
          <Tab label={`Unmatched Bank (${bankTransactions.length})`} />
          <Tab label={`Unmatched Books (${bookTransactions.length})`} />
          <Tab label="Matched Transactions" />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell>Reference</TableCell>
                  <TableCell align="right">Debit</TableCell>
                  <TableCell align="right">Credit</TableCell>
                  <TableCell align="right">Balance</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {bankTransactions.map((txn) => (
                  <TableRow key={txn.id}>
                    <TableCell>{formatDate(txn.transaction_date)}</TableCell>
                    <TableCell>{txn.description}</TableCell>
                    <TableCell>{txn.reference_number || '-'}</TableCell>
                    <TableCell align="right">
                      {txn.debit_amount > 0 ? formatCurrency(txn.debit_amount) : '-'}
                    </TableCell>
                    <TableCell align="right">
                      {txn.credit_amount > 0 ? formatCurrency(txn.credit_amount) : '-'}
                    </TableCell>
                    <TableCell align="right">{formatCurrency(txn.balance)}</TableCell>
                    <TableCell align="center">
                      <IconButton
                        size="small"
                        color="primary"
                        onClick={() => handleShowMatchSuggestions(txn)}
                        title="Find Match"
                      >
                        <LinkIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
                {bankTransactions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No unmatched bank transactions
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Journal Entry</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell align="right">Debit</TableCell>
                  <TableCell align="right">Credit</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {bookTransactions.map((txn) => (
                  <TableRow key={txn.id}>
                    <TableCell>{formatDate(txn.journal_entry.entry_date)}</TableCell>
                    <TableCell>{txn.journal_entry.journal_number}</TableCell>
                    <TableCell>{txn.journal_entry.description}</TableCell>
                    <TableCell align="right">
                      {txn.debit_amount > 0 ? formatCurrency(txn.debit_amount) : '-'}
                    </TableCell>
                    <TableCell align="right">
                      {txn.credit_amount > 0 ? formatCurrency(txn.credit_amount) : '-'}
                    </TableCell>
                  </TableRow>
                ))}
                {bookTransactions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No unmatched book transactions
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        <TabPanel value={tabValue} index={2}>
          <Typography variant="body2" color="text.secondary" align="center">
            Matched transactions will appear here
          </Typography>
        </TabPanel>
      </Paper>

      {/* Import Dialog */}
      <Dialog open={importDialogOpen} onClose={() => setImportDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Import Bank Statement</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            {importError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {importError}
              </Alert>
            )}
            <TextField
              fullWidth
              label="Statement Date"
              type="date"
              value={importDate}
              onChange={(e) => setImportDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ mb: 2 }}
            />
            <Button
              variant="outlined"
              component="label"
              fullWidth
              startIcon={<UploadIcon />}
            >
              {importFile ? importFile.name : 'Choose File (CSV or Excel)'}
              <input
                type="file"
                hidden
                accept=".csv,.xlsx,.xls"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              />
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Expected format: Date, Description, Reference, Debit, Credit, Balance
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImportDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleImportStatement}
            variant="contained"
            disabled={!importFile || loading}
          >
            Import
          </Button>
        </DialogActions>
      </Dialog>

      {/* Match Dialog */}
      <Dialog open={matchDialogOpen} onClose={() => setMatchDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Match Transaction</DialogTitle>
        <DialogContent>
          {selectedBankTxn && (
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle2" gutterBottom>
                Bank Transaction
              </Typography>
              <Card variant="outlined">
                <CardContent>
                  <Grid container spacing={2}>
                    <Grid item xs={6}>
                      <Typography variant="body2" color="text.secondary">
                        Date
                      </Typography>
                      <Typography variant="body1">
                        {formatDate(selectedBankTxn.transaction_date)}
                      </Typography>
                    </Grid>
                    <Grid item xs={6}>
                      <Typography variant="body2" color="text.secondary">
                        Amount
                      </Typography>
                      <Typography variant="body1">
                        {formatCurrency(
                          selectedBankTxn.credit_amount - selectedBankTxn.debit_amount
                        )}
                      </Typography>
                    </Grid>
                    <Grid item xs={12}>
                      <Typography variant="body2" color="text.secondary">
                        Description
                      </Typography>
                      <Typography variant="body1">{selectedBankTxn.description}</Typography>
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>
            </Box>
          )}

          <Typography variant="subtitle2" gutterBottom>
            Suggested Matches
          </Typography>
          <List>
            {matchSuggestions.map((suggestion, index) => (
              <React.Fragment key={index}>
                <ListItem>
                  <ListItemText
                    secondaryTypographyProps={{ component: 'div' }}
                    primary={suggestion.journal_entry.journal_number}
                    secondary={
                      <>
                        <Typography variant="body2" component="span">
                          {suggestion.journal_entry.description}
                        </Typography>
                        <br />
                        <Chip
                          label={`${suggestion.confidence}% match`}
                          size="small"
                          color={suggestion.confidence >= 80 ? 'success' : 'default'}
                          sx={{ mt: 0.5 }}
                        />
                        <Typography variant="caption" component="span" sx={{ ml: 1 }}>
                          {suggestion.match_reason}
                        </Typography>
                      </>
                    }
                  />
                  <ListItemSecondaryAction>
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() =>
                        handleMatchTransaction(selectedBankTxn!.id, suggestion.journal_entry.id)
                      }
                    >
                      Match
                    </Button>
                  </ListItemSecondaryAction>
                </ListItem>
                {index < matchSuggestions.length - 1 && <Divider />}
              </React.Fragment>
            ))}
            {matchSuggestions.length === 0 && (
              <ListItem>
                <ListItemText
                  primary="No matches found"
                  secondary="Try manual matching or create a new journal entry"
                />
              </ListItem>
            )}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMatchDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
