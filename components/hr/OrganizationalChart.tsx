'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Avatar,
  Chip,
  IconButton,
  Tooltip,
  Paper,
} from '@mui/material';
import { ExpandMore, ExpandLess, Email, Phone } from '@mui/icons-material';
import { employeeService, OrganizationalNode } from '@/lib/services/employee';
import toast from 'react-hot-toast';

interface OrganizationalChartProps {
  companyId: string;
}

interface TreeNodeProps {
  node: OrganizationalNode;
  level: number;
}

function TreeNode({ node, level }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(level < 2); // Auto-expand first 2 levels

  const hasChildren = node.children && node.children.length > 0;

  return (
    <Box sx={{ ml: level > 0 ? 4 : 0, mt: 2 }}>
      <Card
        sx={{
          maxWidth: 300,
          position: 'relative',
          '&:hover': {
            boxShadow: 3,
          },
        }}
      >
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <Avatar
              src={node.profile_photo_url || undefined}
              sx={{ width: 48, height: 48, mr: 2 }}
            >
              {node.first_name[0]}
            </Avatar>
            <Box sx={{ flex: 1 }}>
              <Typography variant="subtitle1" fontWeight="bold">
                {node.first_name} {node.last_name}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                {node.position || 'No position'}
              </Typography>
              <Typography variant="caption" color="textSecondary">
                {node.employee_code}
              </Typography>
            </Box>
            {hasChildren && (
              <IconButton
                size="small"
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? <ExpandLess /> : <ExpandMore />}
              </IconButton>
            )}
          </Box>

          {node.email && (
            <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
              <Email fontSize="small" sx={{ mr: 1, fontSize: 16 }} />
              <Typography variant="caption">{node.email}</Typography>
            </Box>
          )}

          {hasChildren && (
            <Chip
              label={`${node.children!.length} ${
                node.children!.length === 1 ? 'Report' : 'Reports'
              }`}
              size="small"
              sx={{ mt: 1 }}
            />
          )}
        </CardContent>
      </Card>

      {/* Render children */}
      {hasChildren && expanded && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {node.children!.map((child) => (
            <TreeNode key={child.id} node={child} level={level + 1} />
          ))}
        </Box>
      )}
    </Box>
  );
}

export default function OrganizationalChart({ companyId }: OrganizationalChartProps) {
  const [orgData, setOrgData] = useState<OrganizationalNode[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadOrganizationalChart();
  }, [companyId]);

  const loadOrganizationalChart = async () => {
    try {
      setLoading(true);
      const data = await employeeService.getOrganizationalChart(companyId);
      setOrgData(data);
    } catch (error) {
      console.error('Error loading organizational chart:', error);
      toast.error('Failed to load organizational chart');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography>Loading organizational chart...</Typography>
      </Box>
    );
  }

  if (orgData.length === 0) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="textSecondary">
          No organizational data available. Add employees to see the chart.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3, overflowX: 'auto' }}>
      <Typography variant="h5" gutterBottom>
        Organizational Chart
      </Typography>
      <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
        Click on expand/collapse icons to view reporting structure
      </Typography>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {orgData.map((rootNode) => (
          <TreeNode key={rootNode.id} node={rootNode} level={0} />
        ))}
      </Box>
    </Box>
  );
}
