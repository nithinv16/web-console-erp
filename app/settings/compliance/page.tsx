'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Container,
  Typography,
  Paper,
  Tabs,
  Tab,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  IconButton,
  Tooltip,
  Grid,
  Card,
  CardContent,
  FormControl,
  InputLabel,
  Select,
  MenuItem
} from '@mui/material'
import {
  Download as DownloadIcon,
  Delete as DeleteIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Refresh as RefreshIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Visibility as VisibilityIcon
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import ComplianceService from '@/lib/services/compliance'
import type {
  DataExportRequest,
  DataDeletionRequest,
  ConsentRecord,
  DataRetentionPolicy,
  PrivacyPolicyVersion
} from '@/lib/services/compliance'

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`compliance-tabpanel-${index}`}
      aria-labelledby={`compliance-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

export default function CompliancePage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [tabValue, setTabValue] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Data Export
  const [exportRequests, setExportRequests] = useState<DataExportRequest[]>([])
  const [exportDialogOpen, setExportDialogOpen] = useState(false)
  const [selectedUserId, setSelectedUserId] = useState('')

  // Data Deletion
  const [deletionRequests, setDeletionRequests] = useState<DataDeletionRequest[]>([])
  const [deletionDialogOpen, setDeletionDialogOpen] = useState(false)
  const [deletionReason, setDeletionReason] = useState('')
  const [approvalDialogOpen, setApprovalDialogOpen] = useState(false)
  const [selectedDeletionRequest, setSelectedDeletionRequest] = useState<DataDeletionRequest | null>(null)

  // Consents
  const [consents, setConsents] = useState<ConsentRecord[]>([])

  // Retention Policies
  const [retentionPolicies, setRetentionPolicies] = useState<DataRetentionPolicy[]>([])
  const [policyDialogOpen, setPolicyDialogOpen] = useState(false)
  const [newPolicy, setNewPolicy] = useState({
    dataType: '',
    retentionPeriodDays: 365,
    deletionMethod: 'soft_delete' as DataRetentionPolicy['deletion_method']
  })

  // Privacy Policy
  const [privacyPolicyVersions, setPrivacyPolicyVersions] = useState<PrivacyPolicyVersion[]>([])
  const [policyVersionDialogOpen, setPolicyVersionDialogOpen] = useState(false)
  const [newPolicyVersion, setNewPolicyVersion] = useState({
    version: '',
    content: '',
    effectiveDate: new Date().toISOString().split('T')[0]
  })

  const complianceService = new ComplianceService()

  useEffect(() => {
    loadData()
  }, [tabValue])

  const loadData = async () => {
    setLoading(true)
    setError(null)

    try {
      switch (tabValue) {
        case 0: // Data Export
          const exports = await complianceService.getDataExportRequests()
          setExportRequests(exports)
          break
        case 1: // Data Deletion
          const deletions = await complianceService.getDeletionRequests()
          setDeletionRequests(deletions)
          break
        case 2: // Consents
          if (user?.id) {
            const userConsents = await complianceService.getUserConsents(user.id)
            setConsents(userConsents)
          }
          break
        case 3: // Retention Policies
          if (sellerId) {
            const policies = await complianceService.getRetentionPolicies(sellerId)
            setRetentionPolicies(policies)
          }
          break
        case 4: // Privacy Policy
          const versions = await complianceService.getPrivacyPolicyVersions()
          setPrivacyPolicyVersions(versions)
          break
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleRequestDataExport = async () => {
    if (!user?.id) return

    setLoading(true)
    setError(null)

    try {
      const result = await complianceService.requestDataExport(
        selectedUserId || user.id,
        user.id
      )

      if (result.success) {
        setSuccess('Data export request submitted successfully')
        setExportDialogOpen(false)
        loadData()
      } else {
        setError(result.error || 'Failed to request data export')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleRequestDataDeletion = async () => {
    if (!user?.id) return

    setLoading(true)
    setError(null)

    try {
      const result = await complianceService.requestDataDeletion(
        selectedUserId || user.id,
        deletionReason,
        user.id
      )

      if (result.success) {
        setSuccess('Data deletion request submitted successfully')
        setDeletionDialogOpen(false)
        setDeletionReason('')
        loadData()
      } else {
        setError(result.error || 'Failed to request data deletion')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleApproveDeletion = async () => {
    if (!selectedDeletionRequest || !user?.id) return

    setLoading(true)
    setError(null)

    try {
      const result = await complianceService.approveDeletionRequest(
        selectedDeletionRequest.id,
        user.id
      )

      if (result.success) {
        setSuccess('Deletion request approved and processing started')
        setApprovalDialogOpen(false)
        setSelectedDeletionRequest(null)
        loadData()
      } else {
        setError(result.error || 'Failed to approve deletion request')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleRejectDeletion = async (reason: string) => {
    if (!selectedDeletionRequest) return

    setLoading(true)
    setError(null)

    try {
      const result = await complianceService.rejectDeletionRequest(
        selectedDeletionRequest.id,
        reason
      )

      if (result.success) {
        setSuccess('Deletion request rejected')
        setApprovalDialogOpen(false)
        setSelectedDeletionRequest(null)
        loadData()
      } else {
        setError(result.error || 'Failed to reject deletion request')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateRetentionPolicy = async () => {
    if (!sellerId) return

    setLoading(true)
    setError(null)

    try {
      const result = await complianceService.createRetentionPolicy(
        sellerId,
        newPolicy.dataType,
        newPolicy.retentionPeriodDays,
        newPolicy.deletionMethod
      )

      if (result.success) {
        setSuccess('Retention policy created successfully')
        setPolicyDialogOpen(false)
        setNewPolicy({
          dataType: '',
          retentionPeriodDays: 365,
          deletionMethod: 'soft_delete'
        })
        loadData()
      } else {
        setError(result.error || 'Failed to create retention policy')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleCreatePrivacyPolicyVersion = async () => {
    setLoading(true)
    setError(null)

    try {
      const result = await complianceService.createPrivacyPolicyVersion(
        newPolicyVersion.version,
        newPolicyVersion.content,
        newPolicyVersion.effectiveDate
      )

      if (result.success) {
        setSuccess('Privacy policy version created successfully')
        setPolicyVersionDialogOpen(false)
        setNewPolicyVersion({
          version: '',
          content: '',
          effectiveDate: new Date().toISOString().split('T')[0]
        })
        loadData()
      } else {
        setError(result.error || 'Failed to create privacy policy version')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleApplyRetentionPolicies = async () => {
    if (!sellerId) return

    setLoading(true)
    setError(null)

    try {
      const result = await complianceService.applyRetentionPolicies(sellerId)

      if (result.success) {
        setSuccess(`Retention policies applied. ${result.deletedCount} records deleted.`)
      } else {
        setError(result.error || 'Failed to apply retention policies')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'success'
      case 'processing':
        return 'info'
      case 'failed':
      case 'rejected':
        return 'error'
      default:
        return 'default'
    }
  }

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 4 }}>
        <Typography variant="h4" gutterBottom>
          Compliance & Privacy Management
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          Manage GDPR compliance, data privacy, and regulatory requirements
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
            {success}
          </Alert>
        )}

        <Paper sx={{ width: '100%' }}>
          <Tabs
            value={tabValue}
            onChange={(e, newValue) => setTabValue(newValue)}
            aria-label="compliance tabs"
          >
            <Tab label="Data Export" />
            <Tab label="Data Deletion" />
            <Tab label="Consents" />
            <Tab label="Retention Policies" />
            <Tab label="Privacy Policy" />
          </Tabs>

          {/* Data Export Tab */}
          <TabPanel value={tabValue} index={0}>
            <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="h6">Data Export Requests (GDPR)</Typography>
              <Box>
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={loadData}
                  sx={{ mr: 1 }}
                >
                  Refresh
                </Button>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setExportDialogOpen(true)}
                >
                  Request Export
                </Button>
              </Box>
            </Box>

            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Request Date</TableCell>
                    <TableCell>User ID</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Completed Date</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {exportRequests.map((request) => (
                    <TableRow key={request.user_id + request.request_date}>
                      <TableCell>
                        {new Date(request.request_date).toLocaleString()}
                      </TableCell>
                      <TableCell>{request.user_id}</TableCell>
                      <TableCell>
                        <Chip
                          label={request.status}
                          color={getStatusColor(request.status)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        {request.completed_date
                          ? new Date(request.completed_date).toLocaleString()
                          : '-'}
                      </TableCell>
                      <TableCell>
                        {request.status === 'completed' && (
                          <Tooltip title="Download Export">
                            <IconButton size="small">
                              <DownloadIcon />
                            </IconButton>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {exportRequests.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        No export requests found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Data Deletion Tab */}
          <TabPanel value={tabValue} index={1}>
            <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="h6">Data Deletion Requests (Right to be Forgotten)</Typography>
              <Box>
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={loadData}
                  sx={{ mr: 1 }}
                >
                  Refresh
                </Button>
                <Button
                  variant="contained"
                  color="error"
                  startIcon={<DeleteIcon />}
                  onClick={() => setDeletionDialogOpen(true)}
                >
                  Request Deletion
                </Button>
              </Box>
            </Box>

            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Request Date</TableCell>
                    <TableCell>User ID</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Reason</TableCell>
                    <TableCell>Approved By</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {deletionRequests.map((request) => (
                    <TableRow key={request.user_id + request.request_date}>
                      <TableCell>
                        {new Date(request.request_date).toLocaleString()}
                      </TableCell>
                      <TableCell>{request.user_id}</TableCell>
                      <TableCell>
                        <Chip
                          label={request.status}
                          color={getStatusColor(request.status)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>{request.reason || '-'}</TableCell>
                      <TableCell>{request.approved_by || '-'}</TableCell>
                      <TableCell>
                        {request.status === 'pending' && (
                          <>
                            <Tooltip title="Approve">
                              <IconButton
                                size="small"
                                color="success"
                                onClick={() => {
                                  setSelectedDeletionRequest(request)
                                  setApprovalDialogOpen(true)
                                }}
                              >
                                <CheckCircleIcon />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Reject">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => {
                                  setSelectedDeletionRequest(request)
                                  handleRejectDeletion('Rejected by admin')
                                }}
                              >
                                <CancelIcon />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {deletionRequests.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} align="center">
                        No deletion requests found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Consents Tab */}
          <TabPanel value={tabValue} index={2}>
            <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="h6">User Consents</Typography>
              <Button
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={loadData}
              >
                Refresh
              </Button>
            </Box>

            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Consent Type</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Version</TableCell>
                    <TableCell>IP Address</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {consents.map((consent) => (
                    <TableRow key={consent.id}>
                      <TableCell>{consent.consent_type}</TableCell>
                      <TableCell>
                        <Chip
                          label={consent.consent_given ? 'Given' : 'Denied'}
                          color={consent.consent_given ? 'success' : 'error'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        {new Date(consent.consent_date).toLocaleString()}
                      </TableCell>
                      <TableCell>{consent.version || '-'}</TableCell>
                      <TableCell>{consent.ip_address || '-'}</TableCell>
                    </TableRow>
                  ))}
                  {consents.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        No consent records found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Retention Policies Tab */}
          <TabPanel value={tabValue} index={3}>
            <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="h6">Data Retention Policies</Typography>
              <Box>
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={loadData}
                  sx={{ mr: 1 }}
                >
                  Refresh
                </Button>
                <Button
                  variant="outlined"
                  color="warning"
                  onClick={handleApplyRetentionPolicies}
                  sx={{ mr: 1 }}
                >
                  Apply Policies
                </Button>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setPolicyDialogOpen(true)}
                >
                  Add Policy
                </Button>
              </Box>
            </Box>

            <Grid container spacing={2}>
              {retentionPolicies.map((policy) => (
                <Grid item xs={12} md={6} key={policy.id}>
                  <Card>
                    <CardContent>
                      <Typography variant="h6" gutterBottom>
                        {policy.data_type}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Retention Period: {policy.retention_period_days} days
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Deletion Method: {policy.deletion_method}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Status: {policy.is_active ? 'Active' : 'Inactive'}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
              {retentionPolicies.length === 0 && (
                <Grid item xs={12}>
                  <Alert severity="info">
                    No retention policies configured. Add policies to automatically manage data lifecycle.
                  </Alert>
                </Grid>
              )}
            </Grid>
          </TabPanel>

          {/* Privacy Policy Tab */}
          <TabPanel value={tabValue} index={4}>
            <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="h6">Privacy Policy Versions</Typography>
              <Box>
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={loadData}
                  sx={{ mr: 1 }}
                >
                  Refresh
                </Button>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setPolicyVersionDialogOpen(true)}
                >
                  New Version
                </Button>
              </Box>
            </Box>

            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Version</TableCell>
                    <TableCell>Effective Date</TableCell>
                    <TableCell>Current</TableCell>
                    <TableCell>Created</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {privacyPolicyVersions.map((version) => (
                    <TableRow key={version.id}>
                      <TableCell>{version.version}</TableCell>
                      <TableCell>
                        {new Date(version.effective_date).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        {version.is_current && (
                          <Chip label="Current" color="primary" size="small" />
                        )}
                      </TableCell>
                      <TableCell>
                        {new Date(version.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Tooltip title="View">
                          <IconButton size="small">
                            <VisibilityIcon />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                  {privacyPolicyVersions.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        No privacy policy versions found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
        </Paper>

        {/* Export Request Dialog */}
        <Dialog open={exportDialogOpen} onClose={() => setExportDialogOpen(false)}>
          <DialogTitle>Request Data Export</DialogTitle>
          <DialogContent>
            <Typography variant="body2" paragraph>
              Request a complete export of your personal data in compliance with GDPR Article 15.
            </Typography>
            <TextField
              fullWidth
              label="User ID (optional)"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              helperText="Leave empty to export your own data"
              sx={{ mt: 2 }}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setExportDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleRequestDataExport} variant="contained">
              Request Export
            </Button>
          </DialogActions>
        </Dialog>

        {/* Deletion Request Dialog */}
        <Dialog open={deletionDialogOpen} onClose={() => setDeletionDialogOpen(false)}>
          <DialogTitle>Request Data Deletion</DialogTitle>
          <DialogContent>
            <Typography variant="body2" paragraph>
              Request deletion of your personal data (Right to be Forgotten - GDPR Article 17).
            </Typography>
            <TextField
              fullWidth
              label="User ID (optional)"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              helperText="Leave empty to delete your own data"
              sx={{ mt: 2, mb: 2 }}
            />
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Reason for Deletion"
              value={deletionReason}
              onChange={(e) => setDeletionReason(e.target.value)}
              required
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeletionDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={handleRequestDataDeletion}
              variant="contained"
              color="error"
              disabled={!deletionReason}
            >
              Request Deletion
            </Button>
          </DialogActions>
        </Dialog>

        {/* Approval Dialog */}
        <Dialog open={approvalDialogOpen} onClose={() => setApprovalDialogOpen(false)}>
          <DialogTitle>Approve Data Deletion</DialogTitle>
          <DialogContent>
            <Typography variant="body2" paragraph>
              Are you sure you want to approve this data deletion request? This action cannot be undone.
            </Typography>
            {selectedDeletionRequest && (
              <Box>
                <Typography variant="body2">
                  <strong>User ID:</strong> {selectedDeletionRequest.user_id}
                </Typography>
                <Typography variant="body2">
                  <strong>Reason:</strong> {selectedDeletionRequest.reason}
                </Typography>
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setApprovalDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleApproveDeletion} variant="contained" color="error">
              Approve Deletion
            </Button>
          </DialogActions>
        </Dialog>

        {/* Retention Policy Dialog */}
        <Dialog open={policyDialogOpen} onClose={() => setPolicyDialogOpen(false)}>
          <DialogTitle>Create Retention Policy</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth
              label="Data Type"
              value={newPolicy.dataType}
              onChange={(e) => setNewPolicy({ ...newPolicy, dataType: e.target.value })}
              sx={{ mt: 2, mb: 2 }}
              required
            />
            <TextField
              fullWidth
              type="number"
              label="Retention Period (days)"
              value={newPolicy.retentionPeriodDays}
              onChange={(e) =>
                setNewPolicy({ ...newPolicy, retentionPeriodDays: parseInt(e.target.value) })
              }
              sx={{ mb: 2 }}
              required
            />
            <FormControl fullWidth>
              <InputLabel>Deletion Method</InputLabel>
              <Select
                value={newPolicy.deletionMethod}
                onChange={(e) =>
                  setNewPolicy({
                    ...newPolicy,
                    deletionMethod: e.target.value as DataRetentionPolicy['deletion_method']
                  })
                }
              >
                <MenuItem value="soft_delete">Soft Delete</MenuItem>
                <MenuItem value="hard_delete">Hard Delete</MenuItem>
                <MenuItem value="anonymize">Anonymize</MenuItem>
              </Select>
            </FormControl>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setPolicyDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={handleCreateRetentionPolicy}
              variant="contained"
              disabled={!newPolicy.dataType}
            >
              Create Policy
            </Button>
          </DialogActions>
        </Dialog>

        {/* Privacy Policy Version Dialog */}
        <Dialog
          open={policyVersionDialogOpen}
          onClose={() => setPolicyVersionDialogOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>Create Privacy Policy Version</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth
              label="Version"
              value={newPolicyVersion.version}
              onChange={(e) =>
                setNewPolicyVersion({ ...newPolicyVersion, version: e.target.value })
              }
              sx={{ mt: 2, mb: 2 }}
              required
            />
            <TextField
              fullWidth
              type="date"
              label="Effective Date"
              value={newPolicyVersion.effectiveDate}
              onChange={(e) =>
                setNewPolicyVersion({ ...newPolicyVersion, effectiveDate: e.target.value })
              }
              sx={{ mb: 2 }}
              InputLabelProps={{ shrink: true }}
              required
            />
            <TextField
              fullWidth
              multiline
              rows={10}
              label="Policy Content"
              value={newPolicyVersion.content}
              onChange={(e) =>
                setNewPolicyVersion({ ...newPolicyVersion, content: e.target.value })
              }
              required
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setPolicyVersionDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={handleCreatePrivacyPolicyVersion}
              variant="contained"
              disabled={!newPolicyVersion.version || !newPolicyVersion.content}
            >
              Create Version
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Container>
  )
}
