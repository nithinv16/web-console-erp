'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Grid,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Alert,
  List,
  ListItem,
  ListItemText,
  Divider,
  LinearProgress,
  Paper,
  Tab,
  Tabs,
} from '@mui/material';
import {
  PlayArrow as StartIcon,
  Stop as StopIcon,
  Pause as PauseIcon,
  Add as AddIcon,
  Timer as TimerIcon,
  Inventory as InventoryIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import {
  workOrderService,
  type MaterialConsumption,
  type LaborTime,
  type ScrapRecord,
  type WorkInProgress,
} from '@/lib/services/work-order';
import { productionService, type ProductionOrder } from '@/lib/services/production';
import { formatDate, formatCurrency } from '@/lib/utils/formatting';

interface WorkOrderManagementProps {
  workOrder: ProductionOrder;
  onUpdate?: () => void;
}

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

export default function WorkOrderManagement({ workOrder, onUpdate }: WorkOrderManagementProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [tabValue, setTabValue] = useState(0);
  const [wip, setWip] = useState<WorkInProgress | null>(null);
  const [materialConsumptions, setMaterialConsumptions] = useState<MaterialConsumption[]>([]);
  const [laborTimes, setLaborTimes] = useState<LaborTime[]>([]);
  const [scrapRecords, setScrapRecords] = useState<ScrapRecord[]>([]);
  
  // Dialog states
  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [laborDialogOpen, setLaborDialogOpen] = useState(false);
  const [scrapDialogOpen, setScrapDialogOpen] = useState(false);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  
  // Form states
  const [materialForm, setMaterialForm] = useState({
    product_id: '',
    product_name: '',
    sku: '',
    quantity_consumed: 0,
    unit_of_measure: '',
    warehouse_id: '',
    batch_number: '',
    notes: '',
  });
  
  const [scrapForm, setScrapForm] = useState({
    product_id: workOrder.product_id,
    quantity_scrapped: 0,
    reason: '',
    scrap_type: 'production' as 'material' | 'production' | 'quality',
    cost_impact: 0,
    notes: '',
  });
  
  const [quantityProduced, setQuantityProduced] = useState(workOrder.quantity_produced);
  const [activeLaborTime, setActiveLaborTime] = useState<LaborTime | null>(null);

  useEffect(() => {
    loadData();
  }, [workOrder.id]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      // Load WIP
      const { data: wipData } = await workOrderService.getWorkInProgressByOrder(workOrder.id);
      setWip(wipData);
      
      // Load material consumptions
      const { data: materials } = await workOrderService.getMaterialConsumptions(workOrder.id);
      setMaterialConsumptions(materials || []);
      
      // Load labor times
      const { data: labor } = await workOrderService.getLaborTimes(workOrder.id);
      setLaborTimes(labor || []);
      
      // Find active labor time
      const active = labor?.find(l => !l.end_time);
      setActiveLaborTime(active || null);
      
      // Load scrap records
      const { data: scrap } = await workOrderService.getScrapRecords(workOrder.id);
      setScrapRecords(scrap || []);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartProduction = async () => {
    try {
      setLoading(true);
      const { error } = await workOrderService.startProduction(
        workOrder.id,
        user?.id || ''
      );
      
      if (error) throw error;
      
      // Start labor time
      await workOrderService.startLaborTime(
        workOrder.id,
        user?.id || '',
        user?.email || 'Unknown'
      );
      
      loadData();
      onUpdate?.();
    } catch (error) {
      console.error('Error starting production:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePauseProduction = async () => {
    try {
      setLoading(true);
      const { error } = await workOrderService.pauseProduction(workOrder.id);
      
      if (error) throw error;
      
      // End active labor time
      if (activeLaborTime) {
        await workOrderService.endLaborTime(activeLaborTime.id);
      }
      
      loadData();
      onUpdate?.();
    } catch (error) {
      console.error('Error pausing production:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleResumeProduction = async () => {
    try {
      setLoading(true);
      const { error } = await workOrderService.resumeProduction(workOrder.id);
      
      if (error) throw error;
      
      // Start new labor time
      await workOrderService.startLaborTime(
        workOrder.id,
        user?.id || '',
        user?.email || 'Unknown'
      );
      
      loadData();
      onUpdate?.();
    } catch (error) {
      console.error('Error resuming production:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteProduction = async () => {
    try {
      setLoading(true);
      const { error } = await workOrderService.completeProduction(
        workOrder.id,
        quantityProduced,
        user?.id || ''
      );
      
      if (error) throw error;
      
      // End active labor time
      if (activeLaborTime) {
        await workOrderService.endLaborTime(activeLaborTime.id);
      }
      
      setCompleteDialogOpen(false);
      loadData();
      onUpdate?.();
    } catch (error) {
      console.error('Error completing production:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRecordMaterial = async () => {
    try {
      setLoading(true);
      const { error } = await workOrderService.recordMaterialConsumption({
        work_order_id: workOrder.id,
        ...materialForm,
        consumed_at: new Date().toISOString(),
        consumed_by: user?.id || '',
      });
      
      if (error) throw error;
      
      setMaterialDialogOpen(false);
      setMaterialForm({
        product_id: '',
        product_name: '',
        sku: '',
        quantity_consumed: 0,
        unit_of_measure: '',
        warehouse_id: '',
        batch_number: '',
        notes: '',
      });
      loadData();
    } catch (error) {
      console.error('Error recording material:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRecordScrap = async () => {
    try {
      setLoading(true);
      const { error } = await workOrderService.recordScrap({
        work_order_id: workOrder.id,
        ...scrapForm,
        recorded_by: user?.id || '',
        recorded_at: new Date().toISOString(),
      });
      
      if (error) throw error;
      
      setScrapDialogOpen(false);
      setScrapForm({
        product_id: workOrder.product_id,
        quantity_scrapped: 0,
        reason: '',
        scrap_type: 'production',
        cost_impact: 0,
        notes: '',
      });
      loadData();
    } catch (error) {
      console.error('Error recording scrap:', error);
    } finally {
      setLoading(false);
    }
  };

  const progressPercentage = workOrder.quantity_to_produce > 0
    ? (workOrder.quantity_produced / workOrder.quantity_to_produce) * 100
    : 0;

  return (
    <Box>
      {/* Header Card */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                {workOrder.work_order_number}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Product: {workOrder.product_id}
              </Typography>
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" gutterBottom>
                  Progress: {workOrder.quantity_produced} / {workOrder.quantity_to_produce}
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={Math.min(progressPercentage, 100)}
                  sx={{ height: 10, borderRadius: 1 }}
                />
              </Box>
            </Grid>
            <Grid item xs={12} md={6}>
              <Box display="flex" gap={1} flexWrap="wrap" justifyContent="flex-end">
                {workOrder.status === 'planned' && (
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<StartIcon />}
                    onClick={handleStartProduction}
                    disabled={loading}
                  >
                    Start Production
                  </Button>
                )}
                {workOrder.status === 'in_progress' && (
                  <>
                    <Button
                      variant="outlined"
                      startIcon={<PauseIcon />}
                      onClick={handlePauseProduction}
                      disabled={loading}
                    >
                      Pause
                    </Button>
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={<StopIcon />}
                      onClick={() => setCompleteDialogOpen(true)}
                      disabled={loading}
                    >
                      Complete
                    </Button>
                  </>
                )}
                {workOrder.status === 'on_hold' && (
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<StartIcon />}
                    onClick={handleResumeProduction}
                    disabled={loading}
                  >
                    Resume
                  </Button>
                )}
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* WIP Summary */}
      {wip && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Work in Progress
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={6} md={3}>
                <Typography variant="body2" color="text.secondary">
                  In Progress
                </Typography>
                <Typography variant="h6">{wip.quantity_in_progress}</Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography variant="body2" color="text.secondary">
                  Completed
                </Typography>
                <Typography variant="h6">{wip.quantity_completed}</Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography variant="body2" color="text.secondary">
                  Scrapped
                </Typography>
                <Typography variant="h6">{wip.quantity_scrapped}</Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography variant="body2" color="text.secondary">
                  Total Cost
                </Typography>
                <Typography variant="h6">{formatCurrency(wip.total_cost)}</Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      <Paper>
        <Tabs value={tabValue} onChange={(_e, v) => setTabValue(v)}>
          <Tab label="Material Consumption" />
          <Tab label="Labor Time" />
          <Tab label="Scrap Records" />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          <Box display="flex" justifyContent="space-between" mb={2}>
            <Typography variant="h6">Material Consumption</Typography>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setMaterialDialogOpen(true)}
              disabled={workOrder.status !== 'in_progress'}
            >
              Record Consumption
            </Button>
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell>
                  <TableCell>SKU</TableCell>
                  <TableCell align="right">Quantity</TableCell>
                  <TableCell>Batch</TableCell>
                  <TableCell>Consumed At</TableCell>
                  <TableCell>Consumed By</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {materialConsumptions.map((mc) => (
                  <TableRow key={mc.id}>
                    <TableCell>{mc.product_name}</TableCell>
                    <TableCell>{mc.sku}</TableCell>
                    <TableCell align="right">
                      {mc.quantity_consumed} {mc.unit_of_measure}
                    </TableCell>
                    <TableCell>{mc.batch_number || '-'}</TableCell>
                    <TableCell>{formatDate(mc.consumed_at)}</TableCell>
                    <TableCell>{mc.consumed_by}</TableCell>
                  </TableRow>
                ))}
                {materialConsumptions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} align="center">
                      No material consumption recorded
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <Box display="flex" justifyContent="space-between" mb={2}>
            <Typography variant="h6">Labor Time</Typography>
            {activeLaborTime && (
              <Chip
                icon={<TimerIcon />}
                label="Timer Running"
                color="success"
                variant="outlined"
              />
            )}
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Employee</TableCell>
                  <TableCell>Operation</TableCell>
                  <TableCell>Start Time</TableCell>
                  <TableCell>End Time</TableCell>
                  <TableCell align="right">Duration (hrs)</TableCell>
                  <TableCell align="right">Cost</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {laborTimes.map((lt) => (
                  <TableRow key={lt.id}>
                    <TableCell>{lt.employee_name}</TableCell>
                    <TableCell>{lt.operation_name || '-'}</TableCell>
                    <TableCell>{formatDate(lt.start_time)}</TableCell>
                    <TableCell>{lt.end_time ? formatDate(lt.end_time) : 'In Progress'}</TableCell>
                    <TableCell align="right">
                      {lt.duration_hours?.toFixed(2) || '-'}
                    </TableCell>
                    <TableCell align="right">
                      {lt.labor_cost ? formatCurrency(lt.labor_cost) : '-'}
                    </TableCell>
                  </TableRow>
                ))}
                {laborTimes.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} align="center">
                      No labor time recorded
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        <TabPanel value={tabValue} index={2}>
          <Box display="flex" justifyContent="space-between" mb={2}>
            <Typography variant="h6">Scrap Records</Typography>
            <Button
              variant="contained"
              startIcon={<WarningIcon />}
              onClick={() => setScrapDialogOpen(true)}
              disabled={workOrder.status !== 'in_progress'}
            >
              Record Scrap
            </Button>
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Quantity</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Reason</TableCell>
                  <TableCell align="right">Cost Impact</TableCell>
                  <TableCell>Recorded At</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {scrapRecords.map((sr) => (
                  <TableRow key={sr.id}>
                    <TableCell>{sr.quantity_scrapped}</TableCell>
                    <TableCell>
                      <Chip label={sr.scrap_type} size="small" />
                    </TableCell>
                    <TableCell>{sr.reason}</TableCell>
                    <TableCell align="right">{formatCurrency(sr.cost_impact)}</TableCell>
                    <TableCell>{formatDate(sr.recorded_at)}</TableCell>
                  </TableRow>
                ))}
                {scrapRecords.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      No scrap recorded
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>
      </Paper>

      {/* Material Consumption Dialog */}
      <Dialog open={materialDialogOpen} onClose={() => setMaterialDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Record Material Consumption</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Product ID"
                  value={materialForm.product_id}
                  onChange={(e) => setMaterialForm({ ...materialForm, product_id: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Product Name"
                  value={materialForm.product_name}
                  onChange={(e) => setMaterialForm({ ...materialForm, product_name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="SKU"
                  value={materialForm.sku}
                  onChange={(e) => setMaterialForm({ ...materialForm, sku: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Quantity"
                  type="number"
                  value={materialForm.quantity_consumed}
                  onChange={(e) => setMaterialForm({ ...materialForm, quantity_consumed: parseFloat(e.target.value) })}
                  required
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Unit"
                  value={materialForm.unit_of_measure}
                  onChange={(e) => setMaterialForm({ ...materialForm, unit_of_measure: e.target.value })}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Warehouse ID"
                  value={materialForm.warehouse_id}
                  onChange={(e) => setMaterialForm({ ...materialForm, warehouse_id: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Batch Number"
                  value={materialForm.batch_number}
                  onChange={(e) => setMaterialForm({ ...materialForm, batch_number: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Notes"
                  multiline
                  rows={2}
                  value={materialForm.notes}
                  onChange={(e) => setMaterialForm({ ...materialForm, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMaterialDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleRecordMaterial} variant="contained">
            Record
          </Button>
        </DialogActions>
      </Dialog>

      {/* Scrap Dialog */}
      <Dialog open={scrapDialogOpen} onClose={() => setScrapDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Record Scrap</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Quantity Scrapped"
                  type="number"
                  value={scrapForm.quantity_scrapped}
                  onChange={(e) => setScrapForm({ ...scrapForm, quantity_scrapped: parseFloat(e.target.value) })}
                  required
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Cost Impact"
                  type="number"
                  value={scrapForm.cost_impact}
                  onChange={(e) => setScrapForm({ ...scrapForm, cost_impact: parseFloat(e.target.value) })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  select
                  label="Scrap Type"
                  value={scrapForm.scrap_type}
                  onChange={(e) => setScrapForm({ ...scrapForm, scrap_type: e.target.value as any })}
                  SelectProps={{ native: true }}
                >
                  <option value="material">Material</option>
                  <option value="production">Production</option>
                  <option value="quality">Quality</option>
                </TextField>
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Reason"
                  value={scrapForm.reason}
                  onChange={(e) => setScrapForm({ ...scrapForm, reason: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Notes"
                  multiline
                  rows={2}
                  value={scrapForm.notes}
                  onChange={(e) => setScrapForm({ ...scrapForm, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setScrapDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleRecordScrap} variant="contained" color="warning">
            Record Scrap
          </Button>
        </DialogActions>
      </Dialog>

      {/* Complete Production Dialog */}
      <Dialog open={completeDialogOpen} onClose={() => setCompleteDialogOpen(false)}>
        <DialogTitle>Complete Production</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <TextField
              fullWidth
              label="Quantity Produced"
              type="number"
              value={quantityProduced}
              onChange={(e) => setQuantityProduced(parseFloat(e.target.value))}
              helperText={`Target: ${workOrder.quantity_to_produce}`}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCompleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleCompleteProduction} variant="contained" color="success">
            Complete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
