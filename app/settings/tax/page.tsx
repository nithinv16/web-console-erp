// @ts-nocheck
'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Tabs,
  Tab,
  Paper,
  Button,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Chip,
  Grid,
  InputAdornment,
  Tooltip,
  CircularProgress,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  History as HistoryIcon,
  Search as SearchIcon,
  Upload as UploadIcon,
  Download as DownloadIcon,
  Info as InfoIcon,
} from '@mui/icons-material';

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
      id={`tax-tabpanel-${index}`}
      aria-labelledby={`tax-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

interface HSNTaxRate {
  id: string;
  hsn_code: string;
  description: string;
  cgst_rate: number;
  sgst_rate: number;
  igst_rate: number;
  cess_rate: number;
  effective_from: string;
  effective_to?: string;
  is_active: boolean;
}

interface StateTaxRule {
  id: string;
  state_code: string;
  state_name: string;
  cgst_applicable: boolean;
  sgst_applicable: boolean;
  igst_applicable: boolean;
  cess_applicable: boolean;
  cess_rate: number;
  special_rules: Record<string, any>;
  is_active: boolean;
}

export default function TaxConfigurationPage() {
  const [tabValue, setTabValue] = useState(0);
  const [hsnRates, setHsnRates] = useState<HSNTaxRate[]>([]);
  const [stateTaxRules, setStateTaxRules] = useState<StateTaxRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openDialog, setOpenDialog] = useState(false);
  const [openHistoryDialog, setOpenHistoryDialog] = useState(false);
  const [selectedHSN, setSelectedHSN] = useState<HSNTaxRate | null>(null);
  const [hsnHistory, setHsnHistory] = useState<HSNTaxRate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state for HSN rate
  const [formData, setFormData] = useState({
    hsn_code: '',
    description: '',
    cgst_rate: 0,
    sgst_rate: 0,
    igst_rate: 0,
    cess_rate: 0,
    effective_from: new Date().toISOString().split('T')[0],
  });

  useEffect(() => {
    loadHSNRates();
    loadStateTaxRules();
  }, []);

  const loadHSNRates = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/tax/rates');
      if (!response.ok) throw new Error('Failed to load HSN rates');
      const data = await response.json();
      setHsnRates(data.rates || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load HSN rates');
    } finally {
      setLoading(false);
    }
  };

  const loadStateTaxRules = async () => {
    try {
      const response = await fetch('/api/tax/state-rules');
      if (!response.ok) throw new Error('Failed to load state tax rules');
      const data = await response.json();
      setStateTaxRules(data.rules || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load state tax rules');
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleOpenDialog = (rate?: HSNTaxRate) => {
    if (rate) {
      setSelectedHSN(rate);
      setFormData({
        hsn_code: rate.hsn_code,
        description: rate.description,
        cgst_rate: rate.cgst_rate,
        sgst_rate: rate.sgst_rate,
        igst_rate: rate.igst_rate,
        cess_rate: rate.cess_rate,
        effective_from: new Date().toISOString().split('T')[0],
      });
    } else {
      setSelectedHSN(null);
      setFormData({
        hsn_code: '',
        description: '',
        cgst_rate: 0,
        sgst_rate: 0,
        igst_rate: 0,
        cess_rate: 0,
        effective_from: new Date().toISOString().split('T')[0],
      });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedHSN(null);
    setError(null);
  };

  const handleSaveHSNRate = async () => {
    try {
      setLoading(true);
      setError(null);

      // Validate rates
      if (Math.abs((formData.cgst_rate + formData.sgst_rate) - formData.igst_rate) > 0.01) {
        setError('CGST + SGST must equal IGST');
        return;
      }

      const url = selectedHSN 
        ? `/api/tax/rates/${selectedHSN.hsn_code}`
        : '/api/tax/rates';
      
      const method = selectedHSN ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to save HSN rate');
      }

      setSuccess(selectedHSN ? 'HSN rate updated successfully' : 'HSN rate created successfully');
      handleCloseDialog();
      loadHSNRates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save HSN rate');
    } finally {
      setLoading(false);
    }
  };

  const handleViewHistory = async (hsnCode: string) => {
    try {
      setLoading(true);
      const response = await fetch(`/api/tax/rates/${hsnCode}/history`);
      if (!response.ok) throw new Error('Failed to load history');
      const data = await response.json();
      setHsnHistory(data.rates || []);
      setOpenHistoryDialog(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load history');
    } finally {
      setLoading(false);
    }
  };

  const filteredHSNRates = hsnRates.filter(
    (rate) =>
      rate.hsn_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      rate.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredStateTaxRules = stateTaxRules.filter((rule) =>
    rule.state_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    rule.state_code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h4" component="h1">
            Tax Configuration
          </Typography>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={() => {/* TODO: Export functionality */}}
            >
              Export
            </Button>
            <Button
              variant="outlined"
              startIcon={<UploadIcon />}
              onClick={() => {/* TODO: Import functionality */}}
            >
              Import
            </Button>
          </Box>
        </Box>

        {error && (
          <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" onClose={() => setSuccess(null)} sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}

        <Paper sx={{ width: '100%' }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="tax configuration tabs">
            <Tab label="HSN Tax Rates" />
            <Tab label="State Tax Rules" />
            <Tab label="Upcoming Changes" />
          </Tabs>

          <TabPanel value={tabValue} index={0}>
            <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <TextField
                placeholder="Search HSN code or description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                }}
                sx={{ width: 400 }}
              />
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => handleOpenDialog()}
              >
                Add HSN Rate
              </Button>
            </Box>

            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress />
              </Box>
            ) : (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>HSN Code</TableCell>
                      <TableCell>Description</TableCell>
                      <TableCell align="right">CGST %</TableCell>
                      <TableCell align="right">SGST %</TableCell>
                      <TableCell align="right">IGST %</TableCell>
                      <TableCell align="right">Cess %</TableCell>
                      <TableCell>Effective From</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="center">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredHSNRates.map((rate) => (
                      <TableRow key={rate.id}>
                        <TableCell>
                          <Typography variant="body2" fontWeight="medium">
                            {rate.hsn_code}
                          </Typography>
                        </TableCell>
                        <TableCell>{rate.description}</TableCell>
                        <TableCell align="right">{rate.cgst_rate}%</TableCell>
                        <TableCell align="right">{rate.sgst_rate}%</TableCell>
                        <TableCell align="right">{rate.igst_rate}%</TableCell>
                        <TableCell align="right">{rate.cess_rate}%</TableCell>
                        <TableCell>
                          {new Date(rate.effective_from).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={rate.is_active ? 'Active' : 'Inactive'}
                            color={rate.is_active ? 'success' : 'default'}
                            size="small"
                          />
                        </TableCell>
                        <TableCell align="center">
                          <Tooltip title="Edit">
                            <IconButton
                              size="small"
                              onClick={() => handleOpenDialog(rate)}
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="View History">
                            <IconButton
                              size="small"
                              onClick={() => handleViewHistory(rate.hsn_code)}
                            >
                              <HistoryIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </TabPanel>

          <TabPanel value={tabValue} index={1}>
            <Box sx={{ mb: 3 }}>
              <TextField
                placeholder="Search state name or code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                }}
                sx={{ width: 400 }}
              />
            </Box>

            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>State Code</TableCell>
                    <TableCell>State Name</TableCell>
                    <TableCell align="center">CGST</TableCell>
                    <TableCell align="center">SGST</TableCell>
                    <TableCell align="center">IGST</TableCell>
                    <TableCell align="center">Cess</TableCell>
                    <TableCell align="right">Cess Rate</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredStateTaxRules.map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {rule.state_code}
                        </Typography>
                      </TableCell>
                      <TableCell>{rule.state_name}</TableCell>
                      <TableCell align="center">
                        <Chip
                          label={rule.cgst_applicable ? 'Yes' : 'No'}
                          color={rule.cgst_applicable ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          label={rule.sgst_applicable ? 'Yes' : 'No'}
                          color={rule.sgst_applicable ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          label={rule.igst_applicable ? 'Yes' : 'No'}
                          color={rule.igst_applicable ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          label={rule.cess_applicable ? 'Yes' : 'No'}
                          color={rule.cess_applicable ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        {rule.cess_applicable ? `${rule.cess_rate}%` : '-'}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={rule.is_active ? 'Active' : 'Inactive'}
                          color={rule.is_active ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          <TabPanel value={tabValue} index={2}>
            <Alert severity="info" icon={<InfoIcon />}>
              This section shows upcoming tax rate changes that will become effective in the future.
            </Alert>
            <Box sx={{ mt: 3 }}>
              <Typography variant="body2" color="text.secondary">
                No upcoming changes scheduled.
              </Typography>
            </Box>
          </TabPanel>
        </Paper>
      </Box>

      {/* HSN Rate Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          {selectedHSN ? 'Update HSN Tax Rate' : 'Add New HSN Tax Rate'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="HSN Code"
                value={formData.hsn_code}
                onChange={(e) => setFormData({ ...formData, hsn_code: e.target.value })}
                disabled={!!selectedHSN}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Effective From"
                type="date"
                value={formData.effective_from}
                onChange={(e) => setFormData({ ...formData, effective_from: e.target.value })}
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
                multiline
                rows={2}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="CGST Rate (%)"
                type="number"
                value={formData.cgst_rate}
                onChange={(e) => setFormData({ ...formData, cgst_rate: parseFloat(e.target.value) || 0 })}
                inputProps={{ min: 0, max: 100, step: 0.01 }}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="SGST Rate (%)"
                type="number"
                value={formData.sgst_rate}
                onChange={(e) => setFormData({ ...formData, sgst_rate: parseFloat(e.target.value) || 0 })}
                inputProps={{ min: 0, max: 100, step: 0.01 }}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="IGST Rate (%)"
                type="number"
                value={formData.igst_rate}
                onChange={(e) => setFormData({ ...formData, igst_rate: parseFloat(e.target.value) || 0 })}
                inputProps={{ min: 0, max: 100, step: 0.01 }}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Cess Rate (%)"
                type="number"
                value={formData.cess_rate}
                onChange={(e) => setFormData({ ...formData, cess_rate: parseFloat(e.target.value) || 0 })}
                inputProps={{ min: 0, max: 100, step: 0.01 }}
              />
            </Grid>
            <Grid item xs={12}>
              <Alert severity="info">
                Note: CGST + SGST must equal IGST. For example, if IGST is 18%, then CGST and SGST should each be 9%.
              </Alert>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button
            onClick={handleSaveHSNRate}
            variant="contained"
            disabled={loading}
          >
            {loading ? <CircularProgress size={24} /> : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={openHistoryDialog} onClose={() => setOpenHistoryDialog(false)} maxWidth="md" fullWidth>
        <DialogTitle>HSN Rate History</DialogTitle>
        <DialogContent>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Effective From</TableCell>
                  <TableCell>Effective To</TableCell>
                  <TableCell align="right">CGST %</TableCell>
                  <TableCell align="right">SGST %</TableCell>
                  <TableCell align="right">IGST %</TableCell>
                  <TableCell align="right">Cess %</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {hsnHistory.map((rate) => (
                  <TableRow key={rate.id}>
                    <TableCell>{new Date(rate.effective_from).toLocaleDateString()}</TableCell>
                    <TableCell>
                      {rate.effective_to ? new Date(rate.effective_to).toLocaleDateString() : 'Current'}
                    </TableCell>
                    <TableCell align="right">{rate.cgst_rate}%</TableCell>
                    <TableCell align="right">{rate.sgst_rate}%</TableCell>
                    <TableCell align="right">{rate.igst_rate}%</TableCell>
                    <TableCell align="right">{rate.cess_rate}%</TableCell>
                    <TableCell>
                      <Chip
                        label={rate.is_active ? 'Active' : 'Inactive'}
                        color={rate.is_active ? 'success' : 'default'}
                        size="small"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenHistoryDialog(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
