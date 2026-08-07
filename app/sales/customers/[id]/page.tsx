// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import {
  Container,
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  Button,
  Chip,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material';
import {
  Timeline,
  TimelineItem,
  TimelineSeparator,
  TimelineConnector,
  TimelineContent,
  TimelineDot,
  TimelineOppositeContent,
} from '@mui/lab';
import {
  ArrowBack as BackIcon,
  Phone as PhoneIcon,
  Email as EmailIcon,
  Event as EventIcon,
  Note as NoteIcon,
  ShoppingCart as OrderIcon,
  Payment as PaymentIcon,
  Support as SupportIcon,
  Description as DocumentIcon,
  Add as AddIcon,
} from '@mui/icons-material';
import { useRouter, useParams } from 'next/navigation';
import { Customer, CustomerInteraction, CustomerDocument, CustomerCreditStatus, customerService } from '@/lib/services/customer';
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
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function CustomerDetailPage() {
  const router = useRouter();
  const params = useParams();
  const customerId = params.id as string;

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [creditStatus, setCreditStatus] = useState<CustomerCreditStatus | null>(null);
  const [timeline, setTimeline] = useState<CustomerInteraction[]>([]);
  const [documents, setDocuments] = useState<CustomerDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tabValue, setTabValue] = useState(0);

  // Interaction dialog
  const [interactionDialogOpen, setInteractionDialogOpen] = useState(false);
  const [newInteraction, setNewInteraction] = useState({
    type: 'note' as 'call' | 'email' | 'meeting' | 'note',
    subject: '',
    description: '',
  });

  useEffect(() => {
    loadCustomerData();
  }, [customerId]);

  const loadCustomerData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [customerData, creditData, timelineData, documentsData] = await Promise.all([
        customerService.getCustomerById(customerId),
        customerService.getCustomerCreditStatus(customerId),
        customerService.getCustomerTimeline(customerId),
        customerService.getCustomerDocuments(customerId),
      ]);

      setCustomer(customerData);
      setCreditStatus(creditData);
      setTimeline(timelineData);
      setDocuments(documentsData);
    } catch (err) {
      console.error('Error loading customer data:', err);
      setError('Failed to load customer data');
    } finally {
      setLoading(false);
    }
  };

  const handleAddInteraction = async () => {
    try {
      await customerService.logInteraction(customerId, {
        interaction_type: newInteraction.type,
        subject: newInteraction.subject,
        description: newInteraction.description,
        interaction_date: new Date().toISOString(),
        created_by: 'current_user', // Should be actual user ID
      });

      setInteractionDialogOpen(false);
      setNewInteraction({ type: 'note', subject: '', description: '' });
      await loadCustomerData();
    } catch (err) {
      console.error('Error adding interaction:', err);
      alert('Failed to add interaction');
    }
  };

  const getInteractionIcon = (type: string) => {
    switch (type) {
      case 'call': return <PhoneIcon />;
      case 'email': return <EmailIcon />;
      case 'meeting': return <EventIcon />;
      case 'order': return <OrderIcon />;
      case 'payment': return <PaymentIcon />;
      case 'support': return <SupportIcon />;
      default: return <NoteIcon />;
    }
  };

  const getInteractionColor = (type: string): 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info' => {
    switch (type) {
      case 'call': return 'primary';
      case 'email': return 'info';
      case 'meeting': return 'secondary';
      case 'order': return 'success';
      case 'payment': return 'success';
      case 'support': return 'warning';
      default: return 'primary';
    }
  };

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (error || !customer) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Alert severity="error">{error || 'Customer not found'}</Alert>
        <Button startIcon={<BackIcon />} onClick={() => router.back()} sx={{ mt: 2 }}>
          Back
        </Button>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box mb={3}>
        <Button startIcon={<BackIcon />} onClick={() => router.back()}>
          Back to Customers
        </Button>
      </Box>

      {/* Customer Header */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={3}>
          <Grid item xs={12} md={8}>
            <Typography variant="h4" gutterBottom>
              {customer.name}
            </Typography>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              {customer.customer_code}
            </Typography>
            <Box display="flex" gap={1} mt={2}>
              <Chip
                label={customer.status}
                color={customer.status === 'active' ? 'success' : customer.status === 'inactive' ? 'default' : 'error'}
              />
              <Chip label={customer.customer_type || 'N/A'} variant="outlined" />
              {customer.territory && <Chip label={customer.territory} variant="outlined" />}
            </Box>
          </Grid>
          <Grid item xs={12} md={4}>
            <Box textAlign="right">
              <Typography variant="body2" color="text.secondary">
                Rating
              </Typography>
              <Typography variant="h5">
                {'⭐'.repeat(customer.rating || 0)} ({customer.rating}/5)
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {/* Credit Status Card */}
      {creditStatus && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            Credit Status
          </Typography>
          <Grid container spacing={3}>
            <Grid item xs={12} md={3}>
              <Card variant="outlined">
                <CardContent>
                  <Typography color="text.secondary" gutterBottom variant="body2">
                    Credit Limit
                  </Typography>
                  <Typography variant="h6">
                    {formatCurrency(creditStatus.credit_limit)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={3}>
              <Card variant="outlined">
                <CardContent>
                  <Typography color="text.secondary" gutterBottom variant="body2">
                    Credit Used
                  </Typography>
                  <Typography variant="h6">
                    {formatCurrency(creditStatus.credit_used)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={3}>
              <Card variant="outlined">
                <CardContent>
                  <Typography color="text.secondary" gutterBottom variant="body2">
                    Credit Available
                  </Typography>
                  <Typography variant="h6" color={creditStatus.credit_available < creditStatus.credit_limit * 0.1 ? 'error' : 'success'}>
                    {formatCurrency(creditStatus.credit_available)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={3}>
              <Card variant="outlined">
                <CardContent>
                  <Typography color="text.secondary" gutterBottom variant="body2">
                    Overdue Amount
                  </Typography>
                  <Typography variant="h6" color={creditStatus.overdue_amount > 0 ? 'error' : 'inherit'}>
                    {formatCurrency(creditStatus.overdue_amount)}
                  </Typography>
                  {creditStatus.overdue_invoices > 0 && (
                    <Typography variant="caption" color="error">
                      {creditStatus.overdue_invoices} overdue invoice(s)
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </Paper>
      )}

      {/* Tabs */}
      <Paper>
        <Tabs value={tabValue} onChange={(e, v) => setTabValue(v)}>
          <Tab label="Details" />
          <Tab label="Timeline" />
          <Tab label="Documents" />
        </Tabs>

        {/* Details Tab */}
        <TabPanel value={tabValue} index={0}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                Contact Information
              </Typography>
              <List>
                {customer.contact_person && (
                  <ListItem>
                    <ListItemText primary="Contact Person" secondary={customer.contact_person} />
                  </ListItem>
                )}
                {customer.email && (
                  <ListItem>
                    <ListItemIcon><EmailIcon /></ListItemIcon>
                    <ListItemText primary="Email" secondary={customer.email} />
                  </ListItem>
                )}
                {customer.phone && (
                  <ListItem>
                    <ListItemIcon><PhoneIcon /></ListItemIcon>
                    <ListItemText primary="Phone" secondary={customer.phone} />
                  </ListItem>
                )}
              </List>
            </Grid>

            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                Address
              </Typography>
              <Typography variant="body2">
                {customer.address?.street && <>{customer.address.street}<br /></>}
                {customer.address?.city && <>{customer.address.city}, </>}
                {customer.address?.state && <>{customer.address.state} </>}
                {customer.address?.postal_code && <>{customer.address.postal_code}<br /></>}
                {customer.address?.country && <>{customer.address.country}</>}
              </Typography>
            </Grid>

            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                Tax Information
              </Typography>
              <List>
                {customer.gst_number && (
                  <ListItem>
                    <ListItemText primary="GST Number" secondary={customer.gst_number} />
                  </ListItem>
                )}
                {customer.pan_number && (
                  <ListItem>
                    <ListItemText primary="PAN Number" secondary={customer.pan_number} />
                  </ListItem>
                )}
              </List>
            </Grid>

            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                Payment Terms
              </Typography>
              <List>
                <ListItem>
                  <ListItemText primary="Payment Terms" secondary={customer.payment_terms || 'Not specified'} />
                </ListItem>
                <ListItem>
                  <ListItemText primary="Credit Days" secondary={`${customer.credit_days || 0} days`} />
                </ListItem>
              </List>
            </Grid>

            {customer.notes && (
              <Grid item xs={12}>
                <Typography variant="h6" gutterBottom>
                  Notes
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {customer.notes}
                </Typography>
              </Grid>
            )}
          </Grid>
        </TabPanel>

        {/* Timeline Tab */}
        <TabPanel value={tabValue} index={1}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
            <Typography variant="h6">
              Interaction Timeline
            </Typography>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setInteractionDialogOpen(true)}
            >
              Add Interaction
            </Button>
          </Box>

          {timeline.length === 0 ? (
            <Typography variant="body2" color="text.secondary" textAlign="center">
              No interactions recorded
            </Typography>
          ) : (
            <Timeline>
              {timeline.map((interaction, index) => (
                <TimelineItem key={interaction.id}>
                  <TimelineOppositeContent color="text.secondary">
                    {formatDate(interaction.interaction_date)}
                  </TimelineOppositeContent>
                  <TimelineSeparator>
                    <TimelineDot color={getInteractionColor(interaction.interaction_type)}>
                      {getInteractionIcon(interaction.interaction_type)}
                    </TimelineDot>
                    {index < timeline.length - 1 && <TimelineConnector />}
                  </TimelineSeparator>
                  <TimelineContent>
                    <Typography variant="h6" component="span">
                      {interaction.subject}
                    </Typography>
                    {interaction.description && (
                      <Typography variant="body2" color="text.secondary">
                        {interaction.description}
                      </Typography>
                    )}
                  </TimelineContent>
                </TimelineItem>
              ))}
            </Timeline>
          )}
        </TabPanel>

        {/* Documents Tab */}
        <TabPanel value={tabValue} index={2}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
            <Typography variant="h6">
              Documents
            </Typography>
            <Button variant="contained" startIcon={<AddIcon />}>
              Upload Document
            </Button>
          </Box>

          {documents.length === 0 ? (
            <Typography variant="body2" color="text.secondary" textAlign="center">
              No documents uploaded
            </Typography>
          ) : (
            <List>
              {documents.map((doc) => (
                <ListItem key={doc.id}>
                  <ListItemIcon>
                    <DocumentIcon />
                  </ListItemIcon>
                  <ListItemText
                    primary={doc.document_name}
                    secondary={`${doc.document_type} • ${(doc.file_size / 1024).toFixed(2)} KB • ${formatDate(doc.uploaded_at)}`}
                  />
                </ListItem>
              ))}
            </List>
          )}
        </TabPanel>
      </Paper>

      {/* Add Interaction Dialog */}
      <Dialog open={interactionDialogOpen} onClose={() => setInteractionDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add Interaction</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <FormControl fullWidth>
                  <InputLabel>Type</InputLabel>
                  <Select
                    value={newInteraction.type}
                    label="Type"
                    onChange={(e) => setNewInteraction({ ...newInteraction, type: e.target.value as any })}
                  >
                    <MenuItem value="call">Phone Call</MenuItem>
                    <MenuItem value="email">Email</MenuItem>
                    <MenuItem value="meeting">Meeting</MenuItem>
                    <MenuItem value="note">Note</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Subject"
                  value={newInteraction.subject}
                  onChange={(e) => setNewInteraction({ ...newInteraction, subject: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  multiline
                  rows={4}
                  label="Description"
                  value={newInteraction.description}
                  onChange={(e) => setNewInteraction({ ...newInteraction, description: e.target.value })}
                />
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInteractionDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleAddInteraction} variant="contained">Add</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
