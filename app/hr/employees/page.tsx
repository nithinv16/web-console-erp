// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  TextField,
  InputAdornment,
  IconButton,
  Chip,
  Avatar,
  Menu,
  MenuItem,
  Grid,
  FormControl,
  InputLabel,
  Select,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Divider,
  Alert,
} from '@mui/material';
import {
  Search,
  Add,
  MoreVert,
  Edit,
  Delete,
  Visibility,
  AccountTree,
  FilterList,
  Download,
  Upload,
} from '@mui/icons-material';
import { DataGrid, GridColDef, GridRenderCellParams } from '@mui/x-data-grid';
import { useAuth } from '@/contexts/AuthContext';
import { employeeService } from '@/lib/services/employee';
import type { Employee } from '@/types/erp';
import EmployeeForm from '@/components/hr/EmployeeForm';
import toast from 'react-hot-toast';

export default function EmployeesPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [filteredEmployees, setFilteredEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [menuEmployee, setMenuEmployee] = useState<Employee | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [hierarchyDialogOpen, setHierarchyDialogOpen] = useState(false);
  const [hierarchyData, setHierarchyData] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [statistics, setStatistics] = useState<any>(null);

  const companyId = user?.user_metadata?.company_id;

  useEffect(() => {
    if (companyId) {
      loadEmployees();
      loadDepartments();
      loadStatistics();
    }
  }, [companyId]);

  useEffect(() => {
    filterEmployees();
  }, [employees, searchTerm, statusFilter, departmentFilter]);

  const loadEmployees = async () => {
    try {
      setLoading(true);
      const data = await employeeService.getEmployees({
        company_id: companyId,
      });
      setEmployees(data || []);
    } catch (error) {
      console.error('Error loading employees:', error);
      toast.error('Failed to load employees');
    } finally {
      setLoading(false);
    }
  };

  const loadDepartments = async () => {
    try {
      // This would come from a department service
      // For now, extract unique departments from employees
      const uniqueDepts = Array.from(
        new Set(employees.map((e) => e.department_id).filter(Boolean))
      );
      setDepartments(uniqueDepts as any);
    } catch (error) {
      console.error('Error loading departments:', error);
    }
  };

  const loadStatistics = async () => {
    try {
      const stats = await employeeService.getEmployeeStatistics(companyId);
      setStatistics(stats);
    } catch (error) {
      console.error('Error loading statistics:', error);
    }
  };

  const filterEmployees = () => {
    let filtered = [...employees];

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(
        (emp) =>
          emp.first_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.last_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.employee_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          emp.position?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter((emp) => emp.status === statusFilter);
    }

    // Department filter
    if (departmentFilter !== 'all') {
      filtered = filtered.filter((emp) => emp.department_id === departmentFilter);
    }

    setFilteredEmployees(filtered);
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, employee: Employee) => {
    setAnchorEl(event.currentTarget);
    setMenuEmployee(employee);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setMenuEmployee(null);
  };

  const handleAdd = () => {
    setSelectedEmployee(null);
    setFormOpen(true);
  };

  const handleEdit = (employee: Employee) => {
    setSelectedEmployee(employee);
    setFormOpen(true);
    handleMenuClose();
  };

  const handleView = async (employee: Employee) => {
    setSelectedEmployee(employee);
    setViewDialogOpen(true);
    handleMenuClose();
  };

  const handleViewHierarchy = async (employee: Employee) => {
    try {
      const hierarchy = await employeeService.getEmployeeHierarchy(employee.id);
      setHierarchyData(hierarchy);
      setSelectedEmployee(employee);
      setHierarchyDialogOpen(true);
      handleMenuClose();
    } catch (error) {
      console.error('Error loading hierarchy:', error);
      toast.error('Failed to load employee hierarchy');
    }
  };

  const handleDelete = async (employee: Employee) => {
    if (confirm(`Are you sure you want to terminate ${employee.first_name} ${employee.last_name}?`)) {
      try {
        await employeeService.deleteEmployee(employee.id);
        toast.success('Employee terminated successfully');
        loadEmployees();
        loadStatistics();
      } catch (error) {
        console.error('Error deleting employee:', error);
        toast.error('Failed to terminate employee');
      }
    }
    handleMenuClose();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'success';
      case 'inactive':
        return 'default';
      case 'on_leave':
        return 'warning';
      case 'terminated':
        return 'error';
      default:
        return 'default';
    }
  };

  const columns: GridColDef[] = [
    {
      field: 'profile_photo_url',
      headerName: '',
      width: 60,
      renderCell: (params: GridRenderCellParams) => (
        <Avatar src={params.value || undefined} sx={{ width: 32, height: 32 }}>
          {params.row.first_name[0]}
        </Avatar>
      ),
      sortable: false,
      filterable: false,
    },
    {
      field: 'employee_code',
      headerName: 'Employee Code',
      width: 130,
    },
    {
      field: 'full_name',
      headerName: 'Name',
      width: 200,
      valueGetter: (params) => `${params.row.first_name} ${params.row.last_name}`,
    },
    {
      field: 'email',
      headerName: 'Email',
      width: 200,
    },
    {
      field: 'position',
      headerName: 'Position',
      width: 180,
    },
    {
      field: 'department',
      headerName: 'Department',
      width: 150,
      valueGetter: (params) => params.row.department?.name || '-',
    },
    {
      field: 'status',
      headerName: 'Status',
      width: 120,
      renderCell: (params: GridRenderCellParams) => (
        <Chip
          label={params.value}
          color={getStatusColor(params.value) as any}
          size="small"
        />
      ),
    },
    {
      field: 'hire_date',
      headerName: 'Hire Date',
      width: 120,
      valueFormatter: (params) =>
        params.value ? new Date(params.value).toLocaleDateString() : '-',
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 80,
      sortable: false,
      filterable: false,
      renderCell: (params: GridRenderCellParams) => (
        <IconButton
          size="small"
          onClick={(e) => handleMenuOpen(e, params.row)}
        >
          <MoreVert />
        </IconButton>
      ),
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h4">Employee Management</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<Upload />}
            onClick={() => toast.info('Import feature coming soon')}
          >
            Import
          </Button>
          <Button
            variant="outlined"
            startIcon={<Download />}
            onClick={() => toast.info('Export feature coming soon')}
          >
            Export
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={handleAdd}
          >
            Add Employee
          </Button>
        </Box>
      </Box>

      {/* Statistics Cards */}
      {statistics && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={2.4}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Total Employees
                </Typography>
                <Typography variant="h4">{statistics.total}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2.4}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Active
                </Typography>
                <Typography variant="h4" color="success.main">
                  {statistics.active}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2.4}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  On Leave
                </Typography>
                <Typography variant="h4" color="warning.main">
                  {statistics.on_leave}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2.4}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Inactive
                </Typography>
                <Typography variant="h4" color="text.secondary">
                  {statistics.inactive}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2.4}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Terminated
                </Typography>
                <Typography variant="h4" color="error.main">
                  {statistics.terminated}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Filters */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={4}>
              <TextField
                fullWidth
                placeholder="Search employees..."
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
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  label="Status"
                >
                  <MenuItem value="all">All Status</MenuItem>
                  <MenuItem value="active">Active</MenuItem>
                  <MenuItem value="inactive">Inactive</MenuItem>
                  <MenuItem value="on_leave">On Leave</MenuItem>
                  <MenuItem value="terminated">Terminated</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={3}>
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
                startIcon={<FilterList />}
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('all');
                  setDepartmentFilter('all');
                }}
              >
                Clear Filters
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Data Grid */}
      <Card>
        <DataGrid
          rows={filteredEmployees}
          columns={columns}
          loading={loading}
          pageSizeOptions={[10, 25, 50, 100]}
          initialState={{
            pagination: { paginationModel: { pageSize: 25 } },
          }}
          disableRowSelectionOnClick
          autoHeight
          sx={{
            '& .MuiDataGrid-cell:focus': {
              outline: 'none',
            },
          }}
        />
      </Card>

      {/* Actions Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
      >
        <MenuItem onClick={() => menuEmployee && handleView(menuEmployee)}>
          <Visibility fontSize="small" sx={{ mr: 1 }} />
          View Details
        </MenuItem>
        <MenuItem onClick={() => menuEmployee && handleEdit(menuEmployee)}>
          <Edit fontSize="small" sx={{ mr: 1 }} />
          Edit
        </MenuItem>
        <MenuItem onClick={() => menuEmployee && handleViewHierarchy(menuEmployee)}>
          <AccountTree fontSize="small" sx={{ mr: 1 }} />
          View Hierarchy
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={() => menuEmployee && handleDelete(menuEmployee)}
          sx={{ color: 'error.main' }}
        >
          <Delete fontSize="small" sx={{ mr: 1 }} />
          Terminate
        </MenuItem>
      </Menu>

      {/* Employee Form Dialog */}
      <EmployeeForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={() => {
          loadEmployees();
          loadStatistics();
        }}
        employee={selectedEmployee}
        companyId={companyId}
        departments={departments}
        managers={employees.filter((e) => e.status === 'active')}
      />

      {/* View Employee Dialog */}
      <Dialog
        open={viewDialogOpen}
        onClose={() => setViewDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Employee Details</DialogTitle>
        <DialogContent dividers>
          {selectedEmployee && (
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                <Avatar
                  src={selectedEmployee.profile_photo_url || undefined}
                  sx={{ width: 80, height: 80, mr: 2 }}
                >
                  {selectedEmployee.first_name[0]}
                </Avatar>
                <Box>
                  <Typography variant="h6">
                    {selectedEmployee.first_name} {selectedEmployee.last_name}
                  </Typography>
                  <Typography color="textSecondary">
                    {selectedEmployee.position || 'No position'}
                  </Typography>
                  <Chip
                    label={selectedEmployee.status}
                    color={getStatusColor(selectedEmployee.status) as any}
                    size="small"
                    sx={{ mt: 1 }}
                  />
                </Box>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography variant="body2" color="textSecondary">
                    Employee Code
                  </Typography>
                  <Typography variant="body1">{selectedEmployee.employee_code}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="textSecondary">
                    Email
                  </Typography>
                  <Typography variant="body1">{selectedEmployee.email || '-'}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="textSecondary">
                    Phone
                  </Typography>
                  <Typography variant="body1">{selectedEmployee.phone || '-'}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2" color="textSecondary">
                    Hire Date
                  </Typography>
                  <Typography variant="body1">
                    {selectedEmployee.hire_date
                      ? new Date(selectedEmployee.hire_date).toLocaleDateString()
                      : '-'}
                  </Typography>
                </Grid>
              </Grid>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewDialogOpen(false)}>Close</Button>
          <Button
            variant="contained"
            onClick={() => {
              setViewDialogOpen(false);
              selectedEmployee && handleEdit(selectedEmployee);
            }}
          >
            Edit
          </Button>
        </DialogActions>
      </Dialog>

      {/* Hierarchy Dialog */}
      <Dialog
        open={hierarchyDialogOpen}
        onClose={() => setHierarchyDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Reporting Hierarchy</DialogTitle>
        <DialogContent dividers>
          {hierarchyData.length > 0 ? (
            <List>
              {hierarchyData.map((item, index) => (
                <React.Fragment key={item.id}>
                  <ListItem sx={{ pl: item.level * 3 }}>
                    <ListItemAvatar>
                      <Avatar>{item.full_name[0]}</Avatar>
                    </ListItemAvatar>
                    <ListItemText
                      primary={item.full_name}
                      secondary={`${item.employee_code} - ${item.position || 'No position'}`}
                    />
                  </ListItem>
                  {index < hierarchyData.length - 1 && <Divider />}
                </React.Fragment>
              ))}
            </List>
          ) : (
            <Alert severity="info">No hierarchy data available</Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHierarchyDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
