'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  InputAdornment,
  Grid,
  Avatar,
  Chip,
  IconButton,
  Tooltip,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Paper,
  Button,
} from '@mui/material';
import {
  Search,
  Email,
  Phone,
  Business,
  Person,
  FilterList,
} from '@mui/icons-material';
import { employeeService } from '@/lib/services/employee';
import type { Employee } from '@/types/erp';
import toast from 'react-hot-toast';

interface EmployeeDirectoryProps {
  companyId: string;
}

export default function EmployeeDirectory({ companyId }: EmployeeDirectoryProps) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [filteredEmployees, setFilteredEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [departments, setDepartments] = useState<any[]>([]);

  useEffect(() => {
    loadEmployees();
  }, [companyId]);

  useEffect(() => {
    filterEmployees();
  }, [employees, searchTerm, departmentFilter]);

  const loadEmployees = async () => {
    try {
      setLoading(true);
      const data = await employeeService.getEmployees({
        company_id: companyId,
        status: 'active', // Only show active employees in directory
      });
      setEmployees(data || []);

      // Extract unique departments
      const uniqueDepts = Array.from(
        new Map(
          data
            .filter((e: any) => e.department)
            .map((e: any) => [e.department.id, e.department])
        ).values()
      );
      setDepartments(uniqueDepts as any);
    } catch (error) {
      console.error('Error loading employees:', error);
      toast.error('Failed to load employee directory');
    } finally {
      setLoading(false);
    }
  };

  const filterEmployees = () => {
    let filtered = [...employees];

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(
        (emp: any) =>
          emp.first_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.last_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.employee_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.position?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Department filter
    if (departmentFilter !== 'all') {
      filtered = filtered.filter((emp: any) => emp.department_id === departmentFilter);
    }

    // Sort alphabetically by first name
    filtered.sort((a, b) => a.first_name.localeCompare(b.first_name));

    setFilteredEmployees(filtered);
  };

  const handleEmailClick = (email: string) => {
    window.location.href = `mailto:${email}`;
  };

  const handlePhoneClick = (phone: string) => {
    window.location.href = `tel:${phone}`;
  };

  if (loading) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography>Loading employee directory...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h5" gutterBottom>
        Employee Directory
      </Typography>
      <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
        Search and browse all active employees
      </Typography>

      {/* Search and Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                placeholder="Search by name, email, position..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>Department</InputLabel>
                <Select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  label="Department"
                >
                  <MenuItem value="all">All Departments</MenuItem>
                  {departments.map((dept: any) => (
                    <MenuItem key={dept.id} value={dept.id}>
                      {dept.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <Button
                fullWidth
                variant="outlined"
                onClick={() => {
                  setSearchTerm('');
                  setDepartmentFilter('all');
                }}
              >
                Clear
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Results Count */}
      <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
        Showing {filteredEmployees.length} of {employees.length} employees
      </Typography>

      {/* Grid View */}
      {viewMode === 'grid' && (
        <Grid container spacing={2}>
          {filteredEmployees.map((employee: any) => (
            <Grid item xs={12} sm={6} md={4} lg={3} key={employee.id}>
              <Card
                sx={{
                  height: '100%',
                  '&:hover': {
                    boxShadow: 3,
                  },
                }}
              >
                <CardContent>
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                    }}
                  >
                    <Avatar
                      src={employee.profile_photo_url || undefined}
                      sx={{ width: 80, height: 80, mb: 2 }}
                    >
                      {employee.first_name[0]}
                    </Avatar>

                    <Typography variant="h6" gutterBottom>
                      {employee.first_name} {employee.last_name}
                    </Typography>

                    <Typography
                      variant="body2"
                      color="textSecondary"
                      gutterBottom
                    >
                      {employee.position || 'No position'}
                    </Typography>

                    {employee.department && (
                      <Chip
                        icon={<Business fontSize="small" />}
                        label={employee.department.name}
                        size="small"
                        sx={{ mb: 2 }}
                      />
                    )}

                    <Divider sx={{ width: '100%', my: 2 }} />

                    <Box sx={{ width: '100%' }}>
                      {employee.email && (
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            mb: 1,
                            cursor: 'pointer',
                          }}
                          onClick={() => handleEmailClick(employee.email)}
                        >
                          <Email fontSize="small" sx={{ mr: 1 }} />
                          <Typography
                            variant="body2"
                            sx={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {employee.email}
                          </Typography>
                        </Box>
                      )}

                      {employee.phone && (
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            cursor: 'pointer',
                          }}
                          onClick={() => handlePhoneClick(employee.phone)}
                        >
                          <Phone fontSize="small" sx={{ mr: 1 }} />
                          <Typography variant="body2">{employee.phone}</Typography>
                        </Box>
                      )}
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* List View */}
      {viewMode === 'list' && (
        <Card>
          <List>
            {filteredEmployees.map((employee: any, index) => (
              <React.Fragment key={employee.id}>
                <ListItem>
                  <ListItemAvatar>
                    <Avatar src={employee.profile_photo_url || undefined}>
                      {employee.first_name[0]}
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="subtitle1">
                          {employee.first_name} {employee.last_name}
                        </Typography>
                        {employee.department && (
                          <Chip
                            label={employee.department.name}
                            size="small"
                          />
                        )}
                      </Box>
                    }
                    secondary={
                      <Box>
                        <Typography variant="body2" color="textSecondary">
                          {employee.position || 'No position'} •{' '}
                          {employee.employee_code}
                        </Typography>
                        {employee.email && (
                          <Typography variant="body2" color="textSecondary">
                            {employee.email}
                          </Typography>
                        )}
                      </Box>
                    }
                  />
                  <ListItemSecondaryAction>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      {employee.email && (
                        <Tooltip title="Send Email">
                          <IconButton
                            size="small"
                            onClick={() => handleEmailClick(employee.email)}
                          >
                            <Email fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                      {employee.phone && (
                        <Tooltip title="Call">
                          <IconButton
                            size="small"
                            onClick={() => handlePhoneClick(employee.phone)}
                          >
                            <Phone fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </ListItemSecondaryAction>
                </ListItem>
                {index < filteredEmployees.length - 1 && <Divider />}
              </React.Fragment>
            ))}
          </List>
        </Card>
      )}

      {/* No Results */}
      {filteredEmployees.length === 0 && (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="textSecondary">
            No employees found matching your search criteria
          </Typography>
        </Paper>
      )}
    </Box>
  );
}
