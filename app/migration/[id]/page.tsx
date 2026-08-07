// @ts-nocheck
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Box,
  Container,
  Typography,
  Button,
  Card,
  CardContent,
  Grid,
  Stepper,
  Step,
  StepLabel,
  LinearProgress,
  Chip,
  Alert,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
} from '@mui/material';
import {
  ArrowBack,
  CloudUpload,
  CheckCircle,
  Error as ErrorIcon,
  Warning as WarningIcon,
  Refresh,
  Download,
  PlayArrow,
  Stop,
  Delete,
  Visibility,
  Assessment,
  CloudDone,
} from '@mui/icons-material';

interface MigrationProject {
  id: string;
  name: string;
  source_system: string;
  status: string;
  total_records: number;
  processed_records: number;
  success_records: number;
  failed_records: number;
  warnings_count: number;
  created_at: string;
  started_at?: string;
  completed_at?: string;
  source_metadata?: any;
}

interface StagingData {
  id: string;
  entity_type: string;
  status: string;
  validation_errors: any[];
  warnings: any[];
  created_at: string;
}

interface ReconciliationData {
  recon_type: string;
  source_value: number;
  target_value: number;
  difference: number;
  difference_percentage: number;
  status: string;
}

const MIGRATION_STEPS = [
  { label: 'Upload Data', value: 'uploading' },
  { label: 'Staging', value: 'staging' },
  { label: 'Map Fields', value: 'mapping' },
  { label: 'Validate', value: 'validating' },
  { label: 'Sandbox Preview', value: 'sandbox' },
  { label: 'Load to Production', value: 'loading' },
];

export default function MigrationProjectPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [project, setProject] = useState<MigrationProject | null>(null);
  const [stagingData, setStagingData] = useState<StagingData[]>([]);
  const [reconciliation, setReconciliation] = useState<ReconciliationData[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(0);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<FileList | null>(null);

  useEffect(() => {
    loadProjectData();
  }, [projectId]);

  const loadProjectData = async () => {
    try {
      setLoading(true);
      const [projectRes, stagingRes, reconRes] = await Promise.all([
        fetch(`/api/migration/projects/${projectId}`),
        fetch(`/api/migration/projects/${projectId}/staging`),
        fetch(`/api/migration/projects/${projectId}/reconciliation`),
      ]);

      if (projectRes.ok) {
        const projectData = await projectRes.json();
        setProject(projectData);
      }

      if (stagingRes.ok) {
        const stagingData = await stagingRes.json();
        setStagingData(stagingData);
      }

      if (reconRes.ok) {
        const reconData = await reconRes.json();
        setReconciliation(reconData);
      }
    } catch (error) {
      console.error('Error loading project data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async () => {
    if (!selectedFiles || selectedFiles.length === 0) return;

    const formData = new FormData();
    Array.from(selectedFiles).forEach((file) => {
      formData.append('files', file);
    });

    try {
      const response = await fetch(`/api/migration/projects/${projectId}/upload`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        setUploadDialogOpen(false);
        setSelectedFiles(null);
        loadProjectData();
      }
    } catch (error) {
      console.error('Error uploading files:', error);
    }
  };

  const getCurrentStep = () => {
    if (!project) return 0;
    const stepIndex = MIGRATION_STEPS.findIndex(step => step.value === project.status);
    return stepIndex >= 0 ? stepIndex : 0;
  };

  const getProgressPercentage = () => {
    if (!project || project.total_records === 0) return 0;
    return Math.round((project.processed_records / project.total_records) * 100);
  };

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <LinearProgress />
        <Typography sx={{ mt: 2, textAlign: 'center' }}>Loading migration project...</Typography>
      </Container>
    );
  }

  if (!project) {
    return (
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Alert severity="error">Migration project not found</Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => router.push('/migration')}
          sx={{ mb: 2 }}
        >
          Back to Migrations
        </Button>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h4" gutterBottom>
              {project.name}
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
              <Chip label={project.source_system.toUpperCase()} size="small" />
              <Chip
                label={project.status.replace('_', ' ').toUpperCase()}
                size="small"
                color={project.status === 'completed' ? 'success' : 'primary'}
              />
              <Typography variant="body2" color="text.secondary">
                Created: {new Date(project.created_at).toLocaleDateString()}
              </Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              startIcon={<Refresh />}
              onClick={loadProjectData}
            >
              Refresh
            </Button>
            {project.status === 'draft' && (
              <Button
                variant="contained"
                startIcon={<CloudUpload />}
                onClick={() => setUploadDialogOpen(true)}
              >
                Upload Data
              </Button>
            )}
            {project.status === 'sandbox' && (
              <Button
                variant="contained"
                color="success"
                startIcon={<PlayArrow />}
              >
                Load to Production
              </Button>
            )}
          </Box>
        </Box>
      </Box>

      {/* Progress Stepper */}
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Stepper activeStep={getCurrentStep()} alternativeLabel>
            {MIGRATION_STEPS.map((step) => (
              <Step key={step.value}>
                <StepLabel>{step.label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {project.total_records > 0 && (
            <Box sx={{ mt: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2">
                  Processing: {project.processed_records.toLocaleString()} / {project.total_records.toLocaleString()} records
                </Typography>
                <Typography variant="body2" fontWeight="medium">
                  {getProgressPercentage()}%
                </Typography>
              </Box>
              <LinearProgress variant="determinate" value={getProgressPercentage()} sx={{ height: 10, borderRadius: 5 }} />
            </Box>
          )}
        </CardContent>
      </Card>

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <CloudDone color="primary" sx={{ fontSize: 40 }} />
                <Box>
                  <Typography color="text.secondary" variant="body2">
                    Total Records
                  </Typography>
                  <Typography variant="h5">{project.total_records.toLocaleString()}</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <CheckCircle color="success" sx={{ fontSize: 40 }} />
                <Box>
                  <Typography color="text.secondary" variant="body2">
                    Success
                  </Typography>
                  <Typography variant="h5">{project.success_records.toLocaleString()}</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <ErrorIcon color="error" sx={{ fontSize: 40 }} />
                <Box>
                  <Typography color="text.secondary" variant="body2">
                    Errors
                  </Typography>
                  <Typography variant="h5">{project.failed_records.toLocaleString()}</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <WarningIcon color="warning" sx={{ fontSize: 40 }} />
                <Box>
                  <Typography color="text.secondary" variant="body2">
                    Warnings
                  </Typography>
                  <Typography variant="h5">{project.warnings_count.toLocaleString()}</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Card>
        <Tabs value={activeTab} onChange={(e, v) => setActiveTab(v)}>
          <Tab label="Overview" />
          <Tab label="Staging Data" />
          <Tab label="Reconciliation" />
          <Tab label="Exceptions" />
          <Tab label="Audit Log" />
        </Tabs>

        <CardContent>
          {/* Overview Tab */}
          {activeTab === 0 && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Migration Overview
              </Typography>

              {project.status === 'draft' && (
                <Alert severity="info" sx={{ mb: 3 }}>
                  <Typography variant="body2">
                    <strong>Next Step:</strong> Upload your data files or provide credentials to connect to your source system.
                  </Typography>
                </Alert>
              )}

              <Grid container spacing={3}>
                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" gutterBottom>
                    Project Information
                  </Typography>
                  <List dense>
                    <ListItem>
                      <ListItemText primary="Project ID" secondary={project.id} />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="Source System" secondary={project.source_system} />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="Status" secondary={project.status} />
                    </ListItem>
                    <ListItem>
                      <ListItemText
                        primary="Created"
                        secondary={new Date(project.created_at).toLocaleString()}
                      />
                    </ListItem>
                    {project.started_at && (
                      <ListItem>
                        <ListItemText
                          primary="Started"
                          secondary={new Date(project.started_at).toLocaleString()}
                        />
                      </ListItem>
                    )}
                    {project.completed_at && (
                      <ListItem>
                        <ListItemText
                          primary="Completed"
                          secondary={new Date(project.completed_at).toLocaleString()}
                        />
                      </ListItem>
                    )}
                  </List>
                </Grid>

                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" gutterBottom>
                    Quick Actions
                  </Typography>
                  <List>
                    <ListItem>
                      <Button
                        fullWidth
                        variant="outlined"
                        startIcon={<CloudUpload />}
                        onClick={() => setUploadDialogOpen(true)}
                      >
                        Upload More Data
                      </Button>
                    </ListItem>
                    <ListItem>
                      <Button
                        fullWidth
                        variant="outlined"
                        startIcon={<Assessment />}
                      >
                        View Mapping Rules
                      </Button>
                    </ListItem>
                    <ListItem>
                      <Button
                        fullWidth
                        variant="outlined"
                        startIcon={<Download />}
                      >
                        Export Report
                      </Button>
                    </ListItem>
                  </List>
                </Grid>
              </Grid>
            </Box>
          )}

          {/* Staging Data Tab */}
          {activeTab === 1 && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Staging Data
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Entity Type</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Errors</TableCell>
                      <TableCell>Warnings</TableCell>
                      <TableCell>Created</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stagingData.map((data) => (
                      <TableRow key={data.id}>
                        <TableCell>{data.entity_type}</TableCell>
                        <TableCell>
                          <Chip label={data.status} size="small" />
                        </TableCell>
                        <TableCell>{data.validation_errors?.length || 0}</TableCell>
                        <TableCell>{data.warnings?.length || 0}</TableCell>
                        <TableCell>{new Date(data.created_at).toLocaleDateString()}</TableCell>
                        <TableCell align="right">
                          <IconButton size="small">
                            <Visibility />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}

          {/* Reconciliation Tab */}
          {activeTab === 2 && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Reconciliation Report
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Type</TableCell>
                      <TableCell align="right">Source Value</TableCell>
                      <TableCell align="right">Target Value</TableCell>
                      <TableCell align="right">Difference</TableCell>
                      <TableCell align="right">Difference %</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {reconciliation.map((recon, index) => (
                      <TableRow key={index}>
                        <TableCell>{recon.recon_type.replace('_', ' ').toUpperCase()}</TableCell>
                        <TableCell align="right">
                          {recon.source_value?.toLocaleString() || '-'}
                        </TableCell>
                        <TableCell align="right">
                          {recon.target_value?.toLocaleString() || '-'}
                        </TableCell>
                        <TableCell align="right">
                          {recon.difference?.toLocaleString() || '-'}
                        </TableCell>
                        <TableCell align="right">
                          {recon.difference_percentage?.toFixed(2)}%
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={recon.status}
                            size="small"
                            color={recon.status === 'matched' ? 'success' : 'warning'}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}

          {/* Exceptions Tab */}
          {activeTab === 3 && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Exceptions & Issues
              </Typography>
              <Alert severity="info">
                Exception handling interface will be displayed here
              </Alert>
            </Box>
          )}

          {/* Audit Log Tab */}
          {activeTab === 4 && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Audit Log
              </Typography>
              <Alert severity="info">
                Complete audit trail will be displayed here
              </Alert>
            </Box>
          )}
        </CardContent>
      </Card>

      {/* Upload Dialog */}
      <Dialog open={uploadDialogOpen} onClose={() => setUploadDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Upload Data Files</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Alert severity="info" sx={{ mb: 3 }}>
              <Typography variant="body2">
                Supported formats: Excel (.xlsx, .xls), CSV, Tally XML, JSON
              </Typography>
            </Alert>

            <Button
              variant="outlined"
              component="label"
              fullWidth
              startIcon={<CloudUpload />}
              sx={{ py: 3 }}
            >
              Select Files
              <input
                type="file"
                hidden
                multiple
                onChange={(e) => setSelectedFiles(e.target.files)}
                accept=".xlsx,.xls,.csv,.xml,.json"
              />
            </Button>

            {selectedFiles && selectedFiles.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Selected Files:
                </Typography>
                <List dense>
                  {Array.from(selectedFiles).map((file, index) => (
                    <ListItem key={index}>
                      <ListItemText
                        primary={file.name}
                        secondary={`${(file.size / 1024).toFixed(2)} KB`}
                      />
                    </ListItem>
                  ))}
                </List>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUploadDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleFileUpload}
            disabled={!selectedFiles || selectedFiles.length === 0}
          >
            Upload
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
