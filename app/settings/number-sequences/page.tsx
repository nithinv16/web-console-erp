'use client'

/**
 * Number Sequence Configuration Page
 * 
 * Allows administrators to configure automatic number generation for various document types
 * Features:
 * - View all number sequences
 * - Create/edit/delete sequences
 * - Configure prefix/suffix with dynamic placeholders
 * - Set padding and increment
 * - Configure reset frequency
 * - Preview number format
 * - View generation history
 * 
 * Requirements: 15.4
 */

import { useState, useEffect } from 'react'
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
  Alert,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
} from '@mui/material'
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Refresh as RefreshIcon,
  ContentCopy as CopyIcon,
  History as HistoryIcon,
  Visibility as PreviewIcon,
  Info as InfoIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import {
  numberSequenceService,
  type NumberSequence,
  type NumberSequenceCreate,
  type NumberSequenceUpdate,
  type ResetFrequency,
  type NumberSequenceHistory,
  type NumberSequencePreview,
} from '@/lib/services/number-sequence'
import toast from 'react-hot-toast'

export default function NumberSequencesPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [sequences, setSequences] = useState<NumberSequence[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false)
  const [editingSequence, setEditingSequence] = useState<NumberSequence | null>(null)
  const [selectedSequence, setSelectedSequence] = useState<NumberSequence | null>(null)
  const [history, setHistory] = useState<NumberSequenceHistory[]>([])
  const [preview, setPreview] = useState<NumberSequencePreview | null>(null)
  const [tabValue, setTabValue] = useState(0)

  // Form state
  const [formData, setFormData] = useState<Partial<NumberSequenceCreate>>({
    sequence_name: '',
    description: '',
    prefix: '',
    suffix: '',
    padding: 6,
    increment_by: 1,
    reset_frequency: 'never',
    is_active: true,
  })

  useEffect(() => {
    if (sellerId) {
      loadSequences()
    }
  }, [user])

  const loadSequences = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      const data = await numberSequenceService.getSequences(sellerId)
      setSequences(data)
    } catch (error) {
      console.error('Error loading sequences:', error)
      toast.error('Failed to load number sequences')
    } finally {
      setLoading(false)
    }
  }

  const handleOpenDialog = (sequence?: NumberSequence) => {
    if (sequence) {
      setEditingSequence(sequence)
      setFormData({
        sequence_name: sequence.sequence_name,
        description: sequence.description || '',
        prefix: sequence.prefix || '',
        suffix: sequence.suffix || '',
        padding: sequence.padding,
        increment_by: sequence.increment_by,
        reset_frequency: sequence.reset_frequency,
        is_active: sequence.is_active,
      })
    } else {
      setEditingSequence(null)
      setFormData({
        sequence_name: '',
        description: '',
        prefix: '',
        suffix: '',
        padding: 6,
        increment_by: 1,
        reset_frequency: 'never',
        is_active: true,
      })
    }
    setDialogOpen(true)
    updatePreview()
  }

  const handleCloseDialog = () => {
    setDialogOpen(false)
    setEditingSequence(null)
    setPreview(null)
  }

  const handleSave = async () => {
    if (!sellerId) return

    try {
      if (editingSequence) {
        await numberSequenceService.updateSequence(editingSequence.id, formData as NumberSequenceUpdate)
        toast.success('Number sequence updated successfully')
      } else {
        await numberSequenceService.createSequence({
          ...formData,
          company_id: sellerId,
        } as NumberSequenceCreate)
        toast.success('Number sequence created successfully')
      }
      handleCloseDialog()
      loadSequences()
    } catch (error: any) {
      console.error('Error saving sequence:', error)
      toast.error(error.message || 'Failed to save number sequence')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this number sequence?')) return

    try {
      await numberSequenceService.deleteSequence(id)
      toast.success('Number sequence deleted successfully')
      loadSequences()
    } catch (error: any) {
      console.error('Error deleting sequence:', error)
      toast.error(error.message || 'Failed to delete number sequence')
    }
  }

  const handleReset = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to reset the sequence "${name}" to 0?`)) return

    try {
      await numberSequenceService.resetSequence(id)
      toast.success('Number sequence reset successfully')
      loadSequences()
    } catch (error: any) {
      console.error('Error resetting sequence:', error)
      toast.error(error.message || 'Failed to reset number sequence')
    }
  }

  const handleDuplicate = async (id: string) => {
    const newName = prompt('Enter a name for the duplicated sequence:')
    if (!newName) return

    try {
      await numberSequenceService.duplicateSequence(id, newName)
      toast.success('Number sequence duplicated successfully')
      loadSequences()
    } catch (error: any) {
      console.error('Error duplicating sequence:', error)
      toast.error(error.message || 'Failed to duplicate number sequence')
    }
  }

  const handleViewHistory = async (sequence: NumberSequence) => {
    try {
      setSelectedSequence(sequence)
      const data = await numberSequenceService.getSequenceHistory(sequence.id)
      setHistory(data)
      setHistoryDialogOpen(true)
    } catch (error) {
      console.error('Error loading history:', error)
      toast.error('Failed to load sequence history')
    }
  }

  const updatePreview = async () => {
    try {
      const previewData = await numberSequenceService.previewSequence(
        formData.prefix,
        formData.suffix,
        formData.padding || 6
      )
      setPreview(previewData)
    } catch (error) {
      console.error('Error generating preview:', error)
    }
  }

  useEffect(() => {
    if (dialogOpen) {
      updatePreview()
    }
  }, [formData.prefix, formData.suffix, formData.padding])

  const placeholders = numberSequenceService.getAvailablePlaceholders()

  const getResetFrequencyLabel = (frequency: ResetFrequency): string => {
    const labels: Record<ResetFrequency, string> = {
      never: 'Never',
      daily: 'Daily',
      monthly: 'Monthly',
      yearly: 'Yearly',
      fiscal_year: 'Fiscal Year',
    }
    return labels[frequency]
  }

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>Loading...</Typography>
      </Box>
    )
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Number Sequences</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Add Sequence
        </Button>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        Number sequences automatically generate unique numbers for documents like purchase orders, invoices, etc.
        Use placeholders like {'{YYYY}'}, {'{MM}'}, {'{DD}'} in prefix/suffix for dynamic values.
      </Alert>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Sequence Name</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Format</TableCell>
              <TableCell>Current Value</TableCell>
              <TableCell>Reset Frequency</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sequences.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center">
                  <Typography color="textSecondary">
                    No number sequences configured. Click &quot;Add Sequence&quot; to create one.
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              sequences.map((sequence) => (
                <TableRow key={sequence.id}>
                  <TableCell>
                    <Typography variant="body2" fontWeight="medium">
                      {sequence.sequence_name}
                    </Typography>
                  </TableCell>
                  <TableCell>{sequence.description || '-'}</TableCell>
                  <TableCell>
                    <Typography variant="body2" fontFamily="monospace">
                      {sequence.prefix || ''}
                      {'#'.repeat(sequence.padding)}
                      {sequence.suffix || ''}
                    </Typography>
                  </TableCell>
                  <TableCell>{sequence.current_value}</TableCell>
                  <TableCell>{getResetFrequencyLabel(sequence.reset_frequency)}</TableCell>
                  <TableCell>
                    <Chip
                      label={sequence.is_active ? 'Active' : 'Inactive'}
                      color={sequence.is_active ? 'success' : 'default'}
                      size="small"
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="View History">
                      <IconButton size="small" onClick={() => handleViewHistory(sequence)}>
                        <HistoryIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Edit">
                      <IconButton size="small" onClick={() => handleOpenDialog(sequence)}>
                        <EditIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Duplicate">
                      <IconButton size="small" onClick={() => handleDuplicate(sequence.id)}>
                        <CopyIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Reset to 0">
                      <IconButton
                        size="small"
                        onClick={() => handleReset(sequence.id, sequence.sequence_name)}
                      >
                        <RefreshIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <IconButton size="small" onClick={() => handleDelete(sequence.id)}>
                        <DeleteIcon />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          {editingSequence ? 'Edit Number Sequence' : 'Create Number Sequence'}
        </DialogTitle>
        <DialogContent>
          <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ mb: 2 }}>
            <Tab label="Basic Settings" />
            <Tab label="Format & Preview" />
          </Tabs>

          {tabValue === 0 && (
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Sequence Name"
                  value={formData.sequence_name}
                  onChange={(e) =>
                    setFormData({ ...formData, sequence_name: e.target.value.toLowerCase() })
                  }
                  disabled={!!editingSequence}
                  helperText="Unique identifier (lowercase, numbers, underscores only)"
                  required
                />
              </Grid>

              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  multiline
                  rows={2}
                />
              </Grid>

              <Grid item xs={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Padding"
                  value={formData.padding}
                  onChange={(e) =>
                    setFormData({ ...formData, padding: parseInt(e.target.value) || 6 })
                  }
                  inputProps={{ min: 1, max: 15 }}
                  helperText="Number of digits (1-15)"
                  required
                />
              </Grid>

              <Grid item xs={6}>
                <TextField
                  fullWidth
                  type="number"
                  label="Increment By"
                  value={formData.increment_by}
                  onChange={(e) =>
                    setFormData({ ...formData, increment_by: parseInt(e.target.value) || 1 })
                  }
                  inputProps={{ min: 1 }}
                  helperText="Increment value"
                  required
                />
              </Grid>

              <Grid item xs={12}>
                <FormControl fullWidth>
                  <InputLabel>Reset Frequency</InputLabel>
                  <Select
                    value={formData.reset_frequency}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        reset_frequency: e.target.value as ResetFrequency,
                      })
                    }
                    label="Reset Frequency"
                  >
                    <MenuItem value="never">Never</MenuItem>
                    <MenuItem value="daily">Daily</MenuItem>
                    <MenuItem value="monthly">Monthly</MenuItem>
                    <MenuItem value="yearly">Yearly</MenuItem>
                    <MenuItem value="fiscal_year">Fiscal Year</MenuItem>
                  </Select>
                  <FormHelperText>When to reset the counter to 0</FormHelperText>
                </FormControl>
              </Grid>

              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.is_active}
                      onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    />
                  }
                  label="Active"
                />
              </Grid>
            </Grid>
          )}

          {tabValue === 1 && (
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Prefix"
                  value={formData.prefix}
                  onChange={(e) => setFormData({ ...formData, prefix: e.target.value })}
                  helperText="Text before the number (max 20 characters)"
                  inputProps={{ maxLength: 20 }}
                />
              </Grid>

              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Suffix"
                  value={formData.suffix}
                  onChange={(e) => setFormData({ ...formData, suffix: e.target.value })}
                  helperText="Text after the number (max 20 characters)"
                  inputProps={{ maxLength: 20 }}
                />
              </Grid>

              <Grid item xs={12}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle2" gutterBottom>
                      Available Placeholders
                    </Typography>
                    <List dense>
                      {placeholders.map((p) => (
                        <ListItem key={p.placeholder}>
                          <ListItemText
                            primary={
                              <Typography variant="body2" fontFamily="monospace">
                                {p.placeholder}
                              </Typography>
                            }
                            secondary={`${p.description} (e.g., ${p.example})`}
                          />
                        </ListItem>
                      ))}
                    </List>
                  </CardContent>
                </Card>
              </Grid>

              {preview && (
                <Grid item xs={12}>
                  <Card variant="outlined" sx={{ bgcolor: 'primary.50' }}>
                    <CardContent>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                        <PreviewIcon color="primary" />
                        <Typography variant="subtitle2">Preview</Typography>
                      </Box>
                      <Typography variant="body2" color="textSecondary" gutterBottom>
                        Format: <code>{preview.format}</code>
                      </Typography>
                      <Typography variant="body2" color="textSecondary">
                        Examples:
                      </Typography>
                      {preview.examples.map((example, index) => (
                        <Typography
                          key={index}
                          variant="body1"
                          fontFamily="monospace"
                          sx={{ ml: 2 }}
                        >
                          {example}
                        </Typography>
                      ))}
                    </CardContent>
                  </Card>
                </Grid>
              )}
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={!formData.sequence_name || !formData.padding}
          >
            {editingSequence ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* History Dialog */}
      <Dialog
        open={historyDialogOpen}
        onClose={() => setHistoryDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Number Sequence History: {selectedSequence?.sequence_name}
        </DialogTitle>
        <DialogContent>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Generated Number</TableCell>
                  <TableCell>Generated At</TableCell>
                  <TableCell>Reference Type</TableCell>
                  <TableCell>Reference ID</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} align="center">
                      <Typography color="textSecondary">No history available</Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  history.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Typography variant="body2" fontFamily="monospace">
                          {item.generated_number}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {new Date(item.generated_at).toLocaleString()}
                      </TableCell>
                      <TableCell>{item.reference_type || '-'}</TableCell>
                      <TableCell>
                        <Typography variant="body2" fontFamily="monospace" fontSize="0.75rem">
                          {item.reference_id ? item.reference_id.slice(0, 8) + '...' : '-'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
