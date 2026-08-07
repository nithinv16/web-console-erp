'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Stepper,
  Step,
  StepLabel,
  StepContent,
  Button,
  TextField,
  Chip,
  Avatar,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import PendingIcon from '@mui/icons-material/Pending';
import { workflowService, ApprovalRequestWithDetails, ApprovalStep } from '@/lib/services/workflow';
import { formatDate, formatDateTime } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';

interface ApprovalWorkflowProps {
  entityType: string;
  entityId: string;
  onApprovalComplete?: () => void;
}

export default function ApprovalWorkflow({
  entityType,
  entityId,
  onApprovalComplete,
}: ApprovalWorkflowProps) {
  const { user } = useAuth();
  const [approvalRequest, setApprovalRequest] = useState<ApprovalRequestWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionDialog, setActionDialog] = useState<{
    open: boolean;
    action: 'approve' | 'reject' | null;
  }>({ open: false, action: null });
  const [comments, setComments] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    loadApprovalRequest();
  }, [entityType, entityId]);

  const loadApprovalRequest = async () => {
    try {
      setLoading(true);
      setError(null);

      const request = await workflowService.getApprovalRequestByEntity(entityType, entityId);
      setApprovalRequest(request);
    } catch (err: any) {
      console.error('Error loading approval request:', err);
      setError(err.message || 'Failed to load approval request');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!approvalRequest || !user) return;

    try {
      setLoading(true);
      setError(null);

      const result = await workflowService.approveStep(
        approvalRequest.id,
        user.id,
        comments
      );

      setActionDialog({ open: false, action: null });
      setComments('');

      if (result.completed && onApprovalComplete) {
        onApprovalComplete();
      }

      await loadApprovalRequest();
    } catch (err: any) {
      console.error('Error approving:', err);
      setError(err.message || 'Failed to approve');
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!approvalRequest || !user || !rejectionReason.trim()) {
      setError('Please provide a rejection reason');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      await workflowService.rejectApproval(
        approvalRequest.id,
        user.id,
        rejectionReason
      );

      setActionDialog({ open: false, action: null });
      setRejectionReason('');

      if (onApprovalComplete) {
        onApprovalComplete();
      }

      await loadApprovalRequest();
    } catch (err: any) {
      console.error('Error rejecting:', err);
      setError(err.message || 'Failed to reject');
    } finally {
      setLoading(false);
    }
  };

  const getStepIcon = (step: ApprovalStep) => {
    switch (step.status) {
      case 'approved':
        return <CheckCircleIcon color="success" />;
      case 'rejected':
        return <CancelIcon color="error" />;
      case 'pending':
        return <PendingIcon color="action" />;
      default:
        return <PendingIcon color="disabled" />;
    }
  };

  const getStatusColor = (status: string): 'default' | 'success' | 'error' | 'warning' => {
    switch (status) {
      case 'approved':
        return 'success';
      case 'rejected':
        return 'error';
      case 'pending':
        return 'warning';
      default:
        return 'default';
    }
  };

  const canUserApprove = (step: ApprovalStep): boolean => {
    return (
      user?.id === step.approver_id &&
      step.status === 'pending' &&
      approvalRequest?.status === 'pending'
    );
  };

  if (loading && !approvalRequest) {
    return (
      <Paper sx={{ p: 3 }}>
        <Typography>Loading approval workflow...</Typography>
      </Paper>
    );
  }

  if (!approvalRequest) {
    return (
      <Paper sx={{ p: 3 }}>
        <Typography color="text.secondary">No approval workflow found for this item.</Typography>
      </Paper>
    );
  }

  return (
    <Paper sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h6">Approval Workflow</Typography>
        <Chip
          label={approvalRequest.status.toUpperCase()}
          color={getStatusColor(approvalRequest.status)}
          size="small"
        />
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Workflow Information */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="body2" color="text.secondary">
          Requested by: <strong>{approvalRequest.requested_by_user?.full_name}</strong>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Requested at: {formatDateTime(approvalRequest.requested_at)}
        </Typography>
        {approvalRequest.amount && (
          <Typography variant="body2" color="text.secondary">
            Amount: <strong>₹{approvalRequest.amount.toLocaleString()}</strong>
          </Typography>
        )}
        {approvalRequest.notes && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Notes: {approvalRequest.notes}
          </Typography>
        )}
      </Box>

      {/* Approval Steps */}
      <Stepper activeStep={approvalRequest.current_level - 1} orientation="vertical">
        {approvalRequest.steps?.map((step, index) => (
          <Step key={step.id} completed={step.status === 'approved'}>
            <StepLabel
              error={step.status === 'rejected'}
              icon={getStepIcon(step)}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="body2">
                  Level {step.level} - {step.approver?.full_name || 'Unknown'}
                </Typography>
                <Chip
                  label={step.status}
                  size="small"
                  color={getStatusColor(step.status)}
                />
              </Box>
            </StepLabel>
            <StepContent>
              <Box sx={{ mb: 2 }}>
                {step.status === 'approved' && (
                  <Box>
                    <Typography variant="body2" color="success.main">
                      ✓ Approved on {formatDateTime(step.approved_at!)}
                    </Typography>
                    {step.comments && (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        Comments: {step.comments}
                      </Typography>
                    )}
                  </Box>
                )}

                {step.status === 'rejected' && (
                  <Box>
                    <Typography variant="body2" color="error.main">
                      ✗ Rejected on {formatDateTime(step.approved_at!)}
                    </Typography>
                    {step.rejection_reason && (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        Reason: {step.rejection_reason}
                      </Typography>
                    )}
                  </Box>
                )}

                {step.status === 'pending' && canUserApprove(step) && (
                  <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
                    <Button
                      variant="contained"
                      color="success"
                      size="small"
                      startIcon={<CheckCircleIcon />}
                      onClick={() => setActionDialog({ open: true, action: 'approve' })}
                      disabled={loading}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="outlined"
                      color="error"
                      size="small"
                      startIcon={<CancelIcon />}
                      onClick={() => setActionDialog({ open: true, action: 'reject' })}
                      disabled={loading}
                    >
                      Reject
                    </Button>
                  </Box>
                )}

                {step.status === 'pending' && !canUserApprove(step) && (
                  <Typography variant="body2" color="text.secondary">
                    Waiting for approval...
                  </Typography>
                )}
              </Box>
            </StepContent>
          </Step>
        ))}
      </Stepper>

      {/* Action Dialog */}
      <Dialog
        open={actionDialog.open}
        onClose={() => setActionDialog({ open: false, action: null })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          {actionDialog.action === 'approve' ? 'Approve Request' : 'Reject Request'}
        </DialogTitle>
        <DialogContent>
          {actionDialog.action === 'approve' ? (
            <TextField
              fullWidth
              label="Comments (Optional)"
              multiline
              rows={3}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              sx={{ mt: 2 }}
            />
          ) : (
            <TextField
              fullWidth
              label="Rejection Reason *"
              multiline
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              required
              sx={{ mt: 2 }}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActionDialog({ open: false, action: null })}>
            Cancel
          </Button>
          <Button
            onClick={actionDialog.action === 'approve' ? handleApprove : handleReject}
            variant="contained"
            color={actionDialog.action === 'approve' ? 'success' : 'error'}
            disabled={loading || (actionDialog.action === 'reject' && !rejectionReason.trim())}
          >
            {actionDialog.action === 'approve' ? 'Approve' : 'Reject'}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
