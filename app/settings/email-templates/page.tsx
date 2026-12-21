// @ts-nocheck
'use client';

/**
 * Email Template Management Page
 * 
 * Admin interface for managing email templates with merge fields, preview, and versioning
 * Requirements: 15.6
 */

import React, { useState, useEffect } from 'react';
import {
  Container,
  Paper,
  Typography,
  Box,
  Button,
  Alert,
  CircularProgress,
  Grid,
  Card,
  CardContent,
  CardActions,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  IconButton,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
  Divider,
  List,
  ListItem,
  ListItemText,
  Tooltip,
  Menu,
} from '@mui/material';
import {
  Add,
  Edit,
  Delete,
  ContentCopy,
  Visibility,
  History,
  Code,
  Save,
  Close,
  MoreVert,
  Email,
  Send,
} from '@mui/icons-material';
import {
  emailTemplateService,
  EmailTemplate,
  EmailTemplateVersion,
  EmailTemplateCategory,
  MergeField,
} from '@/lib/services/email-templates';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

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
      id={`template-tabpanel-${index}`}
      aria-labelledby={`template-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function EmailTemplatesPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [tabValue, setTabValue] = useState(0);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [categories, setCategories] = useState<EmailTemplateCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dialog states
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);

  // Selected items
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplate | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<Partial<EmailTemplate>>({});
  const [previewHtml, setPreviewHtml] = useState('');
  const [versions, setVersions] = useState<EmailTemplateVersion[]>([]);
  const [testData, setTestData] = useState<Record<string, string>>({});

  // Menu
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [menuTemplate, setMenuTemplate] = useState<EmailTemplate | null>(null);

  useEffect(() => {
    if (sellerId) {
      loadData();
    }
  }, [sellerId, selectedCategory]);

  const loadData = async () => {
    if (!sellerId) return;

    setLoading(true);
    try {
      const [templatesData, categoriesData] = await Promise.all([
        emailTemplateService.getTemplates(sellerId, {
          category: selectedCategory !== 'all' ? selectedCategory : undefined,
          active_only: false,
        }),
        emailTemplateService.getCategories(sellerId),
      ]);

      setTemplates(templatesData);
      setCategories(categoriesData);
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Failed to load email templates');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTemplate = () => {
    setEditingTemplate({
      company_id: sellerId,
      template_code: '',
      template_name: '',
      category: selectedCategory !== 'all' ? selectedCategory : undefined,
      subject: '',
      body_html: '',
      body_text: '',
      variables: [],
      merge_fields: [],
      is_active: true,
      version: 1,
    });
    setEditorOpen(true);
  };

  const handleEditTemplate = (template: EmailTemplate) => {
    setEditingTemplate(template);
    setEditorOpen(true);
  };

  const handleSaveTemplate = async () => {
    if (!editingTemplate.template_code || !editingTemplate.template_name) {
      setError('Template code and name are required');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      if (editingTemplate.id) {
        await emailTemplateService.updateTemplate(editingTemplate.id, {
          template_name: editingTemplate.template_name,
          category: editingTemplate.category,
          description: editingTemplate.description,
          subject: editingTemplate.subject,
          body_html: editingTemplate.body_html,
          body_text: editingTemplate.body_text,
          variables: editingTemplate.variables,
          merge_fields: editingTemplate.merge_fields,
          is_active: editingTemplate.is_active,
          updated_by: user?.id,
        });
      } else {
        await emailTemplateService.createTemplate({
          company_id: user!.company_id!,
          template_code: editingTemplate.template_code!,
          template_name: editingTemplate.template_name!,
          category: editingTemplate.category,
          description: editingTemplate.description,
          subject: editingTemplate.subject!,
          body_html: editingTemplate.body_html!,
          body_text: editingTemplate.body_text,
          variables: editingTemplate.variables,
          merge_fields: editingTemplate.merge_fields,
          is_active: editingTemplate.is_active,
          created_by: user?.id,
        });
      }

      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      setEditorOpen(false);
      setEditingTemplate({});
      await loadData();
    } catch (err) {
      console.error('Error saving template:', err);
      setError(err instanceof Error ? err.message : 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm('Are you sure you want to delete this template?')) return;
    try {
      await emailTemplateService.deleteTemplate(templateId);
      await loadData();
    } catch (err) {
      console.error('Error deleting template:', err);
      setError('Failed to delete template');
    }
  };

  const handleDuplicateTemplate = async (template: EmailTemplate) => {
    const newCode = `${template.template_code}_copy`;
    const newName = `${template.template_name} (Copy)`;
    
    try {
      await emailTemplateService.duplicateTemplate(
        template.id,
        newCode,
        newName,
        user?.id
      );
      await loadData();
    } catch (err) {
      console.error('Error duplicating template:', err);
      setError('Failed to duplicate template');
    }
  };

  const handlePreviewTemplate = async (template: EmailTemplate) => {
    try {
      const preview = await emailTemplateService.previewTemplate(template.id);
      setPreviewHtml(preview.body_html);
      setSelectedTemplate(template);
      setPreviewOpen(true);
    } catch (err) {
      console.error('Error previewing template:', err);
      setError('Failed to preview template');
    }
  };

  const handleViewVersions = async (template: EmailTemplate) => {
    try {
      const templateVersions = await emailTemplateService.getTemplateVersions(template.id);
      setVersions(templateVersions);
      setSelectedTemplate(template);
      setVersionsOpen(true);
    } catch (err) {
      console.error('Error loading versions:', err);
      setError('Failed to load template versions');
    }
  };

  const handleRestoreVersion = async (versionNumber: number) => {
    if (!selectedTemplate) return;
    
    if (!confirm(`Restore version ${versionNumber}? This will create a new version.`)) return;
    
    try {
      await emailTemplateService.restoreVersion(
        selectedTemplate.id,
        versionNumber,
        user?.id
      );
      setVersionsOpen(false);
      await loadData();
    } catch (err) {
      console.error('Error restoring version:', err);
      setError('Failed to restore version');
    }
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, template: EmailTemplate) => {
    setMenuAnchor(event.currentTarget);
    setMenuTemplate(template);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
    setMenuTemplate(null);
  };

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1">
          Email Templates
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={handleCreateTemplate}
        >
          Create Template
        </Button>
      </Box>

      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Template saved successfully
        </Alert>
      )}

      <Paper sx={{ mb: 3 }}>
        <Box p={2}>
          <FormControl fullWidth>
            <InputLabel>Category</InputLabel>
            <Select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              label="Category"
            >
              <MenuItem value="all">All Categories</MenuItem>
              {categories.map((cat) => (
                <MenuItem key={cat.id} value={cat.code}>
                  {cat.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </Paper>

      <Grid container spacing={3}>
        {templates.map((template) => (
          <Grid item xs={12} md={6} lg={4} key={template.id}>
            <Card>
              <CardContent>
                <Box display="flex" justifyContent="space-between" alignItems="start" mb={2}>
                  <Box>
                    <Typography variant="h6" gutterBottom>
                      {template.template_name}
                    </Typography>
                    <Chip
                      label={template.category || 'Uncategorized'}
                      size="small"
                      sx={{ mr: 1 }}
                    />
                    {template.is_default && (
                      <Chip label="Default" size="small" color="primary" />
                    )}
                  </Box>
                  <IconButton
                    size="small"
                    onClick={(e) => handleMenuOpen(e, template)}
                  >
                    <MoreVert />
                  </IconButton>
                </Box>

                <Typography variant="body2" color="text.secondary" gutterBottom>
                  {template.description || 'No description'}
                </Typography>

                <Box mt={2}>
                  <Typography variant="caption" color="text.secondary">
                    Code: {template.template_code}
                  </Typography>
                  <br />
                  <Typography variant="caption" color="text.secondary">
                    Version: {template.version}
                  </Typography>
                  <br />
                  <Typography variant="caption" color="text.secondary">
                    Variables: {template.variables.length}
                  </Typography>
                </Box>

                <Box mt={2}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={template.is_active}
                        onChange={async (e) => {
                          try {
                            await emailTemplateService.updateTemplate(template.id, {
                              is_active: e.target.checked,
                              updated_by: user?.id,
                            });
                            await loadData();
                          } catch (err) {
                            setError('Failed to update template status');
                          }
                        }}
                        size="small"
                      />
                    }
                    label="Active"
                  />
                </Box>
              </CardContent>

              <CardActions>
                <Button
                  size="small"
                  startIcon={<Edit />}
                  onClick={() => handleEditTemplate(template)}
                >
                  Edit
                </Button>
                <Button
                  size="small"
                  startIcon={<Visibility />}
                  onClick={() => handlePreviewTemplate(template)}
                >
                  Preview
                </Button>
                <Button
                  size="small"
                  startIcon={<History />}
                  onClick={() => handleViewVersions(template)}
                >
                  Versions
                </Button>
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Context Menu */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleMenuClose}
      >
        <MenuItem
          onClick={() => {
            if (menuTemplate) handleEditTemplate(menuTemplate);
            handleMenuClose();
          }}
        >
          <Edit fontSize="small" sx={{ mr: 1 }} />
          Edit
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (menuTemplate) handleDuplicateTemplate(menuTemplate);
            handleMenuClose();
          }}
        >
          <ContentCopy fontSize="small" sx={{ mr: 1 }} />
          Duplicate
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (menuTemplate) handlePreviewTemplate(menuTemplate);
            handleMenuClose();
          }}
        >
          <Visibility fontSize="small" sx={{ mr: 1 }} />
          Preview
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (menuTemplate) handleViewVersions(menuTemplate);
            handleMenuClose();
          }}
        >
          <History fontSize="small" sx={{ mr: 1 }} />
          Versions
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={() => {
            if (menuTemplate && !menuTemplate.is_default) {
              handleDeleteTemplate(menuTemplate.id);
            }
            handleMenuClose();
          }}
          disabled={menuTemplate?.is_default}
        >
          <Delete fontSize="small" sx={{ mr: 1 }} />
          Delete
        </MenuItem>
      </Menu>

      {/* Editor Dialog */}
      <Dialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>
          {editingTemplate.id ? 'Edit Template' : 'Create Template'}
        </DialogTitle>
        <DialogContent>
          <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)}>
            <Tab label="Basic Info" />
            <Tab label="Content" />
            <Tab label="Variables" />
          </Tabs>

          <TabPanel value={tabValue} index={0}>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Template Code"
                  value={editingTemplate.template_code || ''}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, template_code: e.target.value })
                  }
                  disabled={!!editingTemplate.id}
                  required
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Template Name"
                  value={editingTemplate.template_name || ''}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, template_name: e.target.value })
                  }
                  required
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Category</InputLabel>
                  <Select
                    value={editingTemplate.category || ''}
                    onChange={(e) =>
                      setEditingTemplate({ ...editingTemplate, category: e.target.value })
                    }
                    label="Category"
                  >
                    {categories.map((cat) => (
                      <MenuItem key={cat.id} value={cat.code}>
                        {cat.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Description"
                  value={editingTemplate.description || ''}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, description: e.target.value })
                  }
                  multiline
                  rows={2}
                />
              </Grid>
            </Grid>
          </TabPanel>

          <TabPanel value={tabValue} index={1}>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Subject"
                  value={editingTemplate.subject || ''}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, subject: e.target.value })
                  }
                  required
                  helperText="Use {{variable_name}} for merge fields"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="HTML Body"
                  value={editingTemplate.body_html || ''}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, body_html: e.target.value })
                  }
                  multiline
                  rows={12}
                  required
                  helperText="Use {{variable_name}} for merge fields"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Plain Text Body (Optional)"
                  value={editingTemplate.body_text || ''}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, body_text: e.target.value })
                  }
                  multiline
                  rows={6}
                />
              </Grid>
            </Grid>
          </TabPanel>

          <TabPanel value={tabValue} index={2}>
            <Alert severity="info" sx={{ mb: 2 }}>
              Variables are automatically extracted from your template content. Variables should be
              wrapped in double curly braces: {`{{variable_name}}`}
            </Alert>
            {editingTemplate.variables && editingTemplate.variables.length > 0 ? (
              <List>
                {editingTemplate.variables.map((variable, index) => (
                  <ListItem key={index}>
                    <ListItemText
                      primary={variable}
                      secondary={`Use {{${variable}}} in your template`}
                    />
                    <Chip label={variable} size="small" icon={<Code />} />
                  </ListItem>
                ))}
              </List>
            ) : (
              <Typography color="text.secondary">
                No variables found. Add variables to your template content using {`{{variable_name}}`}
              </Typography>
            )}
          </TabPanel>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditorOpen(false)} startIcon={<Close />}>
            Cancel
          </Button>
          <Button
            onClick={handleSaveTemplate}
            variant="contained"
            startIcon={<Save />}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Template'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Template Preview: {selectedTemplate?.template_name}
        </DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            This is a preview with sample data. Actual emails will use real data.
          </Alert>
          <Paper variant="outlined" sx={{ p: 0, overflow: 'hidden' }}>
            {/*
              Rendered in a fully sandboxed iframe (no scripts, no same-origin, no forms)
              rather than injected into the app's DOM: the template HTML is user-authored,
              and dangerouslySetInnerHTML would run any script or event handler in it with
              the seller's session.
            */}
            <iframe
              title="Email template preview"
              sandbox=""
              srcDoc={previewHtml}
              style={{ width: '100%', minHeight: 480, border: 0, display: 'block', background: '#fff' }}
            />
          </Paper>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreviewOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Versions Dialog */}
      <Dialog
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Version History: {selectedTemplate?.template_name}
        </DialogTitle>
        <DialogContent>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Version</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Notes</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {versions.map((version) => (
                  <TableRow key={version.id}>
                    <TableCell>{version.version}</TableCell>
                    <TableCell>
                      {new Date(version.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell>{version.change_notes || '-'}</TableCell>
                    <TableCell>
                      <Tooltip title="Restore this version">
                        <IconButton
                          size="small"
                          onClick={() => handleRestoreVersion(version.version)}
                        >
                          <History />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setVersionsOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}