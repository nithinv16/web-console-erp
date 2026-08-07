// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Tabs,
  Tab,
  Grid,
  Card,
  CardContent,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  LinearProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  PlayArrow as PlayIcon,
  Assessment as AssessmentIcon,
  Timeline as TimelineIcon,
  Inventory as InventoryIcon,
  Settings as SettingsIcon,
} from '@mui/icons-material';
import { productionPlanningService, CapacityPlan, MRPPlan, GanttChartData } from '@/lib/services/production-planning';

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
      id={`planning-tabpanel-${index}`}
      aria-labelledby={`planning-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function ProductionPlanningPage() {
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(false);
  const [capacityPlan, setCapacityPlan] = useState<CapacityPlan[]>([]);
  const [mrpPlan, setMRPPlan] = useState<MRPPlan | null>(null);
  const [scheduleData, setScheduleData] = useState<GanttChartData | null>(null);
  const [whatIfDialogOpen, setWhatIfDialogOpen] = useState(false);
  const [planningHorizon, setPlanningHorizon] = useState(30);

  // Mock company ID - in real app, get from auth context
  const companyId = '00000000-0000-0000-0000-000000000000';

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const startDate = new Date().toISOString().split('T')[0];
      const endDate = new Date(Date.now() + planningHorizon * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0];

      // Load capacity plan
      const { data: capacity } = await productionPlanningService.calculateCapacityPlan(
        companyId,
        startDate,
        endDate
      );
      if (capacity) setCapacityPlan(capacity);

      // Load MRP
      const { data: mrp } = await productionPlanningService.generateMRP(companyId, planningHorizon);
      if (mrp) setMRPPlan(mrp);

      // Load schedule
      const { data: schedule } = await productionPlanningService.getProductionSchedule(
        companyId,
        startDate,
        endDate
      );
      if (schedule) setScheduleData(schedule);
    } catch (error) {
      console.error('Error loading planning data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const getUtilizationColor = (percentage: number) => {
    if (percentage > 100) return 'error';
    if (percentage > 85) return 'warning';
    return 'success';
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'error';
      case 'high':
        return 'warning';
      case 'medium':
        return 'info';
      default:
        return 'default';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'success';
      case 'in_progress':
        return 'primary';
      case 'planned':
        return 'info';
      case 'cancelled':
        return 'error';
      default:
        return 'default';
    }
  };

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 4 }}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h4" component="h1">
            Production Planning
          </Typography>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              select
              size="small"
              label="Planning Horizon"
              value={planningHorizon}
              onChange={(e) => setPlanningHorizon(Number(e.target.value))}
              sx={{ width: 150 }}
            >
              <MenuItem value={7}>7 Days</MenuItem>
              <MenuItem value={14}>14 Days</MenuItem>
              <MenuItem value={30}>30 Days</MenuItem>
              <MenuItem value={60}>60 Days</MenuItem>
              <MenuItem value={90}>90 Days</MenuItem>
            </TextField>
            <Button
              variant="outlined"
              startIcon={<PlayIcon />}
              onClick={() => setWhatIfDialogOpen(true)}
            >
              What-If Analysis
            </Button>
            <Button
              variant="contained"
              startIcon={<RefreshIcon />}
              onClick={loadData}
              disabled={loading}
            >
              Refresh
            </Button>
          </Box>
        </Box>

        {/* Summary Cards */}
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                  <AssessmentIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h6">Capacity Utilization</Typography>
                </Box>
                <Typography variant="h4">
                  {capacityPlan.length > 0
                    ? Math.round(
                        capacityPlan.reduce((sum, p) => sum + p.utilization_percentage, 0) /
                          capacityPlan.length
                      )
                    : 0}
                  %
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Average across all resources
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                  <TimelineIcon color="success" sx={{ mr: 1 }} />
                  <Typography variant="h6">Active Orders</Typography>
                </Box>
                <Typography variant="h4">{scheduleData?.tasks.length || 0}</Typography>
                <Typography variant="body2" color="text.secondary">
                  In planning horizon
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                  <InventoryIcon color="warning" sx={{ mr: 1 }} />
                  <Typography variant="h6">Material Requirements</Typography>
                </Box>
                <Typography variant="h4">{mrpPlan?.requirements.length || 0}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Unique materials needed
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                  <SettingsIcon color="error" sx={{ mr: 1 }} />
                  <Typography variant="h6">Purchase Orders</Typography>
                </Box>
                <Typography variant="h4">{mrpPlan?.total_planned_orders || 0}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Planned requisitions
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Tabs */}
        <Paper sx={{ mb: 3 }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="planning tabs">
            <Tab label="Capacity Planning" />
            <Tab label="Material Requirements (MRP)" />
            <Tab label="Production Schedule" />
          </Tabs>
        </Paper>

        {/* Capacity Planning Tab */}
        <TabPanel value={tabValue} index={0}>
          {capacityPlan.length === 0 ? (
            <Alert severity="info">
              No capacity resources configured. Please add resources in settings.
            </Alert>
          ) : (
            <Grid container spacing={3}>
              {capacityPlan.map((plan) => (
                <Grid item xs={12} key={plan.resource_id}>
                  <Paper sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                      <Box>
                        <Typography variant="h6">{plan.resource_name}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {plan.resource_type}
                        </Typography>
                      </Box>
                      <Chip
                        label={`${Math.round(plan.utilization_percentage)}% Utilized`}
                        color={getUtilizationColor(plan.utilization_percentage)}
                      />
                    </Box>

                    <Box sx={{ mb: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                        <Typography variant="body2">
                          Allocated: {plan.allocated_capacity.toFixed(1)} hours
                        </Typography>
                        <Typography variant="body2">
                          Available: {plan.available_capacity.toFixed(1)} hours
                        </Typography>
                      </Box>
                      <LinearProgress
                        variant="determinate"
                        value={Math.min(100, plan.utilization_percentage)}
                        color={getUtilizationColor(plan.utilization_percentage)}
                        sx={{ height: 10, borderRadius: 5 }}
                      />
                    </Box>

                    {plan.overloaded && (
                      <Alert severity="error" sx={{ mb: 2 }}>
                        Resource is overloaded! Consider adding capacity or rescheduling orders.
                      </Alert>
                    )}

                    {plan.allocations.length > 0 && (
                      <TableContainer>
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell>Work Order</TableCell>
                              <TableCell>Product</TableCell>
                              <TableCell>Scheduled Date</TableCell>
                              <TableCell align="right">Hours</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {plan.allocations.map((allocation, idx) => (
                              <TableRow key={idx}>
                                <TableCell>{allocation.work_order_number}</TableCell>
                                <TableCell>{allocation.product_name}</TableCell>
                                <TableCell>
                                  {new Date(allocation.scheduled_date).toLocaleDateString()}
                                </TableCell>
                                <TableCell align="right">
                                  {allocation.allocated_hours.toFixed(1)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    )}
                  </Paper>
                </Grid>
              ))}
            </Grid>
          )}
        </TabPanel>

        {/* MRP Tab */}
        <TabPanel value={tabValue} index={1}>
          {!mrpPlan || mrpPlan.requirements.length === 0 ? (
            <Alert severity="info">
              No material requirements found for the planning horizon.
            </Alert>
          ) : (
            <>
              {/* MRP Summary */}
              <Paper sx={{ p: 3, mb: 3 }}>
                <Typography variant="h6" gutterBottom>
                  MRP Summary
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} md={3}>
                    <Typography variant="body2" color="text.secondary">
                      Total Requirements
                    </Typography>
                    <Typography variant="h6">{mrpPlan.total_requirements.toFixed(0)}</Typography>
                  </Grid>
                  <Grid item xs={12} md={3}>
                    <Typography variant="body2" color="text.secondary">
                      Available
                    </Typography>
                    <Typography variant="h6">{mrpPlan.total_available.toFixed(0)}</Typography>
                  </Grid>
                  <Grid item xs={12} md={3}>
                    <Typography variant="body2" color="text.secondary">
                      Net Requirement
                    </Typography>
                    <Typography variant="h6" color="error">
                      {mrpPlan.total_net_requirement.toFixed(0)}
                    </Typography>
                  </Grid>
                  <Grid item xs={12} md={3}>
                    <Typography variant="body2" color="text.secondary">
                      Estimated Cost
                    </Typography>
                    <Typography variant="h6">₹{mrpPlan.total_cost.toFixed(2)}</Typography>
                  </Grid>
                </Grid>
              </Paper>

              {/* Material Requirements Table */}
              <Paper>
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Material</TableCell>
                        <TableCell align="right">Required</TableCell>
                        <TableCell align="right">Available</TableCell>
                        <TableCell align="right">On Order</TableCell>
                        <TableCell align="right">Net Requirement</TableCell>
                        <TableCell align="right">Planned Order</TableCell>
                        <TableCell>Order Date</TableCell>
                        <TableCell>Required Date</TableCell>
                        <TableCell align="right">Cost</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {mrpPlan.requirements.map((req) => (
                        <TableRow
                          key={req.product_id}
                          sx={{
                            backgroundColor:
                              req.net_requirement > 0 ? 'rgba(255, 0, 0, 0.05)' : 'inherit',
                          }}
                        >
                          <TableCell>{req.product_name}</TableCell>
                          <TableCell align="right">{req.required_quantity.toFixed(2)}</TableCell>
                          <TableCell align="right">{req.available_quantity.toFixed(2)}</TableCell>
                          <TableCell align="right">{req.on_order_quantity.toFixed(2)}</TableCell>
                          <TableCell align="right">
                            <Typography
                              color={req.net_requirement > 0 ? 'error' : 'text.primary'}
                              fontWeight={req.net_requirement > 0 ? 'bold' : 'normal'}
                            >
                              {req.net_requirement.toFixed(2)}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            {req.planned_order_quantity.toFixed(2)}
                          </TableCell>
                          <TableCell>
                            {new Date(req.order_date).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            {new Date(req.required_date).toLocaleDateString()}
                          </TableCell>
                          <TableCell align="right">₹{req.total_cost.toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>

              {/* Purchase Requisitions */}
              {mrpPlan.purchase_requisitions.length > 0 && (
                <Paper sx={{ p: 3, mt: 3 }}>
                  <Typography variant="h6" gutterBottom>
                    Suggested Purchase Requisitions
                  </Typography>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Material</TableCell>
                          <TableCell align="right">Quantity</TableCell>
                          <TableCell>Required Date</TableCell>
                          <TableCell>Action</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {mrpPlan.purchase_requisitions.map((req, idx) => (
                          <TableRow key={idx}>
                            <TableCell>{req.product_name}</TableCell>
                            <TableCell align="right">{req.quantity.toFixed(2)}</TableCell>
                            <TableCell>
                              {new Date(req.required_date).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <Button size="small" variant="outlined">
                                Create PO
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Paper>
              )}
            </>
          )}
        </TabPanel>

        {/* Production Schedule Tab */}
        <TabPanel value={tabValue} index={2}>
          {!scheduleData || scheduleData.tasks.length === 0 ? (
            <Alert severity="info">
              No production orders scheduled in the planning horizon.
            </Alert>
          ) : (
            <Paper>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Work Order</TableCell>
                      <TableCell>Priority</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Resource</TableCell>
                      <TableCell>Start Date</TableCell>
                      <TableCell>End Date</TableCell>
                      <TableCell>Progress</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {scheduleData.tasks.map((task) => (
                      <TableRow key={task.id}>
                        <TableCell>{task.name}</TableCell>
                        <TableCell>
                          <Chip
                            label={task.priority}
                            size="small"
                            color={getPriorityColor(task.priority)}
                          />
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={task.status}
                            size="small"
                            color={getStatusColor(task.status)}
                          />
                        </TableCell>
                        <TableCell>{task.resource}</TableCell>
                        <TableCell>{task.start.toLocaleDateString()}</TableCell>
                        <TableCell>{task.end.toLocaleDateString()}</TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <LinearProgress
                              variant="determinate"
                              value={task.progress}
                              sx={{ flexGrow: 1, height: 8, borderRadius: 4 }}
                            />
                            <Typography variant="body2">{Math.round(task.progress)}%</Typography>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>

              {/* Gantt Chart Placeholder */}
              <Box sx={{ p: 3, textAlign: 'center', bgcolor: 'grey.50' }}>
                <Typography variant="body2" color="text.secondary">
                  Gantt Chart Visualization
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  (Visual timeline would be rendered here with a charting library)
                </Typography>
              </Box>
            </Paper>
          )}
        </TabPanel>

        {/* What-If Analysis Dialog */}
        <Dialog
          open={whatIfDialogOpen}
          onClose={() => setWhatIfDialogOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>What-If Analysis</DialogTitle>
          <DialogContent>
            <Alert severity="info" sx={{ mb: 2 }}>
              What-if analysis allows you to simulate changes to your production plan and see the
              impact on capacity, materials, and costs before making actual changes.
            </Alert>
            <Typography variant="body2" color="text.secondary">
              This feature is under development. Future capabilities will include:
            </Typography>
            <Box component="ul" sx={{ mt: 1 }}>
              <li>Add or remove production orders</li>
              <li>Change order quantities and dates</li>
              <li>Add or remove resources</li>
              <li>View impact on capacity utilization</li>
              <li>View impact on material requirements</li>
              <li>Compare multiple scenarios</li>
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setWhatIfDialogOpen(false)}>Close</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Container>
  );
}
