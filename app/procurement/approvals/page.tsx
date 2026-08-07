// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Button,
  Tabs,
  Tab,
  Alert,
} from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import { useRouter } from 'next/navigation';
import { workflowService, ApprovalRequestWithDetails } from '@/lib/services/workflow';
import { formatCurrency, formatDateTime } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';

export default function ApprovalsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [approvals, setApprovals] = useState<ApprovalRequestWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTab, setSelectedTab] = useState(0);

  useEffect(() => {
    if (user) {
      loadApprovals();
    }
  }, [user, selectedTab]);

  const loadApprovals = async () => {
    if (!user) return;

    try {
      setLoading(true);
      setError(null);

      const status = selectedTab === 0 ? 'pending' : selectedTab === 1 ? 'approved' : 'rejected';
      const data = await workflowService.getApprovalRequestsForUser(user.id, status as any);
      setApprovals(data);
    } catch (err: any) {
      console.error('Error loading approvals:', err);
      setError(err.message || 'Failed to load approvals');
    } finally {
      setLoading(false);
    }
  };

  const handleView = (approval: ApprovalRequestWithDetails) => {
    // Navigate to the entity detail page
    switch (approval.entity_type) {
      case 'purchase_order':
        router.push(`/procurement/purchase-orders/${approval.entity_id}`);
        break;
      case 'purchase_requisition':
        router.push(`/procurement/requisitions/${approval.entity_id}`);
        break;
      default:
        console.warn('Unknown entity type:', approval.entity_type);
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

  const getEntityTypeLabel = (entityType: string): string => {
    switch (entityType) {
      case 'purchase_order':
        return 'Purchase Order';
      case 'purchase_requisition':
        return 'Purchase Requisition';
      case 'sales_order':
        return 'Sales Order';
      case 'expense':
        return 'Expense';
      case 'leave_request':
        return 'Leave Request';
      default:
        return entityType;
    }
  };

  const getCurrentUserStep = (approval: ApprovalRequestWithDetails) => {
    if (!user || !approval.steps) return null;
    return approval.steps.find((step) => step.approver_id === user.id);
  };

  const canApprove = (approval: ApprovalRequestWithDetails): boolean => {
    const userStep = getCurrentUserStep(approval);
    return (
      userStep?.status === 'pending' &&
      approval.status === 'pending' &&
      approval.current_level === userStep.level
    );
  };

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1">
          Pending Approvals
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Review and approve pending requests
        </Typography>
      </Box>

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={selectedTab} onChange={(_, newValue) => setSelectedTab(newValue)}>
          <Tab label="Pending" />
          <Tab label="Approved" />
          <Tab label="Rejected" />
        </Tabs>
      </Paper>

      {/* Approvals Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Type</TableCell>
              <TableCell>Number</TableCell>
              <TableCell>Requested By</TableCell>
              <TableCell>Requested At</TableCell>
              <TableCell align="right">Amount</TableCell>
              <TableCell>Level</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  Loading...
                </TableCell>
              </TableRow>
            ) : approvals.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  No approvals found
                </TableCell>
              </TableRow>
            ) : (
              approvals.map((approval) => {
                const userStep = getCurrentUserStep(approval);
                return (
                  <TableRow key={approval.id} hover>
                    <TableCell>
                      <Typography variant="body2">
                        {getEntityTypeLabel(approval.entity_type)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {approval.entity_number}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {approval.requested_by_user?.full_name || 'Unknown'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {formatDateTime(approval.requested_at)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {approval.amount ? (
                        <Typography variant="body2" fontWeight="medium">
                          {formatCurrency(approval.amount)}
                        </Typography>
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {approval.current_level} / {approval.total_levels}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        <Chip
                          label={approval.status.toUpperCase()}
                          color={getStatusColor(approval.status)}
                          size="small"
                        />
                        {userStep && (
                          <Chip
                            label={`Your: ${userStep.status}`}
                            size="small"
                            variant="outlined"
                            color={getStatusColor(userStep.status)}
                          />
                        )}
                      </Box>
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        onClick={() => handleView(approval)}
                        title="View Details"
                      >
                        <VisibilityIcon fontSize="small" />
                      </IconButton>
                      {canApprove(approval) && (
                        <Chip
                          label="Action Required"
                          color="warning"
                          size="small"
                          sx={{ ml: 1 }}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}
