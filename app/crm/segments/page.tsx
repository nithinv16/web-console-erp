'use client';

/**
 * Customer Segmentation Page
 * 
 * Displays customer segments including RFM analysis, custom segments,
 * and targeted marketing campaigns.
 * 
 * Requirements: 7.7 - Customer segmentation by revenue, region, and product preferences
 * Task 52: Customer Segmentation
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Grid,
  Button,
  Card,
  CardContent,
  CardActions,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
  Tooltip,
} from '@mui/material';
import {
  Add as AddIcon,
  Refresh as RefreshIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Campaign as CampaignIcon,
  People as PeopleIcon,
  TrendingUp as TrendingUpIcon,
  AttachMoney as MoneyIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import {
  customerSegmentationService,
  CustomerSegment,
  RFMAnalysis,
  MarketingCampaign,
  SegmentCriteria,
} from '@/lib/services/customer-segmentation';
import { formatCurrency } from '@/lib/utils/formatting';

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
      id={`segmentation-tabpanel-${index}`}
      aria-labelledby={`segmentation-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function CustomerSegmentationPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [segments, setSegments] = useState<CustomerSegment[]>([]);
  const [rfmAnalysis, setRfmAnalysis] = useState<RFMAnalysis[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [selectedSegment, setSelectedSegment] = useState<CustomerSegment | null>(null);
  const [openSegmentDialog, setOpenSegmentDialog] = useState(false);
  const [openCampaignDialog, setOpenCampaignDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Segment form state
  const [segmentForm, setSegmentForm] = useState({
    segment_name: '',
    description: '',
    min_revenue: '',
    max_revenue: '',
    min_orders: '',
    max_orders: '',
    max_days_since_order: '',
    territories: [] as string[],
    customer_types: [] as string[],
  });

  // Campaign form state
  const [campaignForm, setCampaignForm] = useState({
    campaign_name: '',
    campaign_type: 'email' as 'email' | 'sms' | 'notification' | 'discount',
    description: '',
    target_segment_ids: [] as string[],
    subject: '',
    message: '',
    discount_type: '' as 'percentage' | 'fixed' | 'free_shipping' | '',
    discount_value: '',
    offer_code: '',
  });

  useEffect(() => {
    if (sellerId) {
      loadData();
    }
  }, [sellerId]);

  const loadData = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      setError(null);

      const [segmentsData, campaignsData] = await Promise.all([
        customerSegmentationService.getSegments(sellerId),
        customerSegmentationService.getCampaigns(sellerId),
      ]);

      setSegments(segmentsData);
      setCampaigns(campaignsData);
    } catch (err: any) {
      console.error('Error loading data:', err);
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleCalculateRFM = async () => {
    if (!sellerId || !user?.id) return;

    try {
      setLoading(true);
      setError(null);

      // Calculate RFM scores
      const analysis = await customerSegmentationService.calculateRFMScores(sellerId);
      setRfmAnalysis(analysis);

      // Sync RFM segments
      await customerSegmentationService.syncRFMSegments(sellerId, user.id);

      setSuccess('RFM analysis completed successfully');
      await loadData();
    } catch (err: any) {
      console.error('Error calculating RFM:', err);
      setError(err.message || 'Failed to calculate RFM scores');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSegment = async () => {
    if (!sellerId || !user?.id) return;

    try {
      setError(null);

      const criteria: SegmentCriteria = {};
      
      if (segmentForm.min_revenue) criteria.min_revenue = parseFloat(segmentForm.min_revenue);
      if (segmentForm.max_revenue) criteria.max_revenue = parseFloat(segmentForm.max_revenue);
      if (segmentForm.min_orders) criteria.min_orders = parseInt(segmentForm.min_orders);
      if (segmentForm.max_orders) criteria.max_orders = parseInt(segmentForm.max_orders);
      if (segmentForm.max_days_since_order) criteria.max_days_since_order = parseInt(segmentForm.max_days_since_order);
      if (segmentForm.territories.length > 0) criteria.territories = segmentForm.territories;
      if (segmentForm.customer_types.length > 0) criteria.customer_types = segmentForm.customer_types;

      await customerSegmentationService.createCustomSegment(
        sellerId,
        user.id,
        {
          segment_name: segmentForm.segment_name,
          description: segmentForm.description,
          criteria,
        }
      );

      setSuccess('Segment created successfully');
      setOpenSegmentDialog(false);
      resetSegmentForm();
      await loadData();
    } catch (err: any) {
      console.error('Error creating segment:', err);
      setError(err.message || 'Failed to create segment');
    }
  };

  const handleDeleteSegment = async (id: string) => {
    if (!confirm('Are you sure you want to delete this segment?')) return;

    try {
      setError(null);
      await customerSegmentationService.deleteSegment(id);
      setSuccess('Segment deleted successfully');
      await loadData();
    } catch (err: any) {
      console.error('Error deleting segment:', err);
      setError(err.message || 'Failed to delete segment');
    }
  };

  const handleCreateCampaign = async () => {
    if (!sellerId || !user?.id) return;

    try {
      setError(null);

      const campaignData: any = {
        campaign_name: campaignForm.campaign_name,
        campaign_type: campaignForm.campaign_type,
        description: campaignForm.description,
        target_segment_ids: campaignForm.target_segment_ids,
        subject: campaignForm.subject,
        message: campaignForm.message,
        status: 'draft' as const,
      };

      if (campaignForm.discount_type) {
        campaignData.discount_type = campaignForm.discount_type;
        campaignData.discount_value = parseFloat(campaignForm.discount_value);
        campaignData.offer_code = campaignForm.offer_code;
      }

      await customerSegmentationService.createCampaign(
        sellerId,
        user.id,
        campaignData
      );

      setSuccess('Campaign created successfully');
      setOpenCampaignDialog(false);
      resetCampaignForm();
      await loadData();
    } catch (err: any) {
      console.error('Error creating campaign:', err);
      setError(err.message || 'Failed to create campaign');
    }
  };

  const handleLaunchCampaign = async (campaignId: string) => {
    if (!confirm('Are you sure you want to launch this campaign?')) return;

    try {
      setError(null);
      await customerSegmentationService.launchCampaign(campaignId);
      setSuccess('Campaign launched successfully');
      await loadData();
    } catch (err: any) {
      console.error('Error launching campaign:', err);
      setError(err.message || 'Failed to launch campaign');
    }
  };

  const resetSegmentForm = () => {
    setSegmentForm({
      segment_name: '',
      description: '',
      min_revenue: '',
      max_revenue: '',
      min_orders: '',
      max_orders: '',
      max_days_since_order: '',
      territories: [],
      customer_types: [],
    });
  };

  const resetCampaignForm = () => {
    setCampaignForm({
      campaign_name: '',
      campaign_type: 'email',
      description: '',
      target_segment_ids: [],
      subject: '',
      message: '',
      discount_type: '',
      discount_value: '',
      offer_code: '',
    });
  };

  const getSegmentTypeColor = (type: string) => {
    const colors: Record<string, 'primary' | 'secondary' | 'success' | 'warning' | 'info'> = {
      rfm: 'primary',
      custom: 'secondary',
      revenue: 'success',
      region: 'warning',
      product: 'info',
    };
    return colors[type] || 'default';
  };

  const getCampaignStatusColor = (status: string) => {
    const colors: Record<string, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'error'> = {
      draft: 'default',
      scheduled: 'primary',
      active: 'success',
      completed: 'secondary',
      cancelled: 'error',
    };
    return colors[status] || 'default';
  };

  if (loading && segments.length === 0) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1">
          Customer Segmentation
        </Typography>
        <Box>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={handleCalculateRFM}
            disabled={loading}
            sx={{ mr: 1 }}
          >
            Calculate RFM
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setOpenSegmentDialog(true)}
          >
            Create Segment
          </Button>
        </Box>
      </Box>

      {/* Alerts */}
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

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={(e, v) => setTabValue(v)}>
          <Tab label="Segments" />
          <Tab label="RFM Analysis" />
          <Tab label="Campaigns" />
        </Tabs>
      </Paper>

      {/* Segments Tab */}
      <TabPanel value={tabValue} index={0}>
        <Grid container spacing={3}>
          {segments.map((segment) => (
            <Grid item xs={12} sm={6} md={4} key={segment.id}>
              <Card>
                <CardContent>
                  <Box display="flex" justifyContent="space-between" alignItems="start" mb={2}>
                    <Typography variant="h6" component="div">
                      {segment.segment_name}
                    </Typography>
                    <Chip
                      label={segment.segment_type}
                      color={getSegmentTypeColor(segment.segment_type)}
                      size="small"
                    />
                  </Box>
                  
                  {segment.description && (
                    <Typography variant="body2" color="text.secondary" mb={2}>
                      {segment.description}
                    </Typography>
                  )}

                  <Box display="flex" alignItems="center" mb={1}>
                    <PeopleIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />
                    <Typography variant="body2">
                      {segment.customer_count} customers
                    </Typography>
                  </Box>

                  <Box display="flex" alignItems="center" mb={1}>
                    <MoneyIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />
                    <Typography variant="body2">
                      {formatCurrency(segment.total_revenue)} total revenue
                    </Typography>
                  </Box>

                  <Box display="flex" alignItems="center">
                    <TrendingUpIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />
                    <Typography variant="body2">
                      {formatCurrency(segment.average_order_value)} avg order
                    </Typography>
                  </Box>
                </CardContent>
                <CardActions>
                  <Button
                    size="small"
                    startIcon={<CampaignIcon />}
                    onClick={() => {
                      setCampaignForm(prev => ({
                        ...prev,
                        target_segment_ids: [segment.id],
                      }));
                      setOpenCampaignDialog(true);
                    }}
                  >
                    Create Campaign
                  </Button>
                  {!segment.is_system_segment && (
                    <>
                      <IconButton
                        size="small"
                        onClick={() => {
                          setSelectedSegment(segment);
                          setOpenSegmentDialog(true);
                        }}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => handleDeleteSegment(segment.id)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </>
                  )}
                </CardActions>
              </Card>
            </Grid>
          ))}
        </Grid>
      </TabPanel>

      {/* RFM Analysis Tab */}
      <TabPanel value={tabValue} index={1}>
        {rfmAnalysis.length === 0 ? (
          <Paper sx={{ p: 4, textAlign: 'center' }}>
            <Typography variant="h6" gutterBottom>
              No RFM Analysis Available
            </Typography>
            <Typography variant="body2" color="text.secondary" mb={2}>
              Click &quot;Calculate RFM&quot; to analyze your customers
            </Typography>
            <Button
              variant="contained"
              startIcon={<RefreshIcon />}
              onClick={handleCalculateRFM}
              disabled={loading}
            >
              Calculate RFM
            </Button>
          </Paper>
        ) : (
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Customer</TableCell>
                  <TableCell>Segment</TableCell>
                  <TableCell align="center">R</TableCell>
                  <TableCell align="center">F</TableCell>
                  <TableCell align="center">M</TableCell>
                  <TableCell align="center">RFM Score</TableCell>
                  <TableCell align="right">Total Orders</TableCell>
                  <TableCell align="right">Total Revenue</TableCell>
                  <TableCell align="right">Avg Order Value</TableCell>
                  <TableCell align="right">Days Since Last Order</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rfmAnalysis.slice(0, 100).map((analysis) => (
                  <TableRow key={analysis.customer_id}>
                    <TableCell>{analysis.customer_name}</TableCell>
                    <TableCell>
                      <Chip label={analysis.segment_label} size="small" />
                    </TableCell>
                    <TableCell align="center">
                      <Chip label={analysis.recency_score} size="small" color="primary" />
                    </TableCell>
                    <TableCell align="center">
                      <Chip label={analysis.frequency_score} size="small" color="secondary" />
                    </TableCell>
                    <TableCell align="center">
                      <Chip label={analysis.monetary_score} size="small" color="success" />
                    </TableCell>
                    <TableCell align="center">
                      <strong>{analysis.rfm_score}</strong>
                    </TableCell>
                    <TableCell align="right">{analysis.total_orders}</TableCell>
                    <TableCell align="right">{formatCurrency(analysis.total_revenue)}</TableCell>
                    <TableCell align="right">{formatCurrency(analysis.average_order_value)}</TableCell>
                    <TableCell align="right">{analysis.days_since_last_order}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </TabPanel>

      {/* Campaigns Tab */}
      <TabPanel value={tabValue} index={2}>
        <Box mb={2}>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setOpenCampaignDialog(true)}
          >
            Create Campaign
          </Button>
        </Box>

        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Campaign Name</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Target Customers</TableCell>
                <TableCell align="right">Sent</TableCell>
                <TableCell align="right">Opened</TableCell>
                <TableCell align="right">Converted</TableCell>
                <TableCell align="right">Revenue</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {campaigns.map((campaign) => (
                <TableRow key={campaign.id}>
                  <TableCell>{campaign.campaign_name}</TableCell>
                  <TableCell>
                    <Chip label={campaign.campaign_type} size="small" />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={campaign.status}
                      size="small"
                      color={getCampaignStatusColor(campaign.status)}
                    />
                  </TableCell>
                  <TableCell align="right">{campaign.target_customer_count}</TableCell>
                  <TableCell align="right">{campaign.sent_count}</TableCell>
                  <TableCell align="right">{campaign.opened_count}</TableCell>
                  <TableCell align="right">{campaign.converted_count}</TableCell>
                  <TableCell align="right">{formatCurrency(campaign.revenue_generated)}</TableCell>
                  <TableCell>
                    {campaign.status === 'draft' && (
                      <Button
                        size="small"
                        variant="contained"
                        onClick={() => handleLaunchCampaign(campaign.id)}
                      >
                        Launch
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>

      {/* Create/Edit Segment Dialog */}
      <Dialog
        open={openSegmentDialog}
        onClose={() => {
          setOpenSegmentDialog(false);
          setSelectedSegment(null);
          resetSegmentForm();
        }}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          {selectedSegment ? 'Edit Segment' : 'Create Custom Segment'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <TextField
              fullWidth
              label="Segment Name"
              value={segmentForm.segment_name}
              onChange={(e) => setSegmentForm(prev => ({ ...prev, segment_name: e.target.value }))}
              margin="normal"
              required
            />

            <TextField
              fullWidth
              label="Description"
              value={segmentForm.description}
              onChange={(e) => setSegmentForm(prev => ({ ...prev, description: e.target.value }))}
              margin="normal"
              multiline
              rows={2}
            />

            <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
              Revenue Criteria
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Minimum Revenue"
                  type="number"
                  value={segmentForm.min_revenue}
                  onChange={(e) => setSegmentForm(prev => ({ ...prev, min_revenue: e.target.value }))}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Maximum Revenue"
                  type="number"
                  value={segmentForm.max_revenue}
                  onChange={(e) => setSegmentForm(prev => ({ ...prev, max_revenue: e.target.value }))}
                />
              </Grid>
            </Grid>

            <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
              Order Criteria
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Minimum Orders"
                  type="number"
                  value={segmentForm.min_orders}
                  onChange={(e) => setSegmentForm(prev => ({ ...prev, min_orders: e.target.value }))}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Maximum Orders"
                  type="number"
                  value={segmentForm.max_orders}
                  onChange={(e) => setSegmentForm(prev => ({ ...prev, max_orders: e.target.value }))}
                />
              </Grid>
            </Grid>

            <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
              Recency Criteria
            </Typography>
            <TextField
              fullWidth
              label="Maximum Days Since Last Order"
              type="number"
              value={segmentForm.max_days_since_order}
              onChange={(e) => setSegmentForm(prev => ({ ...prev, max_days_since_order: e.target.value }))}
              helperText="Customers who ordered within this many days"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setOpenSegmentDialog(false);
            setSelectedSegment(null);
            resetSegmentForm();
          }}>
            Cancel
          </Button>
          <Button
            onClick={handleCreateSegment}
            variant="contained"
            disabled={!segmentForm.segment_name}
          >
            {selectedSegment ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Create Campaign Dialog */}
      <Dialog
        open={openCampaignDialog}
        onClose={() => {
          setOpenCampaignDialog(false);
          resetCampaignForm();
        }}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Create Marketing Campaign</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <TextField
              fullWidth
              label="Campaign Name"
              value={campaignForm.campaign_name}
              onChange={(e) => setCampaignForm(prev => ({ ...prev, campaign_name: e.target.value }))}
              margin="normal"
              required
            />

            <FormControl fullWidth margin="normal">
              <InputLabel>Campaign Type</InputLabel>
              <Select
                value={campaignForm.campaign_type}
                onChange={(e) => setCampaignForm(prev => ({ ...prev, campaign_type: e.target.value as any }))}
                label="Campaign Type"
              >
                <MenuItem value="email">Email</MenuItem>
                <MenuItem value="sms">SMS</MenuItem>
                <MenuItem value="notification">In-App Notification</MenuItem>
                <MenuItem value="discount">Discount Offer</MenuItem>
              </Select>
            </FormControl>

            <FormControl fullWidth margin="normal">
              <InputLabel>Target Segments</InputLabel>
              <Select
                multiple
                value={campaignForm.target_segment_ids}
                onChange={(e) => setCampaignForm(prev => ({ ...prev, target_segment_ids: e.target.value as string[] }))}
                label="Target Segments"
              >
                {segments.map((segment) => (
                  <MenuItem key={segment.id} value={segment.id}>
                    {segment.segment_name} ({segment.customer_count} customers)
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              fullWidth
              label="Subject"
              value={campaignForm.subject}
              onChange={(e) => setCampaignForm(prev => ({ ...prev, subject: e.target.value }))}
              margin="normal"
            />

            <TextField
              fullWidth
              label="Message"
              value={campaignForm.message}
              onChange={(e) => setCampaignForm(prev => ({ ...prev, message: e.target.value }))}
              margin="normal"
              multiline
              rows={4}
            />

            {campaignForm.campaign_type === 'discount' && (
              <>
                <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
                  Discount Details
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={6}>
                    <FormControl fullWidth>
                      <InputLabel>Discount Type</InputLabel>
                      <Select
                        value={campaignForm.discount_type}
                        onChange={(e) => setCampaignForm(prev => ({ ...prev, discount_type: e.target.value as any }))}
                        label="Discount Type"
                      >
                        <MenuItem value="percentage">Percentage</MenuItem>
                        <MenuItem value="fixed">Fixed Amount</MenuItem>
                        <MenuItem value="free_shipping">Free Shipping</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={6}>
                    <TextField
                      fullWidth
                      label="Discount Value"
                      type="number"
                      value={campaignForm.discount_value}
                      onChange={(e) => setCampaignForm(prev => ({ ...prev, discount_value: e.target.value }))}
                    />
                  </Grid>
                </Grid>
                <TextField
                  fullWidth
                  label="Offer Code"
                  value={campaignForm.offer_code}
                  onChange={(e) => setCampaignForm(prev => ({ ...prev, offer_code: e.target.value }))}
                  margin="normal"
                />
              </>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setOpenCampaignDialog(false);
            resetCampaignForm();
          }}>
            Cancel
          </Button>
          <Button
            onClick={handleCreateCampaign}
            variant="contained"
            disabled={!campaignForm.campaign_name || campaignForm.target_segment_ids.length === 0}
          >
            Create Campaign
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
