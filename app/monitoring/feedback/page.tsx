// @ts-nocheck
'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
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
  Chip,
  IconButton,
  Alert,
  CircularProgress,
  Grid,
  Tabs,
  Tab
} from '@mui/material'
import {
  Add as AddIcon,
  Edit as EditIcon,
  CheckCircle as CheckCircleIcon
} from '@mui/icons-material'
import { PostDeploymentMonitoringService } from '@/lib/services/post-deployment-monitoring'
import type { UserFeedback } from '@/lib/services/post-deployment-monitoring'

export default function UserFeedbackPage() {
  const [feedbacks, setFeedbacks] = useState<UserFeedback[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectedTab, setSelectedTab] = useState(0)
  const [formData, setFormData] = useState({
    feedback_type: 'bug' as 'bug' | 'feature_request' | 'improvement' | 'praise' | 'complaint',
    category: '',
    title: '',
    description: '',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'critical'
  })

  const loadFeedback = async () => {
    try {
      setLoading(true)
      setError(null)

      const statusFilter = selectedTab === 0 ? 'new' :
                          selectedTab === 1 ? 'in_progress' :
                          selectedTab === 2 ? 'resolved' : undefined

      const data = await PostDeploymentMonitoringService.getFeedback({
        status: statusFilter
      })

      setFeedbacks(data)
    } catch (err) {
      console.error('Error loading feedback:', err)
      setError('Failed to load feedback')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFeedback()
  }, [selectedTab])

  const handleSubmit = async () => {
    try {
      await PostDeploymentMonitoringService.submitFeedback(formData)
      setDialogOpen(false)
      setFormData({
        feedback_type: 'bug',
        category: '',
        title: '',
        description: '',
        priority: 'medium'
      })
      loadFeedback()
    } catch (err) {
      console.error('Error submitting feedback:', err)
      setError('Failed to submit feedback')
    }
  }

  const handleStatusChange = async (feedbackId: string, newStatus: string) => {
    try {
      await PostDeploymentMonitoringService.updateFeedbackStatus(feedbackId, newStatus)
      loadFeedback()
    } catch (err) {
      console.error('Error updating feedback status:', err)
      setError('Failed to update feedback status')
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'error'
      case 'high': return 'warning'
      case 'medium': return 'info'
      default: return 'default'
    }
  }

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'bug': return 'error'
      case 'feature_request': return 'primary'
      case 'improvement': return 'info'
      case 'praise': return 'success'
      default: return 'default'
    }
  }

  return (
    <Box p={3}>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">User Feedback</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setDialogOpen(true)}
        >
          Submit Feedback
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Tabs */}
      <Card sx={{ mb: 3 }}>
        <Tabs value={selectedTab} onChange={(_, v) => setSelectedTab(v)}>
          <Tab label="New" />
          <Tab label="In Progress" />
          <Tab label="Resolved" />
          <Tab label="All" />
        </Tabs>
      </Card>

      {/* Feedback List */}
      <Card>
        <CardContent>
          {loading ? (
            <Box display="flex" justifyContent="center" p={3}>
              <CircularProgress />
            </Box>
          ) : feedbacks.length === 0 ? (
            <Alert severity="info">No feedback found</Alert>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Title</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Priority</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Created</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {feedbacks.map((feedback) => (
                    <TableRow key={feedback.id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {feedback.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {feedback.description.substring(0, 100)}
                          {feedback.description.length > 100 && '...'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={feedback.feedback_type.replace('_', ' ')}
                          size="small"
                          color={getTypeColor(feedback.feedback_type)}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={feedback.priority}
                          size="small"
                          color={getPriorityColor(feedback.priority)}
                        />
                      </TableCell>
                      <TableCell>
                        <FormControl size="small" sx={{ minWidth: 120 }}>
                          <Select
                            value={feedback.status}
                            onChange={(e) => handleStatusChange(feedback.id!, e.target.value)}
                          >
                            <MenuItem value="new">New</MenuItem>
                            <MenuItem value="acknowledged">Acknowledged</MenuItem>
                            <MenuItem value="in_progress">In Progress</MenuItem>
                            <MenuItem value="resolved">Resolved</MenuItem>
                            <MenuItem value="closed">Closed</MenuItem>
                          </Select>
                        </FormControl>
                      </TableCell>
                      <TableCell>
                        {new Date(feedback.created_at!).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <IconButton size="small">
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Submit Feedback Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Submit Feedback</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Feedback Type</InputLabel>
                <Select
                  value={formData.feedback_type}
                  label="Feedback Type"
                  onChange={(e) => setFormData({ ...formData, feedback_type: e.target.value as any })}
                >
                  <MenuItem value="bug">Bug Report</MenuItem>
                  <MenuItem value="feature_request">Feature Request</MenuItem>
                  <MenuItem value="improvement">Improvement</MenuItem>
                  <MenuItem value="praise">Praise</MenuItem>
                  <MenuItem value="complaint">Complaint</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Priority</InputLabel>
                <Select
                  value={formData.priority}
                  label="Priority"
                  onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                >
                  <MenuItem value="low">Low</MenuItem>
                  <MenuItem value="medium">Medium</MenuItem>
                  <MenuItem value="high">High</MenuItem>
                  <MenuItem value="critical">Critical</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Category (Optional)"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                required
                label="Title"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                required
                multiline
                rows={4}
                label="Description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={!formData.title || !formData.description}
          >
            Submit
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
