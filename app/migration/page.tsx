// @ts-nocheck
'use client';

import { useState, useEffect } from 'react';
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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  Upload as UploadIcon,
  CloudUpload,
  Assessment,
  CheckCircle,
  Error as ErrorIcon,
  Warning as WarningIcon,
  Refresh,
  Download,
  Visibility,
  Delete,
  PlayArrow,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';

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
}

const SOURCE_SYSTEMS = [
  { value: 'tally', label: 'Tally ERP' },
  { value: 'odoo', label: 'Odoo' },
  { value: 'quickbooks', label: 'QuickBooks' },
  { value: 'zoho', label: 'Zoho Books' },
  { value: 'excel', label: 'Excel/CSV' },
  { value: 'custom', label: 'Custom System' },
];

const MIGRATION_STEPS = [
  'Upload Data',
  'Map Fields',
  'Validate',
  'Preview',
  'Load to Production',
];

const STATUS_COLORS: Record<string, 'default' | 'primary' | 'secondary' | 'error' | 'warning' | 'info' | 'success'> = {
  draft: 'default',
  uploading: 'info',
  staging: 'info',
  mapping: 'primary',
  validating: 'primary',
  sandbox: 'warning',
  approved: 'success',
  loading: 'info',
  completed: 'success',
  failed: 'error',
  rolled_back: 'warning',
};

export default function MigrationPortalPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<MigrationProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectSource, setNewProjectSource] = useState('');

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/migration/projects');
      if (response.ok) {
        const data = await response.json();
        setProjects(data);
      }
    } catch (error) {
      console.error('Error loading projects:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProject = async () => {
    if (!newProjectName || !newProjectSource) {
      return;
    }

    try {
      const response = await fetch('/api/migration/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newProjectName,
          source_system: newProjectSource,
        }),
      });

      if (response.ok) {
        const project = await response.json();
        setCreateDialogOpen(false);
        setNewProjectName('');
        setNewProjectSource('');
        router.push(`/migration/${project.id}`);
      }
    } catch (error) {
      console.error('Error creating project:', error);
    }
  };

  const getProgressPercentage = (project: MigrationProject) => {
    if (project.total_records === 0) return 0;
    return Math.round((project.processed_records / project.total_records) * 100);
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle color="success" />;
      case 'failed':
        return <ErrorIcon color="error" />;
      case 'sandbox':
      case 'approved':
        return <WarningIcon color="warning" />;
      default:
        return <Assessment color="primary" />;
    }
  };

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      {/* Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Data Migration Portal
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Import data from your existing system to get started quickly
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<CloudUpload />}
          onClick={() => setCreateDialogOpen(true)}
          size="large"
        >
          New Migration
        </Button>
      </Box>

      {/* Quick Stats */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Total Projects
              </Typography>
              <Typography variant="h4">{projects.length}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                In Progress
              </Typography>
              <Typography variant="h4">
                {projects.filter(p => !['completed', 'failed', 'rolled_back'].includes(p.status)).length}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Completed
              </Typography>
              <Typography variant="h4">
                {projects.filter(p => p.status === 'completed').length}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Failed
              </Typography>
              <Typography variant="h4">
                {projects.filter(p => p.status === 'failed').length}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Info Alert */}
      <Alert severity="info" sx={{ mb: 3 }}>
        <Typography variant="body2">
          <strong>Migration Process:</strong> Upload your data → Map fields → Validate → Preview in sandbox → Load to production
        </Typography>
      </Alert>

      {/* Projects Table */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Migration Projects
          </Typography>

          {loading ? (
            <Box sx={{ py: 4, textAlign: 'center' }}>
              <LinearProgress />
              <Typography sx={{ mt: 2 }}>Loading projects...</Typography>
            </Box>
          ) : projects.length === 0 ? (
            <Box sx={{ py: 8, textAlign: 'center' }}>
              <CloudUpload sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
              <Typography variant="h6" gutterBottom>
                No migration projects yet
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 3 }}>
                Create your first migration project to import data from your existing system
              </Typography>
              <Button
                variant="contained"
                startIcon={<CloudUpload />}
                onClick={() => setCreateDialogOpen(true)}
              >
                Create Migration Project
              </Button>
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Project Name</TableCell>
                    <TableCell>Source System</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Progress</TableCell>
                    <TableCell>Records</TableCell>
                    <TableCell>Issues</TableCell>
                    <TableCell>Created</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {projects.map((project) => (
                    <TableRow key={project.id} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          {getStatusIcon(project.status)}
                          <Typography variant="body2" fontWeight="medium">
                            {project.name}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={SOURCE_SYSTEMS.find(s => s.value === project.source_system)?.label || project.source_system}
                          size="small"
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={project.status.replace('_', ' ').toUpperCase()}
                          size="small"
                          color={STATUS_COLORS[project.status]}
                        />
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Box sx={{ flexGrow: 1, minWidth: 100 }}>
                            <LinearProgress
                              variant="determinate"
                              value={getProgressPercentage(project)}
                              sx={{ height: 8, borderRadius: 4 }}
                            />
                          </Box>
                          <Typography variant="caption">
                            {getProgressPercentage(project)}%
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {project.success_records.toLocaleString()} / {project.total_records.toLocaleString()}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                          {project.failed_records > 0 && (
                            <Chip
                              label={`${project.failed_records} errors`}
                              size="small"
                              color="error"
                              variant="outlined"
                            />
                          )}
                          {project.warnings_count > 0 && (
                            <Chip
                              label={`${project.warnings_count} warnings`}
                              size="small"
                              color="warning"
                              variant="outlined"
                            />
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption">
                          {new Date(project.created_at).toLocaleDateString()}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="View Details">
                          <IconButton
                            size="small"
                            onClick={() => router.push(`/migration/${project.id}`)}
                          >
                            <Visibility />
                          </IconButton>
                        </Tooltip>
                        {project.status === 'draft' && (
                          <Tooltip title="Start Migration">
                            <IconButton size="small" color="primary">
                              <PlayArrow />
                            </IconButton>
                          </Tooltip>
                        )}
                        <Tooltip title="Refresh">
                          <IconButton size="small" onClick={loadProjects}>
                            <Refresh />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Create Project Dialog */}
      <Dialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create New Migration Project</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <TextField
              label="Project Name"
              fullWidth
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="e.g., Tally Migration 2024"
              helperText="Give your migration project a descriptive name"
            />

            <FormControl fullWidth>
              <InputLabel>Source System</InputLabel>
              <Select
                value={newProjectSource}
                onChange={(e) => setNewProjectSource(e.target.value)}
                label="Source System"
              >
                {SOURCE_SYSTEMS.map((system) => (
                  <MenuItem key={system.value} value={system.value}>
                    {system.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Alert severity="info">
              <Typography variant="body2">
                After creating the project, you'll be able to upload files or provide credentials to connect to your source system.
              </Typography>
            </Alert>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleCreateProject}
            disabled={!newProjectName || !newProjectSource}
          >
            Create Project
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
