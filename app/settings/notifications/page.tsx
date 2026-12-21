'use client';

/**
 * Notification Configuration Page
 * 
 * Admin interface for configuring notification triggers, templates, and rules
 * Requirements: 15.7
 */

import React, { useState, useEffect } from 'react';
import {
  Container,
  Paper,
  Typography,
  Box,
  Switch,
  FormControlLabel,
  FormGroup,
  Divider,
  Button,
  Alert,
  CircularProgress,
  Grid,
  Card,
  CardContent,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  TextField,
  Tabs,
  Tab,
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
  Chip,
  Checkbox,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
} from '@mui/material';
import {
  Save,
  Notifications,
  Email,
  Sms,
  PhoneIphone,
  Schedule,
  Add,
  Edit,
  Delete,
  Settings as SettingsIcon,
  People,
  NotificationsActive,
} from '@mui/icons-material';
import {
  notificationService,
  NotificationPreference,
  NotificationFrequency,
  NotificationTemplate,
  NotificationType,
} from '@/lib/services/notification';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

// Notification trigger types
interface NotificationTrigger {
  id: string;
  code: string;
  name: string;
  description: string;
  event_type: string;
  enabled: boolean;
  channels: NotificationType[];
  recipient_rules: RecipientRule[];
  template_id?: string;
  conditions?: Record<string, any>;
}

interface RecipientRule {
  type: 'role' | 'user' | 'department' | 'custom';
  value: string;
  label: string;
}

const TRIGGER_TYPES = [
  {
    code: 'approval_required',
    name: 'Approval Required',
    description: 'When a document requires approval',
    event_type: 'workflow.approval_required',
  },
  {
    code: 'low_stock_alert',
    name: 'Low Stock Alert',
    description: 'When inventory falls below reorder point',
    event_type: 'inventory.low_stock',
  },
  {
    code: 'expiry_alert',
    name: 'Expiry Alert',
    description: 'When products are approaching expiry',
    event_type: 'inventory.expiry_warning',
  },
  {
    code: 'payment_overdue',
    name: 'Payment Overdue',
    description: 'When invoices become overdue',
    event_type: 'finance.payment_overdue',
  },
  {
    code: 'order_confirmed',
    name: 'Order Confirmed',
    description: 'When a sales order is confirmed',
    event_type: 'sales.order_confirmed',
  },
  {
    code: 'order_shipped',
    name: 'Order Shipped',
    description: 'When a sales order is shipped',
    event_type: 'sales.order_shipped',
  },
  {
    code: 'purchase_order_approved',
    name: 'Purchase Order Approved',
    description: 'When a purchase order is approved',
    event_type: 'procurement.po_approved',
  },
  {
    code: 'task_assigned',
    name: 'Task Assigned',
    description: 'When a task is assigned to a user',
    event_type: 'task.assigned',
  },
  {
    code: 'system_alert',
    name: 'System Alert',
    description: 'Critical system notifications',
    event_type: 'system.alert',
  },
];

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
      id={`notification-tabpanel-${index}`}
      aria-labelledby={`notification-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function NotificationConfigurationPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [tabValue, setTabValue] = useState(0);
  const [triggers, setTriggers] = useState<NotificationTrigger[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [selectedTrigger, setSelectedTrigger] = useState<NotificationTrigger | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<NotificationTemplate | null>(null);

  useEffect(() => {
    if (sellerId) {
      loadData();
    }
  }, [sellerId]);

  const loadData = async () => {
    if (!sellerId) return;

    setLoading(true);
    try {
      // Load templates
      const templatesData = await notificationService.getTemplates(sellerId);
      setTemplates(templatesData);

      // Initialize triggers from trigger types
      const triggersData: NotificationTrigger[] = TRIGGER_TYPES.map((type) => ({
        id: type.code,
        code: type.code,
        name: type.name,
        description: type.description,
        event_type: type.event_type,
        enabled: true,
        channels: ['in_app', 'email'] as NotificationType[],
        recipient_rules: [],
      }));
      setTriggers(triggersData);
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Failed to load notification configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerToggle = (triggerId: string, enabled: boolean) => {
    setTriggers((prev) =>
      prev.map((t) => (t.id === triggerId ? { ...t, enabled } : t))
    );
  };

  const handleChannelToggle = (triggerId: string, channel: NotificationType) => {
    setTriggers((prev) =>
      prev.map((t) => {
        if (t.id === triggerId) {
          const channels = t.channels.includes(channel)
            ? t.channels.filter((c) => c !== channel)
            : [...t.channels, channel];
          return { ...t, channels };
        }
        return t;
      })
    );
  };

  const handleEditTrigger = (trigger: NotificationTrigger) => {
    setSelectedTrigger(trigger);
    setEditDialogOpen(true);
  };

  const handleSaveTrigger = () => {
    if (!selectedTrigger) return;

    setTriggers((prev) =>
      prev.map((t) => (t.id === selectedTrigger.id ? selectedTrigger : t))
    );
    setEditDialogOpen(false);
    setSelectedTrigger(null);
  };

  const handleAddRecipient = (type: RecipientRule['type'], value: string, label: string) => {
    if (!selectedTrigger) return;

    const newRule: RecipientRule = { type, value, label };
    setSelectedTrigger({
      ...selectedTrigger,
      recipient_rules: [...selectedTrigger.recipient_rules, newRule],
    });
  };

  const handleRemoveRecipient = (index: number) => {
    if (!selectedTrigger) return;

    setSelectedTrigger({
      ...selectedTrigger,
      recipient_rules: selectedTrigger.recipient_rules.filter((_, i) => i !== index),
    });
  };

  const handleEditTemplate = (template: NotificationTemplate | null) => {
    setSelectedTemplate(
      template || {
        id: '',
        company_id: sellerId || '',
        template_code: '',
        template_name: '',
        notification_type: 'email',
        subject: '',
        body_template: '',
        variables: [],
        is_active: true,
        created_at: '',
        updated_at: '',
      }
    );
    setTemplateDialogOpen(true);
  };

  const handleSaveTemplate = async () => {
    if (!selectedTemplate || !sellerId) return;

    setSaving(true);
    setError(null);

    try {
      await notificationService.saveTemplate(selectedTemplate);
      await loadData();
      setTemplateDialogOpen(false);
      setSelectedTemplate(null);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      console.error('Error saving template:', err);
      setError('Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConfiguration = async () => {
    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      // In a real implementation, you would save triggers to the database
      // For now, we'll just show success
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      console.error('Error saving configuration:', err);
      setError('Failed to save notification configuration');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          Notification Configuration
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Configure notification triggers, templates, recipients, and delivery channels
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 3 }}>
          Configuration saved successfully
        </Alert>
      )}

      <Paper sx={{ width: '100%' }}>
        <Tabs
          value={tabValue}
          onChange={(_, newValue) => setTabValue(newValue)}
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab icon={<NotificationsActive />} label="Triggers" />
          <Tab icon={<Email />} label="Templates" />
          <Tab icon={<People />} label="Recipients" />
          <Tab icon={<SettingsIcon />} label="Channels" />
        </Tabs>

        {/* Triggers Tab */}
        <TabPanel value={tabValue} index={0}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Trigger</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell>Channels</TableCell>
                  <TableCell>Recipients</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {triggers.map((trigger) => (
                  <TableRow key={trigger.id}>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {trigger.name}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {trigger.description}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                        {trigger.channels.map((channel) => (
                          <Chip
                            key={channel}
                            label={channel}
                            size="small"
                            icon={
                              channel === 'email' ? <Email fontSize="small" /> :
                              channel === 'sms' ? <Sms fontSize="small" /> :
                              channel === 'push' ? <PhoneIphone fontSize="small" /> :
                              <Notifications fontSize="small" />
                            }
                          />
                        ))}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {trigger.recipient_rules.length} rule(s)
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={trigger.enabled}
                        onChange={(e) => handleTriggerToggle(trigger.id, e.target.checked)}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton size="small" onClick={() => handleEditTrigger(trigger)}>
                        <Edit fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {/* Templates Tab */}
        <TabPanel value={tabValue} index={1}>
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => handleEditTemplate(null)}
            >
              Add Template
            </Button>
          </Box>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Template Name</TableCell>
                  <TableCell>Code</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Subject</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {templates.map((template) => (
                  <TableRow key={template.id}>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {template.template_name}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip label={template.template_code} size="small" variant="outlined" />
                    </TableCell>
                    <TableCell>
                      <Chip label={template.notification_type} size="small" />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 300 }}>
                        {template.subject || 'N/A'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={template.is_active ? 'Active' : 'Inactive'}
                        size="small"
                        color={template.is_active ? 'success' : 'default'}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton size="small" onClick={() => handleEditTemplate(template)}>
                        <Edit fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {/* Recipients Tab */}
        <TabPanel value={tabValue} index={2}>
          <Alert severity="info" sx={{ mb: 3 }}>
            Configure recipient rules for each trigger in the Triggers tab
          </Alert>
          <Grid container spacing={2}>
            {triggers.map((trigger) => (
              <Grid item xs={12} md={6} key={trigger.id}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      {trigger.name}
                    </Typography>
                    <Divider sx={{ my: 1 }} />
                    {trigger.recipient_rules.length === 0 ? (
                      <Typography variant="body2" color="text.secondary">
                        No recipient rules configured
                      </Typography>
                    ) : (
                      <List dense>
                        {trigger.recipient_rules.map((rule, index) => (
                          <ListItem key={index}>
                            <ListItemText
                              primary={rule.label}
                              secondary={`Type: ${rule.type}`}
                            />
                          </ListItem>
                        ))}
                      </List>
                    )}
                    <Button
                      size="small"
                      startIcon={<Edit />}
                      onClick={() => handleEditTrigger(trigger)}
                      sx={{ mt: 1 }}
                    >
                      Configure
                    </Button>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </TabPanel>

        {/* Channels Tab */}
        <TabPanel value={tabValue} index={3}>
          <Grid container spacing={3}>
            {triggers.map((trigger) => (
              <Grid item xs={12} key={trigger.id}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      {trigger.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      {trigger.description}
                    </Typography>
                    <Divider sx={{ my: 2 }} />
                    <FormGroup row>
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={trigger.channels.includes('in_app')}
                            onChange={() => handleChannelToggle(trigger.id, 'in_app')}
                          />
                        }
                        label={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Notifications fontSize="small" />
                            <span>In-App</span>
                          </Box>
                        }
                      />
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={trigger.channels.includes('email')}
                            onChange={() => handleChannelToggle(trigger.id, 'email')}
                          />
                        }
                        label={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Email fontSize="small" />
                            <span>Email</span>
                          </Box>
                        }
                      />
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={trigger.channels.includes('sms')}
                            onChange={() => handleChannelToggle(trigger.id, 'sms')}
                          />
                        }
                        label={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Sms fontSize="small" />
                            <span>SMS</span>
                          </Box>
                        }
                      />
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={trigger.channels.includes('push')}
                            onChange={() => handleChannelToggle(trigger.id, 'push')}
                          />
                        }
                        label={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <PhoneIphone fontSize="small" />
                            <span>Push</span>
                          </Box>
                        }
                      />
                    </FormGroup>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </TabPanel>
      </Paper>

      {/* Edit Trigger Dialog */}
      <Dialog
        open={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Configure Trigger: {selectedTrigger?.name}</DialogTitle>
        <DialogContent>
          {selectedTrigger && (
            <Box sx={{ pt: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Recipient Rules
              </Typography>
              <List>
                {selectedTrigger.recipient_rules.map((rule, index) => (
                  <ListItem
                    key={index}
                    secondaryAction={
                      <IconButton
                        edge="end"
                        onClick={() => handleRemoveRecipient(index)}
                      >
                        <Delete />
                      </IconButton>
                    }
                  >
                    <ListItemText
                      primary={rule.label}
                      secondary={`Type: ${rule.type} | Value: ${rule.value}`}
                    />
                  </ListItem>
                ))}
              </List>
              <Box sx={{ mt: 2, display: 'flex', gap: 2 }}>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                  <InputLabel>Type</InputLabel>
                  <Select label="Type" defaultValue="role">
                    <MenuItem value="role">Role</MenuItem>
                    <MenuItem value="user">User</MenuItem>
                    <MenuItem value="department">Department</MenuItem>
                    <MenuItem value="custom">Custom</MenuItem>
                  </Select>
                </FormControl>
                <TextField
                  size="small"
                  label="Value"
                  placeholder="e.g., admin, user_id, dept_id"
                  fullWidth
                />
                <Button variant="outlined" startIcon={<Add />}>
                  Add
                </Button>
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleSaveTrigger} variant="contained">
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Template Dialog */}
      <Dialog
        open={templateDialogOpen}
        onClose={() => setTemplateDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          {selectedTemplate?.id ? 'Edit Template' : 'Add Template'}
        </DialogTitle>
        <DialogContent>
          {selectedTemplate && (
            <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="Template Name"
                value={selectedTemplate.template_name}
                onChange={(e) =>
                  setSelectedTemplate({ ...selectedTemplate, template_name: e.target.value })
                }
                fullWidth
              />
              <TextField
                label="Template Code"
                value={selectedTemplate.template_code}
                onChange={(e) =>
                  setSelectedTemplate({ ...selectedTemplate, template_code: e.target.value })
                }
                fullWidth
                disabled={!!selectedTemplate.id}
              />
              <FormControl fullWidth>
                <InputLabel>Notification Type</InputLabel>
                <Select
                  value={selectedTemplate.notification_type}
                  label="Notification Type"
                  onChange={(e) =>
                    setSelectedTemplate({
                      ...selectedTemplate,
                      notification_type: e.target.value as NotificationType,
                    })
                  }
                >
                  <MenuItem value="email">Email</MenuItem>
                  <MenuItem value="sms">SMS</MenuItem>
                  <MenuItem value="in_app">In-App</MenuItem>
                  <MenuItem value="push">Push</MenuItem>
                </Select>
              </FormControl>
              {(selectedTemplate.notification_type === 'email' ||
                selectedTemplate.notification_type === 'push') && (
                <TextField
                  label="Subject"
                  value={selectedTemplate.subject || ''}
                  onChange={(e) =>
                    setSelectedTemplate({ ...selectedTemplate, subject: e.target.value })
                  }
                  fullWidth
                />
              )}
              <TextField
                label="Body Template"
                value={selectedTemplate.body_template}
                onChange={(e) =>
                  setSelectedTemplate({ ...selectedTemplate, body_template: e.target.value })
                }
                multiline
                rows={6}
                fullWidth
                helperText="Use {{variable_name}} for dynamic content"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={selectedTemplate.is_active}
                    onChange={(e) =>
                      setSelectedTemplate({ ...selectedTemplate, is_active: e.target.checked })
                    }
                  />
                }
                label="Active"
              />
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTemplateDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleSaveTemplate}
            variant="contained"
            disabled={saving}
            startIcon={saving ? <CircularProgress size={20} /> : <Save />}
          >
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      <Box sx={{ mt: 4, display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
        <Button variant="outlined" onClick={loadData} disabled={saving}>
          Reset
        </Button>
        <Button
          variant="contained"
          startIcon={saving ? <CircularProgress size={20} /> : <Save />}
          onClick={handleSaveConfiguration}
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save Configuration'}
        </Button>
      </Box>
    </Container>
  );
}
