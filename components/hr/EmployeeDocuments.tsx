'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Grid,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Chip,
  Alert,
} from '@mui/material';
import {
  Upload,
  Delete,
  Download,
  Visibility,
  InsertDriveFile,
  CheckCircle,
  Warning,
} from '@mui/icons-material';
import { employeeService, EmployeeDocument } from '@/lib/services/employee';
import toast from 'react-hot-toast';

interface EmployeeDocumentsProps {
  employeeId: string;
  companyId: string;
}

const DOCUMENT_TYPES = [
  { value: 'resume', label: 'Resume/CV' },
  { value: 'id_proof', label: 'ID Proof' },
  { value: 'address_proof', label: 'Address Proof' },
  { value: 'education', label: 'Education Certificate' },
  { value: 'experience', label: 'Experience Letter' },
  { value: 'offer_letter', label: 'Offer Letter' },
  { value: 'contract', label: 'Employment Contract' },
  { value: 'nda', label: 'NDA' },
  { value: 'other', label: 'Other' },
];

export default function EmployeeDocuments({
  employeeId,
  companyId,
}: EmployeeDocumentsProps) {
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    loadDocuments();
  }, [employeeId]);

  const loadDocuments = async () => {
    try {
      setLoading(true);
      const data = await employeeService.getEmployeeDocuments(employeeId);
      setDocuments(data);
    } catch (error) {
      console.error('Error loading documents:', error);
      toast.error('Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      if (!documentName) {
        setDocumentName(file.name);
      }
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !documentType || !documentName) {
      toast.error('Please fill in all required fields');
      return;
    }

    try {
      setUploading(true);
      await employeeService.uploadEmployeeDocument(
        employeeId,
        companyId,
        selectedFile,
        documentType,
        documentName,
        expiryDate || undefined
      );
      toast.success('Document uploaded successfully');
      handleCloseUploadDialog();
      loadDocuments();
    } catch (error: any) {
      console.error('Error uploading document:', error);
      toast.error(error.message || 'Failed to upload document');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (document: EmployeeDocument) => {
    if (confirm(`Are you sure you want to delete ${document.document_name}?`)) {
      try {
        await employeeService.deleteEmployeeDocument(document.id, document.file_url);
        toast.success('Document deleted successfully');
        loadDocuments();
      } catch (error) {
        console.error('Error deleting document:', error);
        toast.error('Failed to delete document');
      }
    }
  };

  const handleDownload = (document: EmployeeDocument) => {
    window.open(document.file_url, '_blank');
  };

  const handleCloseUploadDialog = () => {
    setUploadDialogOpen(false);
    setSelectedFile(null);
    setDocumentType('');
    setDocumentName('');
    setExpiryDate('');
  };

  const getDocumentTypeLabel = (type: string) => {
    const docType = DOCUMENT_TYPES.find((dt) => dt.value === type);
    return docType?.label || type;
  };

  const isExpiringSoon = (expiryDate: string) => {
    if (!expiryDate) return false;
    const expiry = new Date(expiryDate);
    const today = new Date();
    const daysUntilExpiry = Math.floor(
      (expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );
    return daysUntilExpiry <= 30 && daysUntilExpiry >= 0;
  };

  const isExpired = (expiryDate: string) => {
    if (!expiryDate) return false;
    return new Date(expiryDate) < new Date();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6">Documents</Typography>
        <Button
          variant="contained"
          startIcon={<Upload />}
          onClick={() => setUploadDialogOpen(true)}
        >
          Upload Document
        </Button>
      </Box>

      {documents.length === 0 ? (
        <Alert severity="info">
          No documents uploaded yet. Click &quot;Upload Document&quot; to add documents.
        </Alert>
      ) : (
        <Card>
          <List>
            {documents.map((doc, index) => (
              <ListItem key={doc.id} divider={index < documents.length - 1}>
                <InsertDriveFile sx={{ mr: 2, color: 'text.secondary' }} />
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="subtitle2">{doc.document_name}</Typography>
                      <Chip
                        label={getDocumentTypeLabel(doc.document_type)}
                        size="small"
                      />
                      {doc.is_verified && (
                        <Chip
                          icon={<CheckCircle />}
                          label="Verified"
                          size="small"
                          color="success"
                        />
                      )}
                      {doc.expiry_date && isExpired(doc.expiry_date) && (
                        <Chip
                          icon={<Warning />}
                          label="Expired"
                          size="small"
                          color="error"
                        />
                      )}
                      {doc.expiry_date && isExpiringSoon(doc.expiry_date) && !isExpired(doc.expiry_date) && (
                        <Chip
                          icon={<Warning />}
                          label="Expiring Soon"
                          size="small"
                          color="warning"
                        />
                      )}
                    </Box>
                  }
                  secondary={
                    <Box>
                      <Typography variant="caption" display="block">
                        Uploaded: {new Date(doc.upload_date).toLocaleDateString()}
                      </Typography>
                      {doc.expiry_date && (
                        <Typography variant="caption" display="block">
                          Expires: {new Date(doc.expiry_date).toLocaleDateString()}
                        </Typography>
                      )}
                    </Box>
                  }
                />
                <ListItemSecondaryAction>
                  <IconButton
                    size="small"
                    onClick={() => handleDownload(doc)}
                    title="Download"
                  >
                    <Download fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    onClick={() => handleDelete(doc)}
                    title="Delete"
                    color="error"
                  >
                    <Delete fontSize="small" />
                  </IconButton>
                </ListItemSecondaryAction>
              </ListItem>
            ))}
          </List>
        </Card>
      )}

      {/* Upload Dialog */}
      <Dialog
        open={uploadDialogOpen}
        onClose={handleCloseUploadDialog}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Upload Document</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <input
                accept="*/*"
                style={{ display: 'none' }}
                id="document-upload"
                type="file"
                onChange={handleFileSelect}
              />
              <label htmlFor="document-upload">
                <Button
                  variant="outlined"
                  component="span"
                  fullWidth
                  startIcon={<Upload />}
                >
                  {selectedFile ? selectedFile.name : 'Choose File'}
                </Button>
              </label>
            </Grid>

            <Grid item xs={12}>
              <TextField
                select
                fullWidth
                label="Document Type"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                required
              >
                {DOCUMENT_TYPES.map((type) => (
                  <MenuItem key={type.value} value={type.value}>
                    {type.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Document Name"
                value={documentName}
                onChange={(e) => setDocumentName(e.target.value)}
                required
              />
            </Grid>

            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Expiry Date (Optional)"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseUploadDialog} disabled={uploading}>
            Cancel
          </Button>
          <Button
            onClick={handleUpload}
            variant="contained"
            disabled={uploading || !selectedFile || !documentType || !documentName}
          >
            {uploading ? 'Uploading...' : 'Upload'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
