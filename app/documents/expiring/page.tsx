'use client';

/**
 * Expiring Documents Page
 * 
 * Displays documents that are expiring or have expired
 * Requirements: 12.4
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
} from '@mui/material';
import {
  Warning as WarningIcon,
  Error as ErrorIcon,
  CheckCircle as CheckCircleIcon,
  Edit as EditIcon,
  Visibility as VisibilityIcon,
  CalendarToday as CalendarIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { createClient } from '@/lib/supabase';
import { DocumentExpiryService, ExpiringDocument, ExpiredDocument } from '@/lib/services/document-expiry';
import { DocumentService } from '@/lib/services/document';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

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
      id={`expiry-tabpanel-${index}`}
      aria-labelledby={`expiry-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function ExpiringDocumentsPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const supabase = createClient();
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);

  const [expiringSoon, setExpiringSoon] = useState<ExpiringDocument[]>([]);
  const [expiringThisMonth, setExpiringThisMonth] = useState<ExpiringDocument[]>([]);
  const [expired, setExpired] = useState<ExpiredDocument[]>([]);

  const [editDialog, setEditDialog] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<string | null>(null);
  const [newExpiryDate, setNewExpiryDate] = useState('');

  const expiryService = new DocumentExpiryService(supabase);
  const documentService = new DocumentService(supabase);

  useEffect(() => {
    if (sellerId) {
      loadData();
    }
  }, [sellerId]);

  const loadData = async () => {
    if (!sellerId) return;
    
    try {
      setLoading(true);
      const [soonData, monthData, expiredData] = await Promise.all([
        expiryService.getDocumentsExpiringSoon(sellerId),
        expiryService.getDocumentsExpiringThisMonth(sellerId),
        expiryService.getExpiredDocuments(sellerId),
      ]);

      setExpiringSoon(soonData);
      setExpiringThisMonth(monthData);
      setExpired(expiredData);
    } catch (error) {
      console.error('Failed to load expiring documents:', error);
      toast.error('Failed to load expiring documents');
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleEditExpiry = (documentId: string, currentExpiry: string) => {
    setSelectedDocument(documentId);
    setNewExpiryDate(currentExpiry);
    setEditDialog(true);
  };

  const handleSaveExpiry = async () => {
    if (!selectedDocument || !newExpiryDate) return;

    try {
      await expiryService.setExpiryDate(selectedDocument, newExpiryDate);
      toast.success('Expiry date updated successfully');
      setEditDialog(false);
      setSelectedDocument(null);
      setNewExpiryDate('');
      loadData();
    } catch (error) {
      console.error('Failed to update expiry date:', error);
      toast.error('Failed to update expiry date');
    }
  };

  const handleViewDocument = async (documentId: string) => {
    if (!user?.id || !sellerId) return;
    
    try {
      const url = await documentService.getDownloadUrl(
        documentId,
        user.id,
        sellerId
      );
      window.open(url, '_blank');
    } catch (error) {
      console.error('Failed to view document:', error);
      toast.error('Failed to view document');
    }
  };

  const getExpiryChip = (daysUntilExpiry: number) => {
    if (daysUntilExpiry <= 0) {
      return <Chip label="Expired" color="error" size="small" icon={<ErrorIcon />} />;
    } else if (daysUntilExpiry <= 7) {
      return (
        <Chip
          label={`${daysUntilExpiry} days left`}
          color="error"
          size="small"
          icon={<WarningIcon />}
        />
      );
    } else if (daysUntilExpiry <= 30) {
      return (
        <Chip
          label={`${daysUntilExpiry} days left`}
          color="warning"
          size="small"
          icon={<WarningIcon />}
        />
      );
    } else {
      return (
        <Chip
          label={`${daysUntilExpiry} days left`}
          color="success"
          size="small"
          icon={<CheckCircleIcon />}
        />
      );
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="lg">
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          Document Expiry Tracking
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Monitor documents with expiry dates and take action before they expire
        </Typography>
      </Box>

      {/* Summary Cards */}
      <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
        <Paper sx={{ p: 2, flex: 1, bgcolor: '#ffebee' }}>
          <Typography variant="h4" color="error">
            {expired.length}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Expired Documents
          </Typography>
        </Paper>
        <Paper sx={{ p: 2, flex: 1, bgcolor: '#fff3e0' }}>
          <Typography variant="h4" color="warning.main">
            {expiringSoon.length}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Expiring Soon (7 days)
          </Typography>
        </Paper>
        <Paper sx={{ p: 2, flex: 1, bgcolor: '#e8f5e9' }}>
          <Typography variant="h4" color="success.main">
            {expiringThisMonth.length}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Expiring This Month
          </Typography>
        </Paper>
      </Box>

      <Paper sx={{ width: '100%' }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="expiry tabs">
          <Tab
            label={`Expired (${expired.length})`}
            icon={<ErrorIcon />}
            iconPosition="start"
          />
          <Tab
            label={`Expiring Soon (${expiringSoon.length})`}
            icon={<WarningIcon />}
            iconPosition="start"
          />
          <Tab
            label={`This Month (${expiringThisMonth.length})`}
            icon={<CalendarIcon />}
            iconPosition="start"
          />
        </Tabs>

        {/* Expired Tab */}
        <TabPanel value={tabValue} index={0}>
          {expired.length === 0 ? (
            <Alert severity="success">No expired documents</Alert>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Document</TableCell>
                    <TableCell>Category</TableCell>
                    <TableCell>Expiry Date</TableCell>
                    <TableCell>Days Expired</TableCell>
                    <TableCell>Reference</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {expired.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {doc.title || doc.file_name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip label={doc.category || 'General'} size="small" />
                      </TableCell>
                      <TableCell>
                        {format(new Date(doc.expiry_date), 'MMM dd, yyyy')}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={`${doc.days_expired} days ago`}
                          color="error"
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        {doc.reference_type && (
                          <Typography variant="caption">
                            {doc.reference_type}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <IconButton
                          size="small"
                          onClick={() => handleViewDocument(doc.id)}
                        >
                          <VisibilityIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleEditExpiry(doc.id, doc.expiry_date)}
                        >
                          <EditIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </TabPanel>

        {/* Expiring Soon Tab */}
        <TabPanel value={tabValue} index={1}>
          {expiringSoon.length === 0 ? (
            <Alert severity="success">No documents expiring in the next 7 days</Alert>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Document</TableCell>
                    <TableCell>Category</TableCell>
                    <TableCell>Expiry Date</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Reference</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {expiringSoon.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {doc.title || doc.file_name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip label={doc.category || 'General'} size="small" />
                      </TableCell>
                      <TableCell>
                        {format(new Date(doc.expiry_date), 'MMM dd, yyyy')}
                      </TableCell>
                      <TableCell>{getExpiryChip(doc.days_until_expiry)}</TableCell>
                      <TableCell>
                        {doc.reference_type && (
                          <Typography variant="caption">
                            {doc.reference_type}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <IconButton
                          size="small"
                          onClick={() => handleViewDocument(doc.id)}
                        >
                          <VisibilityIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleEditExpiry(doc.id, doc.expiry_date)}
                        >
                          <EditIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </TabPanel>

        {/* This Month Tab */}
        <TabPanel value={tabValue} index={2}>
          {expiringThisMonth.length === 0 ? (
            <Alert severity="success">No documents expiring this month</Alert>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Document</TableCell>
                    <TableCell>Category</TableCell>
                    <TableCell>Expiry Date</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Reference</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {expiringThisMonth.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {doc.title || doc.file_name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip label={doc.category || 'General'} size="small" />
                      </TableCell>
                      <TableCell>
                        {format(new Date(doc.expiry_date), 'MMM dd, yyyy')}
                      </TableCell>
                      <TableCell>{getExpiryChip(doc.days_until_expiry)}</TableCell>
                      <TableCell>
                        {doc.reference_type && (
                          <Typography variant="caption">
                            {doc.reference_type}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <IconButton
                          size="small"
                          onClick={() => handleViewDocument(doc.id)}
                        >
                          <VisibilityIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleEditExpiry(doc.id, doc.expiry_date)}
                        >
                          <EditIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </TabPanel>
      </Paper>

      {/* Edit Expiry Dialog */}
      <Dialog open={editDialog} onClose={() => setEditDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Update Expiry Date</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <TextField
              label="New Expiry Date"
              type="date"
              value={newExpiryDate}
              onChange={(e) => setNewExpiryDate(e.target.value)}
              fullWidth
              InputLabelProps={{
                shrink: true,
              }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialog(false)}>Cancel</Button>
          <Button onClick={handleSaveExpiry} variant="contained">
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
