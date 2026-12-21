'use client';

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
  Button,
  CircularProgress,
  Alert,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  Menu,
  MenuItem,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Visibility as ViewIcon,
  CheckCircle as PostIcon,
  Undo as ReverseIcon,
  MoreVert as MoreIcon,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { JournalEntry, journalService } from '@/lib/services/journal';
import JournalEntryForm from '@/components/finance/JournalEntryForm';
import { formatCurrency, formatDate } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

export default function JournalEntriesPage() {
  const router = useRouter();
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [menuEntry, setMenuEntry] = useState<JournalEntry | null>(null);

  useEffect(() => {
    if (sellerId) {
      loadEntries();
    }
  }, [user]);

  const loadEntries = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      setError(null);

      const data = await journalService.getJournalEntries(sellerId);
      setEntries(data);
    } catch (err) {
      console.error('Error loading journal entries:', err);
      setError('Failed to load journal entries');
    } finally {
      setLoading(false);
    }
  };

  const handleAddEntry = () => {
    setSelectedEntry(null);
    setFormOpen(true);
  };

  const handleEditEntry = (entry: JournalEntry) => {
    setSelectedEntry(entry);
    setFormOpen(true);
  };

  const handleSaveEntry = async (entry: JournalEntry) => {
    setFormOpen(false);
    await loadEntries();
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, entry: JournalEntry) => {
    setAnchorEl(event.currentTarget);
    setMenuEntry(entry);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setMenuEntry(null);
  };

  const handlePostEntry = async (entry: JournalEntry) => {
    if (!confirm('Post this journal entry? This action cannot be undone.')) return;

    try {
      await journalService.postJournalEntry(entry.id, user!.id);
      await loadEntries();
      handleMenuClose();
    } catch (err: any) {
      console.error('Error posting entry:', err);
      alert(err.message || 'Failed to post entry');
    }
  };

  const handleReverseEntry = async (entry: JournalEntry) => {
    const reason = prompt('Enter reversal reason:');
    if (!reason) return;

    const reversalDate = prompt('Enter reversal date (YYYY-MM-DD):', new Date().toISOString().split('T')[0]);
    if (!reversalDate) return;

    try {
      await journalService.reverseJournalEntry(entry.id, user!.id, reversalDate, reason);
      await loadEntries();
      handleMenuClose();
    } catch (err: any) {
      console.error('Error reversing entry:', err);
      alert(err.message || 'Failed to reverse entry');
    }
  };

  const getStatusColor = (status: string): 'default' | 'success' | 'error' => {
    switch (status) {
      case 'draft': return 'default';
      case 'posted': return 'success';
      case 'reversed': return 'error';
      default: return 'default';
    }
  };

  if (loading && entries.length === 0) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">
          Journal Entries
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleAddEntry}
        >
          New Journal Entry
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Journal #</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Description</TableCell>
                <TableCell align="right">Debit</TableCell>
                <TableCell align="right">Credit</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {entries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center">
                    <Typography variant="body2" color="text.secondary">
                      No journal entries found
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                entries.map((entry) => (
                  <TableRow key={entry.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {entry.journal_number}
                      </Typography>
                    </TableCell>
                    <TableCell>{formatDate(entry.entry_date)}</TableCell>
                    <TableCell>{entry.description}</TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {formatCurrency(entry.total_debit)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight="medium">
                        {formatCurrency(entry.total_credit)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={entry.status}
                        color={getStatusColor(entry.status)}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        onClick={() => router.push(`/finance/journal-entries/${entry.id}`)}
                        title="View"
                      >
                        <ViewIcon />
                      </IconButton>
                      {entry.status === 'draft' && (
                        <IconButton
                          size="small"
                          onClick={() => handleEditEntry(entry)}
                          title="Edit"
                        >
                          <EditIcon />
                        </IconButton>
                      )}
                      <IconButton
                        size="small"
                        onClick={(e) => handleMenuOpen(e, entry)}
                        title="More Actions"
                      >
                        <MoreIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Actions Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
      >
        {menuEntry?.status === 'draft' && (
          <MenuItem onClick={() => menuEntry && handlePostEntry(menuEntry)}>
            <PostIcon sx={{ mr: 1 }} fontSize="small" />
            Post Entry
          </MenuItem>
        )}
        {menuEntry?.status === 'posted' && (
          <MenuItem onClick={() => menuEntry && handleReverseEntry(menuEntry)}>
            <ReverseIcon sx={{ mr: 1 }} fontSize="small" />
            Reverse Entry
          </MenuItem>
        )}
      </Menu>

      {/* Journal Entry Form Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>
          {selectedEntry ? 'Edit Journal Entry' : 'New Journal Entry'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <JournalEntryForm
              journalEntry={selectedEntry}
              onSave={handleSaveEntry}
              onCancel={() => setFormOpen(false)}
            />
          </Box>
        </DialogContent>
      </Dialog>
    </Container>
  );
}
