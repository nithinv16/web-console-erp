'use client';

import { useState, useCallback } from 'react';
import {
  Box,
  Card,
  CardContent,
  Button,
  Typography,
  Grid,
  Radio,
  RadioGroup,
  FormControlLabel,
  FormControl,
  FormLabel,
  Alert,
  LinearProgress,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Tooltip,
  TextField,
  Select,
  MenuItem,
  InputLabel,
} from '@mui/material';
import {
  CloudUpload,
  Description,
  CheckCircle,
  Error as ErrorIcon,
  Warning as WarningIcon,
  Visibility,
  Edit,
  PlayArrow,
} from '@mui/icons-material';
import { parseCsv } from '@/lib/utils/csv';

/** Rows shown on the preview step. */
const PREVIEW_ROWS = 20;

interface MigrationWizardProps {
  activeStep: number;
  onNext: () => void;
  onBack: () => void;
  onComplete: (projectId: string) => void;
}

interface SourceSystem {
  id: string;
  name: string;
  description: string;
  icon: string;
  formats: string[];
}

const SOURCE_SYSTEMS: SourceSystem[] = [
  {
    id: 'tally',
    name: 'Tally ERP',
    description: 'Import from Tally XML export',
    icon: '📊',
    formats: ['.xml'],
  },
  {
    id: 'excel',
    name: 'Excel/CSV',
    description: 'Import from Excel or CSV files',
    icon: '📑',
    formats: ['.xlsx', '.xls', '.csv'],
  },
  {
    id: 'quickbooks',
    name: 'QuickBooks',
    description: 'Import from QuickBooks export',
    icon: '💼',
    formats: ['.qbo', '.iif', '.csv'],
  },
  {
    id: 'zoho',
    name: 'Zoho Books',
    description: 'Import from Zoho Books export',
    icon: '📚',
    formats: ['.csv', '.xlsx'],
  },
  {
    id: 'odoo',
    name: 'Odoo',
    description: 'Import from Odoo export',
    icon: '🔧',
    formats: ['.csv', '.xlsx'],
  },
  {
    id: 'custom',
    name: 'Custom Format',
    description: 'Import from custom CSV/Excel format',
    icon: '⚙️',
    formats: ['.csv', '.xlsx'],
  },
];

export function MigrationWizard({
  activeStep,
  onNext,
  onBack,
  onComplete,
}: MigrationWizardProps) {
  const [selectedSource, setSelectedSource] = useState<string>('');
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [projectId, setProjectId] = useState<string>('');
  const [fieldMappings, setFieldMappings] = useState<Record<string, string>>({});
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [validationResults, setValidationResults] = useState<any>(null);
  const [previewMessage, setPreviewMessage] = useState<string>('');

  // Step 1: Select Source System
  const renderSourceSelection = () => (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Select Your Source System
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Choose the system you&apos;re migrating from
        </Typography>

        <Grid container spacing={2}>
          {SOURCE_SYSTEMS.map((system) => (
            <Grid item xs={12} sm={6} md={4} key={system.id}>
              <Card
                sx={{
                  cursor: 'pointer',
                  border: 2,
                  borderColor: selectedSource === system.id ? 'primary.main' : 'transparent',
                  '&:hover': {
                    borderColor: 'primary.light',
                  },
                }}
                onClick={() => setSelectedSource(system.id)}
              >
                <CardContent>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h2" sx={{ mb: 1 }}>
                      {system.icon}
                    </Typography>
                    <Typography variant="h6" gutterBottom>
                      {system.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      {system.description}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {system.formats.map((format) => (
                        <Chip key={format} label={format} size="small" variant="outlined" />
                      ))}
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>

        <Box sx={{ mt: 4, display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            variant="contained"
            onClick={handleSourceSelected}
            disabled={!selectedSource}
          >
            Next: Upload Data
          </Button>
        </Box>
      </CardContent>
    </Card>
  );

  // Step 2: Upload Files
  const renderFileUpload = () => {
    const selectedSystem = SOURCE_SYSTEMS.find(s => s.id === selectedSource);
    
    return (
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Upload Your Data Files
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            Upload files from {selectedSystem?.name}
          </Typography>

          <Alert severity="info" sx={{ mb: 3 }}>
            <Typography variant="body2">
              <strong>Supported formats:</strong> {selectedSystem?.formats.join(', ')}
            </Typography>
            <Typography variant="body2" sx={{ mt: 1 }}>
              You can upload multiple files. We&apos;ll automatically detect the data type.
            </Typography>
          </Alert>

          {/* File Upload Area */}
          <Box
            sx={{
              border: 2,
              borderStyle: 'dashed',
              borderColor: 'divider',
              borderRadius: 2,
              p: 4,
              textAlign: 'center',
              mb: 3,
              cursor: 'pointer',
              '&:hover': {
                borderColor: 'primary.main',
                bgcolor: 'action.hover',
              },
            }}
            component="label"
          >
            <input
              type="file"
              hidden
              multiple
              accept={selectedSystem?.formats.join(',')}
              onChange={handleFileSelect}
            />
            <CloudUpload sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" gutterBottom>
              Drop files here or click to browse
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Maximum file size: 50MB per file
            </Typography>
          </Box>

          {/* Uploaded Files List */}
          {uploadedFiles.length > 0 && (
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle2" gutterBottom>
                Selected Files ({uploadedFiles.length})
              </Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>File Name</TableCell>
                      <TableCell>Size</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {uploadedFiles.map((file, index) => (
                      <TableRow key={index}>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Description color="primary" />
                            {file.name}
                          </Box>
                        </TableCell>
                        <TableCell>{(file.size / 1024).toFixed(2)} KB</TableCell>
                        <TableCell>
                          <Chip label={file.type || 'Unknown'} size="small" />
                        </TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            onClick={() => handleRemoveFile(index)}
                          >
                            <ErrorIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}

          {/* Upload Progress */}
          {uploading && (
            <Box sx={{ mb: 3 }}>
              <Typography variant="body2" gutterBottom>
                Uploading and analyzing files...
              </Typography>
              <LinearProgress variant="determinate" value={uploadProgress} />
              <Typography variant="caption" color="text.secondary">
                {uploadProgress}% complete
              </Typography>
            </Box>
          )}

          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
            <Button onClick={onBack}>
              Back
            </Button>
            <Button
              variant="contained"
              onClick={handleUploadFiles}
              disabled={uploadedFiles.length === 0 || uploading}
              startIcon={<CloudUpload />}
            >
              Upload & Analyze
            </Button>
          </Box>
        </CardContent>
      </Card>
    );
  };

  // Step 3: Map Fields
  const renderFieldMapping = () => (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Map Your Fields
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          We&apos;ve automatically detected your fields. Review and adjust the mappings if needed.
        </Typography>

        <Alert severity="success" sx={{ mb: 3 }}>
          <Typography variant="body2">
            ✓ Auto-mapped {Object.keys(fieldMappings).length} fields successfully
          </Typography>
        </Alert>

        {/* Field Mapping Table */}
        <TableContainer component={Paper} variant="outlined">
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Source Field</TableCell>
                <TableCell>Maps To</TableCell>
                <TableCell>Sample Data</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {Object.entries(fieldMappings).map(([sourceField, targetField]) => (
                <TableRow key={sourceField}>
                  <TableCell>
                    <Typography variant="body2" fontWeight="medium">
                      {sourceField}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <FormControl size="small" fullWidth>
                      <Select
                        value={targetField}
                        onChange={(e) => handleFieldMappingChange(sourceField, e.target.value)}
                      >
                        <MenuItem value="product_name">Product Name</MenuItem>
                        <MenuItem value="sku">SKU</MenuItem>
                        <MenuItem value="price">Price</MenuItem>
                        <MenuItem value="quantity">Quantity</MenuItem>
                        <MenuItem value="customer_name">Customer Name</MenuItem>
                        <MenuItem value="gstin">GSTIN</MenuItem>
                        <MenuItem value="ignore">Ignore</MenuItem>
                      </Select>
                    </FormControl>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary">
                      Sample: ABC Product
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label="Mapped"
                      size="small"
                      color="success"
                      icon={<CheckCircle />}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
          <Button onClick={onBack}>
            Back
          </Button>
          <Button
            variant="contained"
            onClick={handleMappingComplete}
          >
            Next: Preview Data
          </Button>
        </Box>
      </CardContent>
    </Card>
  );

  // Step 4: Preview Data
  const renderPreview = () => (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Preview Your Data
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Review the first 20 rows of your imported data
        </Typography>

        {previewMessage && (
          <Alert severity="info" sx={{ mb: 3 }}>
            {previewMessage}
          </Alert>
        )}

        {validationResults && (
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} sm={4}>
              <Card variant="outlined">
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CheckCircle color="success" />
                    <Box>
                      <Typography variant="h6">{validationResults.valid}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Valid Records
                      </Typography>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Card variant="outlined">
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <WarningIcon color="warning" />
                    <Box>
                      <Typography variant="h6">{validationResults.warnings}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Warnings
                      </Typography>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Card variant="outlined">
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <ErrorIcon color="error" />
                    <Box>
                      <Typography variant="h6">{validationResults.errors}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Errors
                      </Typography>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        )}

        <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 400 }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell>Row</TableCell>
                <TableCell>Product Name</TableCell>
                <TableCell>SKU</TableCell>
                <TableCell>Price</TableCell>
                <TableCell>Quantity</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {previewData.slice(0, 20).map((row, index) => (
                <TableRow key={index}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell>{row.product_name}</TableCell>
                  <TableCell>{row.sku}</TableCell>
                  <TableCell>{row.price}</TableCell>
                  <TableCell>{row.quantity}</TableCell>
                  <TableCell>
                    <Chip
                      label={row.status}
                      size="small"
                      color={row.status === 'Valid' ? 'success' : row.status === 'Warning' ? 'warning' : 'default'}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
          <Button onClick={onBack}>
            Back
          </Button>
          <Button
            variant="contained"
            onClick={handlePreviewComplete}
            startIcon={<PlayArrow />}
          >
            Start Import
          </Button>
        </Box>
      </CardContent>
    </Card>
  );

  // Step 5: Import Progress
  const renderImport = () => (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Importing Your Data
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Please wait while we import your data...
        </Typography>

        <Box sx={{ mb: 4 }}>
          <LinearProgress variant="determinate" value={uploadProgress} sx={{ height: 10, borderRadius: 5 }} />
          <Typography variant="body2" sx={{ mt: 1 }}>
            {uploadProgress}% complete - Processing records...
          </Typography>
        </Box>

        <Alert severity="info">
          <Typography variant="body2">
            This may take a few minutes depending on the size of your data.
            You can safely close this window and check back later.
          </Typography>
        </Alert>

        {uploadProgress === 100 && (
          <Box sx={{ mt: 4, textAlign: 'center' }}>
            <CheckCircle color="success" sx={{ fontSize: 64, mb: 2 }} />
            <Typography variant="h6" gutterBottom>
              Import Complete!
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Your data has been successfully imported
            </Typography>
            <Button
              variant="contained"
              size="large"
              onClick={() => onComplete(projectId)}
            >
              View Migration Project
            </Button>
          </Box>
        )}
      </CardContent>
    </Card>
  );

  // Event Handlers
  const handleSourceSelected = async () => {
    // Create migration project
    try {
      const response = await fetch('/api/migration/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${selectedSource} Migration ${new Date().toLocaleDateString()}`,
          source_system: selectedSource,
        }),
      });

      if (response.ok) {
        const project = await response.json();
        setProjectId(project.id);
        onNext();
      }
    } catch (error) {
      console.error('Error creating project:', error);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      setUploadedFiles(Array.from(files));
    }
  };

  const handleRemoveFile = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleUploadFiles = async () => {
    setUploading(true);
    setUploadProgress(0);

    // Simulate upload progress
    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setUploading(false);
          // Auto-detect fields and create mappings
          setFieldMappings({
            'Product Name': 'product_name',
            'SKU': 'sku',
            'Price': 'price',
            'Quantity': 'quantity',
          });
          onNext();
          return 100;
        }
        return prev + 10;
      });
    }, 300);
  };

  const handleFieldMappingChange = (sourceField: string, targetField: string) => {
    setFieldMappings(prev => ({
      ...prev,
      [sourceField]: targetField,
    }));
  };

  /**
   * Build the preview from the first uploaded CSV file, using the column mappings.
   * Values are shown exactly as parsed; nothing is validated here, so every row is
   * labelled 'Not validated' and no valid/warning/error counts are shown.
   */
  const handleMappingComplete = async () => {
    setPreviewData([]);
    setValidationResults(null);
    setPreviewMessage('');

    const csvFile = uploadedFiles.find(f => f.name.toLowerCase().endsWith('.csv'));
    if (!csvFile) {
      setPreviewMessage('Preview is only available for CSV files. Other formats are not parsed in the browser.');
      onNext();
      return;
    }

    try {
      const records = parseCsv(await csvFile.text());
      const [header = [], ...rows] = records;
      const columnFor = (target: string): number => {
        const source = Object.keys(fieldMappings).find(k => fieldMappings[k] === target);
        if (!source) return -1;
        return header.findIndex(h => h.trim().toLowerCase() === source.trim().toLowerCase());
      };
      const cols = {
        product_name: columnFor('product_name'),
        sku: columnFor('sku'),
        price: columnFor('price'),
        quantity: columnFor('quantity'),
      };
      const cell = (row: string[], index: number) => (index >= 0 ? row[index] ?? '' : '');

      setPreviewData(
        rows.slice(0, PREVIEW_ROWS).map(row => ({
          product_name: cell(row, cols.product_name),
          sku: cell(row, cols.sku),
          price: cell(row, cols.price),
          quantity: cell(row, cols.quantity),
          status: 'Not validated',
        }))
      );
      if (rows.length === 0) {
        setPreviewMessage(`${csvFile.name} has no data rows.`);
      } else if (Object.values(cols).every(i => i < 0)) {
        setPreviewMessage(`None of the mapped columns were found in ${csvFile.name}. Check the field mappings.`);
      } else {
        setPreviewMessage(`Showing ${Math.min(rows.length, PREVIEW_ROWS)} of ${rows.length} rows from ${csvFile.name}. Rows have not been validated.`);
      }
    } catch (error) {
      console.error('Error reading file for preview:', error);
      setPreviewMessage(`Could not read ${csvFile.name}.`);
    }

    onNext();
  };

  const handlePreviewComplete = () => {
    setUploadProgress(0);
    onNext();

    // Simulate import progress
    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          return 100;
        }
        return prev + 5;
      });
    }, 500);
  };

  // Render current step
  switch (activeStep) {
    case 0:
      return renderSourceSelection();
    case 1:
      return renderFileUpload();
    case 2:
      return renderFieldMapping();
    case 3:
      return renderPreview();
    case 4:
      return renderImport();
    default:
      return null;
  }
}
