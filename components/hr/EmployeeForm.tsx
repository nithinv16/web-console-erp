'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Grid,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  Box,
  Typography,
  Tabs,
  Tab,
  Avatar,
  IconButton,
  Alert,
} from '@mui/material';
import { PhotoCamera, Close } from '@mui/icons-material';
import { useForm, Controller } from 'react-hook-form';
import type { Employee } from '@/types/erp';
import { employeeService } from '@/lib/services/employee';
import toast from 'react-hot-toast';

interface EmployeeFormProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  employee?: Employee | null;
  companyId: string;
  departments: Array<{ id: string; name: string }>;
  managers: Array<{ id: string; first_name: string; last_name: string }>;
}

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
      id={`employee-tabpanel-${index}`}
      aria-labelledby={`employee-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function EmployeeForm({
  open,
  onClose,
  onSuccess,
  employee,
  companyId,
  departments,
  managers,
}: EmployeeFormProps) {
  const [loading, setLoading] = useState(false);
  const [tabValue, setTabValue] = useState(0);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(
    employee?.profile_photo_url || null
  );

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
    setValue,
  } = useForm({
    defaultValues: {
      employee_code: employee?.employee_code || '',
      first_name: employee?.first_name || '',
      last_name: employee?.last_name || '',
      email: employee?.email || '',
      phone: employee?.phone || '',
      position: employee?.position || '',
      department_id: employee?.department_id || '',
      manager_id: employee?.manager_id || '',
      status: employee?.status || 'active',
      employment_type: employee?.employment_type || 'full_time',
      hire_date: employee?.hire_date || '',
      salary: employee?.salary || '',
      date_of_birth: employee?.date_of_birth || '',
      gender: employee?.gender || '',
      blood_group: employee?.blood_group || '',
      marital_status: employee?.marital_status || '',
      address_line1: employee?.address?.street || '',
      address_line2: employee?.address_line2 || '',
      city: employee?.address?.city || '',
      state: employee?.address?.state || '',
      postal_code: employee?.address?.postal_code || '',
      country: employee?.address?.country || 'India',
      emergency_contact_name: employee?.emergency_contact?.name || '',
      emergency_contact_phone: employee?.emergency_contact?.phone || '',
      emergency_contact_relationship: employee?.emergency_contact?.relationship || '',
      pan_number: employee?.pan_number || '',
      aadhar_number: employee?.aadhar_number || '',
      bank_name: employee?.bank_name || '',
      bank_account_number: employee?.bank_account_number || '',
      bank_ifsc_code: employee?.bank_ifsc_code || '',
      probation_period_months: employee?.probation_period_months || 3,
      notice_period_days: employee?.notice_period_days || 30,
      notes: employee?.notes || '',
    },
  });

  useEffect(() => {
    if (!employee && open) {
      // Generate employee code for new employee
      employeeService.generateEmployeeCode(companyId).then((code) => {
        setValue('employee_code', code);
      });
    }
  }, [employee, open, companyId, setValue]);

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfilePhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const onSubmit = async (data: any) => {
    setLoading(true);
    try {
      const employeeData: Partial<Employee> = {
        company_id: companyId,
        employee_code: data.employee_code,
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email || undefined,
        phone: data.phone || undefined,
        position: data.position || undefined,
        department_id: data.department_id || undefined,
        manager_id: data.manager_id || undefined,
        status: data.status,
        employment_type: data.employment_type,
        hire_date: data.hire_date || undefined,
        salary: data.salary ? parseFloat(data.salary) : undefined,
        date_of_birth: data.date_of_birth || undefined,
        gender: data.gender || undefined,
        blood_group: data.blood_group || undefined,
        marital_status: data.marital_status || undefined,
        address_line1: data.address_line1 || undefined,
        address_line2: data.address_line2 || undefined,
        city: data.city || undefined,
        state: data.state || undefined,
        postal_code: data.postal_code || undefined,
        country: data.country || 'India',
        emergency_contact_name: data.emergency_contact_name || undefined,
        emergency_contact_phone: data.emergency_contact_phone || undefined,
        emergency_contact_relationship: data.emergency_contact_relationship || undefined,
        pan_number: data.pan_number || undefined,
        aadhar_number: data.aadhar_number || undefined,
        bank_name: data.bank_name || undefined,
        bank_account_number: data.bank_account_number || undefined,
        bank_ifsc_code: data.bank_ifsc_code || undefined,
        probation_period_months: data.probation_period_months || 3,
        notice_period_days: data.notice_period_days || 30,
        notes: data.notes || undefined,
        profile_photo_url: profilePhoto || undefined,
      };

      if (employee) {
        await employeeService.updateEmployee(employee.id, employeeData);
        toast.success('Employee updated successfully');
      } else {
        await employeeService.createEmployee(employeeData);
        toast.success('Employee created successfully');
      }

      onSuccess();
      handleClose();
    } catch (error: any) {
      console.error('Error saving employee:', error);
      toast.error(error.message || 'Failed to save employee');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    reset();
    setTabValue(0);
    setProfilePhoto(null);
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Typography variant="h6">
            {employee ? 'Edit Employee' : 'Add New Employee'}
          </Typography>
          <IconButton onClick={handleClose} size="small">
            <Close />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent dividers>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={handleTabChange}>
            <Tab label="Basic Info" />
            <Tab label="Contact & Address" />
            <Tab label="Employment" />
            <Tab label="Personal" />
            <Tab label="Bank & Documents" />
          </Tabs>
        </Box>

        <form onSubmit={handleSubmit(onSubmit)}>
          {/* Tab 0: Basic Info */}
          <TabPanel value={tabValue} index={0}>
            <Grid container spacing={2}>
              <Grid item xs={12} display="flex" justifyContent="center" alignItems="center" flexDirection="column">
                <Avatar
                  src={profilePhoto || undefined}
                  sx={{ width: 100, height: 100, mb: 2 }}
                />
                <input
                  accept="image/*"
                  style={{ display: 'none' }}
                  id="photo-upload"
                  type="file"
                  onChange={handlePhotoUpload}
                />
                <label htmlFor="photo-upload">
                  <Button
                    variant="outlined"
                    component="span"
                    startIcon={<PhotoCamera />}
                    size="small"
                  >
                    Upload Photo
                  </Button>
                </label>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="employee_code"
                  control={control}
                  rules={{ required: 'Employee code is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Employee Code"
                      fullWidth
                      required
                      error={!!errors.employee_code}
                      helperText={errors.employee_code?.message}
                      disabled={!!employee}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="status"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth>
                      <InputLabel>Status</InputLabel>
                      <Select {...field} label="Status">
                        <MenuItem value="active">Active</MenuItem>
                        <MenuItem value="inactive">Inactive</MenuItem>
                        <MenuItem value="on_leave">On Leave</MenuItem>
                        <MenuItem value="terminated">Terminated</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="first_name"
                  control={control}
                  rules={{ required: 'First name is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="First Name"
                      fullWidth
                      required
                      error={!!errors.first_name}
                      helperText={errors.first_name?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="last_name"
                  control={control}
                  rules={{ required: 'Last name is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Last Name"
                      fullWidth
                      required
                      error={!!errors.last_name}
                      helperText={errors.last_name?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="position"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Position/Designation" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="department_id"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth>
                      <InputLabel>Department</InputLabel>
                      <Select {...field} label="Department">
                        <MenuItem value="">None</MenuItem>
                        {departments.map((dept) => (
                          <MenuItem key={dept.id} value={dept.id}>
                            {dept.name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="manager_id"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth>
                      <InputLabel>Reports To (Manager)</InputLabel>
                      <Select {...field} label="Reports To (Manager)">
                        <MenuItem value="">None</MenuItem>
                        {managers
                          .filter((m) => m.id !== employee?.id)
                          .map((manager) => (
                            <MenuItem key={manager.id} value={manager.id}>
                              {manager.first_name} {manager.last_name}
                            </MenuItem>
                          ))}
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>
            </Grid>
          </TabPanel>

          {/* Tab 1: Contact & Address */}
          <TabPanel value={tabValue} index={1}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="email"
                  control={control}
                  rules={{
                    pattern: {
                      value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                      message: 'Invalid email address',
                    },
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Email"
                      type="email"
                      fullWidth
                      error={!!errors.email}
                      helperText={errors.email?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="phone"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Phone" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="address_line1"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Address Line 1" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="address_line2"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Address Line 2" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="city"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="City" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="state"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="State" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="postal_code"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Postal Code" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="country"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Country" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Typography variant="subtitle2" gutterBottom sx={{ mt: 2 }}>
                  Emergency Contact
                </Typography>
              </Grid>

              <Grid item xs={12} sm={4}>
                <Controller
                  name="emergency_contact_name"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Contact Name" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={4}>
                <Controller
                  name="emergency_contact_phone"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Contact Phone" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={4}>
                <Controller
                  name="emergency_contact_relationship"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Relationship" fullWidth />
                  )}
                />
              </Grid>
            </Grid>
          </TabPanel>

          {/* Tab 2: Employment */}
          <TabPanel value={tabValue} index={2}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="employment_type"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth>
                      <InputLabel>Employment Type</InputLabel>
                      <Select {...field} label="Employment Type">
                        <MenuItem value="full_time">Full Time</MenuItem>
                        <MenuItem value="part_time">Part Time</MenuItem>
                        <MenuItem value="contract">Contract</MenuItem>
                        <MenuItem value="intern">Intern</MenuItem>
                        <MenuItem value="consultant">Consultant</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="hire_date"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Hire Date"
                      type="date"
                      fullWidth
                      InputLabelProps={{ shrink: true }}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="salary"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Salary (Annual)"
                      type="number"
                      fullWidth
                      InputProps={{ startAdornment: '₹' }}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="probation_period_months"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Probation Period (Months)"
                      type="number"
                      fullWidth
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="notice_period_days"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Notice Period (Days)"
                      type="number"
                      fullWidth
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="notes"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Notes"
                      multiline
                      rows={4}
                      fullWidth
                    />
                  )}
                />
              </Grid>
            </Grid>
          </TabPanel>

          {/* Tab 3: Personal */}
          <TabPanel value={tabValue} index={3}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="date_of_birth"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Date of Birth"
                      type="date"
                      fullWidth
                      InputLabelProps={{ shrink: true }}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="gender"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth>
                      <InputLabel>Gender</InputLabel>
                      <Select {...field} label="Gender">
                        <MenuItem value="">Select</MenuItem>
                        <MenuItem value="male">Male</MenuItem>
                        <MenuItem value="female">Female</MenuItem>
                        <MenuItem value="other">Other</MenuItem>
                        <MenuItem value="prefer_not_to_say">Prefer not to say</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="blood_group"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth>
                      <InputLabel>Blood Group</InputLabel>
                      <Select {...field} label="Blood Group">
                        <MenuItem value="">Select</MenuItem>
                        <MenuItem value="A+">A+</MenuItem>
                        <MenuItem value="A-">A-</MenuItem>
                        <MenuItem value="B+">B+</MenuItem>
                        <MenuItem value="B-">B-</MenuItem>
                        <MenuItem value="AB+">AB+</MenuItem>
                        <MenuItem value="AB-">AB-</MenuItem>
                        <MenuItem value="O+">O+</MenuItem>
                        <MenuItem value="O-">O-</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="marital_status"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth>
                      <InputLabel>Marital Status</InputLabel>
                      <Select {...field} label="Marital Status">
                        <MenuItem value="">Select</MenuItem>
                        <MenuItem value="single">Single</MenuItem>
                        <MenuItem value="married">Married</MenuItem>
                        <MenuItem value="divorced">Divorced</MenuItem>
                        <MenuItem value="widowed">Widowed</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>
            </Grid>
          </TabPanel>

          {/* Tab 4: Bank & Documents */}
          <TabPanel value={tabValue} index={4}>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <Typography variant="subtitle2" gutterBottom>
                  Government IDs
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="pan_number"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="PAN Number" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="aadhar_number"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Aadhar Number" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Typography variant="subtitle2" gutterBottom sx={{ mt: 2 }}>
                  Bank Details
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="bank_name"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Bank Name" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="bank_account_number"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Account Number" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="bank_ifsc_code"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="IFSC Code" fullWidth />
                  )}
                />
              </Grid>
            </Grid>
          </TabPanel>
        </form>
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit(onSubmit)}
          variant="contained"
          disabled={loading}
        >
          {loading ? 'Saving...' : employee ? 'Update' : 'Create'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
