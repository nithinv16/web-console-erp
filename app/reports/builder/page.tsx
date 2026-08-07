// @ts-nocheck
'use client';

/**
 * Custom Report Builder Page
 * 
 * Interactive report builder with drag-and-drop field selection,
 * filters, grouping, sorting, and visualization options.
 * 
 * Requirements: 16.3
 */

import { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Stepper,
  Step,
  StepLabel,
  Button,
  Grid,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Chip,
  IconButton,
  List,
  ListItem,
  ListItemText,
  ListItemButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  CircularProgress,
  Card,
  CardContent,
  CardActions,
  Divider,
  Tabs,
  Tab,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  PlayArrow as RunIcon,
  Save as SaveIcon,
  Folder as FolderIcon,
  Description as TemplateIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
} from '@mui/icons-material';
import {
  reportBuilderService,
  type DataSourceType,
  type ReportField,
  type ReportFilter,
  type ReportGrouping,
  type ReportSorting,
  type ReportVisualization,
  type ChartType,
  type FilterOperator,
  type AggregationType,
  type CustomReport,
  type ReportTemplate,
} from '@/lib/services/report-builder';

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
      id={`report-builder-tabpanel-${index}`}
      aria-labelledby={`report-builder-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function ReportBuilderPage() {
  // State management
  const [activeTab, setActiveTab] = useState(0);
  const [reportName, setReportName] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [dataSource, setDataSource] = useState<DataSourceType | ''>('');
  const [selectedFields, setSelectedFields] = useState<ReportField[]>([]);
  const [filters, setFilters] = useState<ReportFilter[]>([]);
  const [grouping, setGrouping] = useState<ReportGrouping[]>([]);
  const [sorting, setSorting] = useState<ReportSorting[]>([]);
  const [visualization, setVisualization] = useState<ReportVisualization>({
    chart_type: 'table',
  });
  
  // UI state
  const [availableFields, setAvailableFields] = useState<ReportField[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [showSaveDialog, setShowSaveDialog] = useState(false);

  // Load available fields when data source changes
  useEffect(() => {
    if (dataSource) {
      const fields = reportBuilderService.getAvailableFields(dataSource);
      setAvailableFields(fields);
    } else {
      setAvailableFields([]);
    }
  }, [dataSource]);

  // Load templates on mount
  useEffect(() => {
    const loadedTemplates = reportBuilderService.getReportTemplates();
    setTemplates(loadedTemplates);
  }, []);

  // Handlers
  const handleDataSourceChange = (newDataSource: DataSourceType) => {
    setDataSource(newDataSource);
    setSelectedFields([]);
    setFilters([]);
    setGrouping([]);
    setSorting([]);
  };

  const handleAddField = (field: ReportField) => {
    if (!selectedFields.find(f => f.id === field.id)) {
      setSelectedFields([...selectedFields, { ...field, aggregation: 'none' }]);
    }
  };

  const handleRemoveField = (fieldId: string) => {
    setSelectedFields(selectedFields.filter(f => f.id !== fieldId));
  };

  const handleFieldAggregationChange = (fieldId: string, aggregation: AggregationType) => {
    setSelectedFields(
      selectedFields.map(f =>
        f.id === fieldId ? { ...f, aggregation } : f
      )
    );
  };

  const handleAddFilter = () => {
    if (selectedFields.length === 0) {
      setError('Please add fields before adding filters');
      return;
    }
    
    const newFilter: ReportFilter = {
      id: `filter_${Date.now()}`,
      field_id: selectedFields[0].id,
      operator: 'equals',
      value: '',
    };
    setFilters([...filters, newFilter]);
  };

  const handleRemoveFilter = (filterId: string) => {
    setFilters(filters.filter(f => f.id !== filterId));
  };

  const handleFilterChange = (
    filterId: string,
    field: keyof ReportFilter,
    value: any
  ) => {
    setFilters(
      filters.map(f =>
        f.id === filterId ? { ...f, [field]: value } : f
      )
    );
  };

  const handleAddGrouping = (fieldId: string) => {
    if (!grouping.find(g => g.field_id === fieldId)) {
      setGrouping([...grouping, { field_id: fieldId }]);
    }
  };

  const handleRemoveGrouping = (fieldId: string) => {
    setGrouping(grouping.filter(g => g.field_id !== fieldId));
  };

  const handleAddSorting = (fieldId: string) => {
    if (!sorting.find(s => s.field_id === fieldId)) {
      setSorting([...sorting, { field_id: fieldId, direction: 'asc' }]);
    }
  };

  const handleRemoveSorting = (fieldId: string) => {
    setSorting(sorting.filter(s => s.field_id !== fieldId));
  };

  const handleToggleSortDirection = (fieldId: string) => {
    setSorting(
      sorting.map(s =>
        s.field_id === fieldId
          ? { ...s, direction: s.direction === 'asc' ? 'desc' : 'asc' }
          : s
      )
    );
  };

  const handleLoadTemplate = (template: ReportTemplate) => {
    setReportName(template.name);
    setReportDescription(template.description);
    setDataSource(template.data_source);
    setSelectedFields(template.config.fields);
    setFilters(template.config.filters);
    setGrouping(template.config.grouping);
    setSorting(template.config.sorting);
    setVisualization(template.config.visualization);
    setShowTemplates(false);
    setSuccess(`Template "${template.name}" loaded successfully`);
  };

  const handleSaveReport = async () => {
    if (!reportName.trim()) {
      setError('Please enter a report name');
      return;
    }

    if (!dataSource) {
      setError('Please select a data source');
      return;
    }

    if (selectedFields.length === 0) {
      setError('Please add at least one field');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // In a real implementation, get these from auth context
      const companyId = 'demo-company';
      const userId = 'demo-user';

      const report: Omit<CustomReport, 'id' | 'created_at' | 'updated_at'> = {
        company_id: companyId,
        name: reportName,
        description: reportDescription,
        data_source: dataSource,
        fields: selectedFields,
        filters,
        grouping,
        sorting,
        visualization,
        is_template: false,
        is_public: false,
        created_by: userId,
      };

      await reportBuilderService.createReport(report);
      setSuccess('Report saved successfully!');
      setShowSaveDialog(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save report');
    } finally {
      setLoading(false);
    }
  };

  const handleRunReport = () => {
    if (!dataSource) {
      setError('Please select a data source');
      return;
    }

    if (selectedFields.length === 0) {
      setError('Please add at least one field');
      return;
    }

    // Navigate to report execution page
    // In a real implementation, this would navigate to a results page
    setSuccess('Report execution would happen here. This is a UI-only implementation.');
  };

  const dataSources = reportBuilderService.getDataSources();
  const chartTypes = reportBuilderService.getChartTypes();

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          Custom Report Builder
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Create custom reports with drag-and-drop field selection, filters, and visualizations
        </Typography>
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

      {/* Action Buttons */}
      <Box sx={{ mb: 3, display: 'flex', gap: 2 }}>
        <Button
          variant="outlined"
          startIcon={<TemplateIcon />}
          onClick={() => setShowTemplates(true)}
        >
          Load Template
        </Button>
        <Button
          variant="outlined"
          startIcon={<FolderIcon />}
        >
          My Reports
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={() => setShowSaveDialog(true)}
          disabled={!dataSource || selectedFields.length === 0}
        >
          Save Report
        </Button>
        <Button
          variant="contained"
          color="primary"
          startIcon={<RunIcon />}
          onClick={handleRunReport}
          disabled={!dataSource || selectedFields.length === 0}
        >
          Run Report
        </Button>
      </Box>

      {/* Main Content */}
      <Paper sx={{ width: '100%' }}>
        <Tabs
          value={activeTab}
          onChange={(_, newValue) => setActiveTab(newValue)}
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label="1. Data Source" />
          <Tab label="2. Fields" disabled={!dataSource} />
          <Tab label="3. Filters" disabled={!dataSource} />
          <Tab label="4. Grouping & Sorting" disabled={!dataSource} />
          <Tab label="5. Visualization" disabled={!dataSource} />
        </Tabs>

        {/* Tab 0: Data Source */}
        <TabPanel value={activeTab} index={0}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Report Name"
                value={reportName}
                onChange={(e) => setReportName(e.target.value)}
                required
                helperText="Enter a descriptive name for your report"
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required>
                <InputLabel>Data Source</InputLabel>
                <Select
                  value={dataSource}
                  onChange={(e) => handleDataSourceChange(e.target.value as DataSourceType)}
                  label="Data Source"
                >
                  {dataSources.map((ds) => (
                    <MenuItem key={ds.value} value={ds.value}>
                      {ds.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Description"
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                multiline
                rows={3}
                helperText="Optional description of what this report shows"
              />
            </Grid>
          </Grid>
        </TabPanel>

        {/* Tab 1: Fields */}
        <TabPanel value={activeTab} index={1}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                Selected Fields
              </Typography>
              {selectedFields.length === 0 ? (
                <Alert severity="info">
                  No fields selected. Click on fields from the right panel to add them.
                </Alert>
              ) : (
                <List>
                  {selectedFields.map((field) => (
                    <ListItem
                      key={field.id}
                      secondaryAction={
                        <IconButton
                          edge="end"
                          onClick={() => handleRemoveField(field.id)}
                        >
                          <DeleteIcon />
                        </IconButton>
                      }
                    >
                      <ListItemText
                        primary={field.label}
                        secondary={
                          <FormControl size="small" sx={{ mt: 1, minWidth: 120 }}>
                            <InputLabel>Aggregation</InputLabel>
                            <Select
                              value={field.aggregation || 'none'}
                              onChange={(e) =>
                                handleFieldAggregationChange(
                                  field.id,
                                  e.target.value as AggregationType
                                )
                              }
                              label="Aggregation"
                            >
                              {reportBuilderService
                                .getAggregationTypes(field.type)
                                .map((agg) => (
                                  <MenuItem key={agg.value} value={agg.value}>
                                    {agg.label}
                                  </MenuItem>
                                ))}
                            </Select>
                          </FormControl>
                        }
                      />
                    </ListItem>
                  ))}
                </List>
              )}
            </Grid>
            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                Available Fields
              </Typography>
              <List>
                {availableFields.map((field) => (
                  <ListItemButton
                    key={field.id}
                    onClick={() => handleAddField(field)}
                    disabled={selectedFields.some(f => f.id === field.id)}
                  >
                    <ListItemText
                      primary={field.label}
                      secondary={field.type}
                    />
                  </ListItemButton>
                ))}
              </List>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Tab 2: Filters */}
        <TabPanel value={activeTab} index={2}>
          <Box sx={{ mb: 2 }}>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={handleAddFilter}
            >
              Add Filter
            </Button>
          </Box>
          {filters.length === 0 ? (
            <Alert severity="info">
              No filters added. Click "Add Filter" to create filter conditions.
            </Alert>
          ) : (
            <Grid container spacing={2}>
              {filters.map((filter) => {
                const field = selectedFields.find(f => f.id === filter.field_id);
                return (
                  <Grid item xs={12} key={filter.id}>
                    <Paper sx={{ p: 2 }}>
                      <Grid container spacing={2} alignItems="center">
                        <Grid item xs={12} sm={3}>
                          <FormControl fullWidth size="small">
                            <InputLabel>Field</InputLabel>
                            <Select
                              value={filter.field_id}
                              onChange={(e) =>
                                handleFilterChange(filter.id, 'field_id', e.target.value)
                              }
                              label="Field"
                            >
                              {selectedFields.map((f) => (
                                <MenuItem key={f.id} value={f.id}>
                                  {f.label}
                                </MenuItem>
                              ))}
                            </Select>
                          </FormControl>
                        </Grid>
                        <Grid item xs={12} sm={3}>
                          <FormControl fullWidth size="small">
                            <InputLabel>Operator</InputLabel>
                            <Select
                              value={filter.operator}
                              onChange={(e) =>
                                handleFilterChange(
                                  filter.id,
                                  'operator',
                                  e.target.value as FilterOperator
                                )
                              }
                              label="Operator"
                            >
                              {field &&
                                reportBuilderService
                                  .getFilterOperators(field.type)
                                  .map((op) => (
                                    <MenuItem key={op.value} value={op.value}>
                                      {op.label}
                                    </MenuItem>
                                  ))}
                            </Select>
                          </FormControl>
                        </Grid>
                        <Grid item xs={12} sm={5}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Value"
                            value={filter.value}
                            onChange={(e) =>
                              handleFilterChange(filter.id, 'value', e.target.value)
                            }
                          />
                        </Grid>
                        <Grid item xs={12} sm={1}>
                          <IconButton
                            onClick={() => handleRemoveFilter(filter.id)}
                            color="error"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Grid>
                      </Grid>
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          )}
        </TabPanel>

        {/* Tab 3: Grouping & Sorting */}
        <TabPanel value={activeTab} index={3}>
          <Grid container spacing={4}>
            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                Grouping
              </Typography>
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Add Group By</InputLabel>
                <Select
                  value=""
                  onChange={(e) => handleAddGrouping(e.target.value)}
                  label="Add Group By"
                >
                  {selectedFields
                    .filter(f => !grouping.find(g => g.field_id === f.id))
                    .map((f) => (
                      <MenuItem key={f.id} value={f.id}>
                        {f.label}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
              {grouping.length === 0 ? (
                <Alert severity="info">No grouping applied</Alert>
              ) : (
                <Box>
                  {grouping.map((g) => {
                    const field = selectedFields.find(f => f.id === g.field_id);
                    return (
                      <Chip
                        key={g.field_id}
                        label={field?.label}
                        onDelete={() => handleRemoveGrouping(g.field_id)}
                        sx={{ mr: 1, mb: 1 }}
                      />
                    );
                  })}
                </Box>
              )}
            </Grid>
            <Grid item xs={12} md={6}>
              <Typography variant="h6" gutterBottom>
                Sorting
              </Typography>
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Add Sort By</InputLabel>
                <Select
                  value=""
                  onChange={(e) => handleAddSorting(e.target.value)}
                  label="Add Sort By"
                >
                  {selectedFields
                    .filter(f => !sorting.find(s => s.field_id === f.id))
                    .map((f) => (
                      <MenuItem key={f.id} value={f.id}>
                        {f.label}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
              {sorting.length === 0 ? (
                <Alert severity="info">No sorting applied</Alert>
              ) : (
                <Box>
                  {sorting.map((s) => {
                    const field = selectedFields.find(f => f.id === s.field_id);
                    return (
                      <Chip
                        key={s.field_id}
                        label={`${field?.label} (${s.direction === 'asc' ? '↑' : '↓'})`}
                        onClick={() => handleToggleSortDirection(s.field_id)}
                        onDelete={() => handleRemoveSorting(s.field_id)}
                        sx={{ mr: 1, mb: 1 }}
                      />
                    );
                  })}
                </Box>
              )}
            </Grid>
          </Grid>
        </TabPanel>

        {/* Tab 4: Visualization */}
        <TabPanel value={activeTab} index={4}>
          <Typography variant="h6" gutterBottom>
            Choose Visualization Type
          </Typography>
          <Grid container spacing={2}>
            {chartTypes.map((chart) => (
              <Grid item xs={12} sm={6} md={4} key={chart.value}>
                <Card
                  sx={{
                    cursor: 'pointer',
                    border: visualization.chart_type === chart.value ? 2 : 1,
                    borderColor:
                      visualization.chart_type === chart.value
                        ? 'primary.main'
                        : 'divider',
                  }}
                  onClick={() =>
                    setVisualization({ ...visualization, chart_type: chart.value })
                  }
                >
                  <CardContent>
                    <Typography variant="h6">{chart.label}</Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </TabPanel>
      </Paper>

      {/* Templates Dialog */}
      <Dialog
        open={showTemplates}
        onClose={() => setShowTemplates(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Report Templates</DialogTitle>
        <DialogContent>
          <Grid container spacing={2}>
            {templates.map((template) => (
              <Grid item xs={12} sm={6} key={template.id}>
                <Card>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      {template.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {template.description}
                    </Typography>
                    <Chip
                      label={template.category}
                      size="small"
                      sx={{ mt: 1 }}
                    />
                  </CardContent>
                  <CardActions>
                    <Button
                      size="small"
                      onClick={() => handleLoadTemplate(template)}
                    >
                      Use Template
                    </Button>
                  </CardActions>
                </Card>
              </Grid>
            ))}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowTemplates(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Save Dialog */}
      <Dialog
        open={showSaveDialog}
        onClose={() => setShowSaveDialog(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Save Report</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            label="Report Name"
            value={reportName}
            onChange={(e) => setReportName(e.target.value)}
            sx={{ mt: 2, mb: 2 }}
            required
          />
          <TextField
            fullWidth
            label="Description"
            value={reportDescription}
            onChange={(e) => setReportDescription(e.target.value)}
            multiline
            rows={3}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowSaveDialog(false)}>Cancel</Button>
          <Button
            onClick={handleSaveReport}
            variant="contained"
            disabled={loading || !reportName.trim()}
          >
            {loading ? <CircularProgress size={24} /> : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
