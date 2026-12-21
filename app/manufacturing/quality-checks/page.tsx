'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
} from '@mui/material';
import {
  Add as AddIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Warning as WarningIcon,
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  Block as BlockIcon,
} from '@mui/icons-material';
import { qualityService, QualityCheck } from '@/lib/services/quality';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import QualityCheckForm from '@/components/manufacturing/QualityCheckForm';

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
      id={`quality-tabpanel-${index}`}
      aria-labelledby={`quality-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function QualityChecksPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [tabValue, setTabValue] = useState(0);
  const [qualityChecks, setQualityChecks] = useState<QualityCheck[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedCheck, setSelectedCheck] = useState<QualityCheck | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterResult, setFilterResult] = useState<string>('all');

  useEffect(() => {
    if (sellerId) {
      loadQualityChecks();
    }
  }, [user, filterStatus, filterResult]);

  const loadQualityChecks = async () => {
    if (!sellerId) return;

    setLoading(true);
    try {
      const filters: any = {};
      
      if (filterStatus !== 'all') {
        filters.status = filterStatus;
      }
      
      if (filterResult !== 'all') {
        filters.overall_result = filterResult;
      }

      const { data, error } = await qualityService.getQualityChecks(
        sellerId,
        filters
      );

      if (error) throw error;
      setQualityChecks(data || []);
    } catch (error) {
      console.error('Error loading quality checks:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleChangePage = (event: unknown, newPage: number) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  const handleOpenDialog = (check?: QualityCheck) => {
    setSelectedCheck(check || null);
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedCheck(null);
  };

  const handleSaveCheck = async () => {
    await loadQualityChecks();
    handleCloseDialog();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'success';
      case 'in_progress':
        return 'info';
      case 'pending':
        return 'warning';
      case 'cancelled':
        return 'error';
      default:
        return 'default';
    }
  };

  const getResultColor = (result?: string) => {
    switch (result) {
      case 'passed':
        return 'success';
      case 'failed':
        return 'error';
      case 'conditional':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getResultIcon = (result?: string) => {
    switch (result) {
      case 'passed':
        return <CheckCircleIcon />;
      case 'failed':
        return <CancelIcon />;
      case 'conditional':
        return <WarningIcon />;
      default:
        return null;
    }
  };

  const renderQualityChecksTable = () => {
    const paginatedChecks = qualityChecks.slice(
      page * rowsPerPage,
      page * rowsPerPage + rowsPerPage
    );

    return (
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Check Number</TableCell>
              <TableCell>Check Type</TableCell>
              <TableCell>Inspection Date</TableCell>
              <TableCell>Inspector</TableCell>
              <TableCell align="right">Inspected</TableCell>
              <TableCell align="right">Passed</TableCell>
              <TableCell align="right">Failed</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Result</TableCell>
              <TableCell align="center">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {paginatedChecks.map((check) => (
              <TableRow key={check.id} hover>
                <TableCell>{check.check_number}</TableCell>
                <TableCell>
                  <Chip label={check.check_type} size="small" />
                </TableCell>
                <TableCell>
                  {new Date(check.inspection_date).toLocaleDateString()}
                </TableCell>
                <TableCell>{check.inspector_name || '-'}</TableCell>
                <TableCell align="right">{check.quantity_inspected}</TableCell>
                <TableCell align="right">{check.quantity_passed}</TableCell>
                <TableCell align="right">{check.quantity_failed}</TableCell>
                <TableCell>
                  <Chip
                    label={check.status}
                    color={getStatusColor(check.status) as any}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  {check.overall_result && (
                    <Chip
                      icon={getResultIcon(check.overall_result) as any}
                      label={check.overall_result}
                      color={getResultColor(check.overall_result) as any}
                      size="small"
                    />
                  )}
                </TableCell>
                <TableCell align="center">
                  <IconButton
                    size="small"
                    onClick={() => handleOpenDialog(check)}
                    title="View/Edit"
                  >
                    <VisibilityIcon fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination
          rowsPerPageOptions={[5, 10, 25, 50]}
          component="div"
          count={qualityChecks.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
        />
      </TableContainer>
    );
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Quality Control</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          New Quality Check
        </Button>
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                select
                fullWidth
                label="Status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                size="small"
              >
                <MenuItem value="all">All Status</MenuItem>
                <MenuItem value="pending">Pending</MenuItem>
                <MenuItem value="in_progress">In Progress</MenuItem>
                <MenuItem value="completed">Completed</MenuItem>
                <MenuItem value="cancelled">Cancelled</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                select
                fullWidth
                label="Result"
                value={filterResult}
                onChange={(e) => setFilterResult(e.target.value)}
                size="small"
              >
                <MenuItem value="all">All Results</MenuItem>
                <MenuItem value="passed">Passed</MenuItem>
                <MenuItem value="failed">Failed</MenuItem>
                <MenuItem value="conditional">Conditional</MenuItem>
              </TextField>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Tabs value={tabValue} onChange={handleTabChange} sx={{ mb: 2 }}>
        <Tab label="Quality Checks" />
        <Tab label="Defects" />
        <Tab label="Quarantine" />
        <Tab label="Metrics" />
      </Tabs>

      <TabPanel value={tabValue} index={0}>
        {renderQualityChecksTable()}
      </TabPanel>

      <TabPanel value={tabValue} index={1}>
        <Typography variant="body1" color="text.secondary">
          Defects management coming soon...
        </Typography>
      </TabPanel>

      <TabPanel value={tabValue} index={2}>
        <Typography variant="body1" color="text.secondary">
          Quarantine management coming soon...
        </Typography>
      </TabPanel>

      <TabPanel value={tabValue} index={3}>
        <Typography variant="body1" color="text.secondary">
          Quality metrics dashboard coming soon...
        </Typography>
      </TabPanel>

      <Dialog
        open={openDialog}
        onClose={handleCloseDialog}
        maxWidth="lg"
        fullWidth
      >
        <QualityCheckForm
          check={selectedCheck}
          onSave={handleSaveCheck}
          onCancel={handleCloseDialog}
        />
      </Dialog>
    </Box>
  );
}
