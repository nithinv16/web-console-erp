'use client';

import React from 'react';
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
  Divider,
  Grid
} from '@mui/material';
import { type PayslipData } from '@/lib/services/payroll';

interface PayslipProps {
  data: PayslipData;
  companyName?: string;
  companyAddress?: string;
}

export default function Payslip({ data, companyName, companyAddress }: PayslipProps) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  return (
    <Paper sx={{ p: 4, maxWidth: 800, mx: 'auto' }}>
      {/* Header */}
      <Box sx={{ textAlign: 'center', mb: 3 }}>
        <Typography variant="h5" fontWeight="bold">
          {companyName || 'Company Name'}
        </Typography>
        {companyAddress && (
          <Typography variant="body2" color="text.secondary">
            {companyAddress}
          </Typography>
        )}
        <Typography variant="h6" sx={{ mt: 2 }}>
          PAYSLIP
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {data.period.period_name}
        </Typography>
      </Box>

      <Divider sx={{ mb: 3 }} />

      {/* Employee Details */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6}>
          <Typography variant="body2" color="text.secondary">
            Employee Name
          </Typography>
          <Typography variant="body1" fontWeight="medium">
            {data.employee.name}
          </Typography>
        </Grid>
        <Grid item xs={6}>
          <Typography variant="body2" color="text.secondary">
            Employee Code
          </Typography>
          <Typography variant="body1" fontWeight="medium">
            {data.employee.employee_code}
          </Typography>
        </Grid>
        <Grid item xs={6}>
          <Typography variant="body2" color="text.secondary">
            Designation
          </Typography>
          <Typography variant="body1">
            {data.employee.designation}
          </Typography>
        </Grid>
        <Grid item xs={6}>
          <Typography variant="body2" color="text.secondary">
            Department
          </Typography>
          <Typography variant="body1">
            {data.employee.department}
          </Typography>
        </Grid>
        <Grid item xs={6}>
          <Typography variant="body2" color="text.secondary">
            Pay Period
          </Typography>
          <Typography variant="body1">
            {formatDate(data.period.start_date)} - {formatDate(data.period.end_date)}
          </Typography>
        </Grid>
        <Grid item xs={6}>
          <Typography variant="body2" color="text.secondary">
            Payment Date
          </Typography>
          <Typography variant="body1">
            {data.period.payment_date ? formatDate(data.period.payment_date) : '-'}
          </Typography>
        </Grid>
        {data.employee.pan_number && (
          <Grid item xs={6}>
            <Typography variant="body2" color="text.secondary">
              PAN Number
            </Typography>
            <Typography variant="body1">
              {data.employee.pan_number}
            </Typography>
          </Grid>
        )}
        {data.employee.bank_account && (
          <Grid item xs={6}>
            <Typography variant="body2" color="text.secondary">
              Bank Account
            </Typography>
            <Typography variant="body1">
              {data.employee.bank_account}
            </Typography>
          </Grid>
        )}
      </Grid>

      <Divider sx={{ mb: 3 }} />

      {/* Attendance Details */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
          Attendance Summary
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={4}>
            <Typography variant="body2" color="text.secondary">
              Working Days
            </Typography>
            <Typography variant="body1">
              {data.attendance.working_days}
            </Typography>
          </Grid>
          <Grid item xs={4}>
            <Typography variant="body2" color="text.secondary">
              Present Days
            </Typography>
            <Typography variant="body1">
              {data.attendance.present_days}
            </Typography>
          </Grid>
          <Grid item xs={4}>
            <Typography variant="body2" color="text.secondary">
              Absent Days
            </Typography>
            <Typography variant="body1">
              {data.attendance.absent_days}
            </Typography>
          </Grid>
          <Grid item xs={4}>
            <Typography variant="body2" color="text.secondary">
              Paid Leaves
            </Typography>
            <Typography variant="body1">
              {data.attendance.paid_leaves}
            </Typography>
          </Grid>
          <Grid item xs={4}>
            <Typography variant="body2" color="text.secondary">
              Unpaid Leaves
            </Typography>
            <Typography variant="body1">
              {data.attendance.unpaid_leaves}
            </Typography>
          </Grid>
          <Grid item xs={4}>
            <Typography variant="body2" color="text.secondary">
              Overtime Hours
            </Typography>
            <Typography variant="body1">
              {data.attendance.overtime_hours}
            </Typography>
          </Grid>
        </Grid>
      </Box>

      <Divider sx={{ mb: 3 }} />

      {/* Earnings and Deductions */}
      <Grid container spacing={3}>
        <Grid item xs={6}>
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            Earnings
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableBody>
                {data.earnings.map((earning, index) => (
                  <TableRow key={index}>
                    <TableCell>{earning.component_name}</TableCell>
                    <TableCell align="right">
                      {formatCurrency(earning.amount)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell>
                    <Typography fontWeight="bold">Gross Salary</Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography fontWeight="bold">
                      {formatCurrency(data.summary.gross_salary)}
                    </Typography>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </Grid>

        <Grid item xs={6}>
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            Deductions
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableBody>
                {data.deductions.map((deduction, index) => (
                  <TableRow key={index}>
                    <TableCell>{deduction.component_name}</TableCell>
                    <TableCell align="right">
                      {formatCurrency(deduction.amount)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell>
                    <Typography fontWeight="bold">Total Deductions</Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography fontWeight="bold">
                      {formatCurrency(data.summary.total_deductions)}
                    </Typography>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </Grid>
      </Grid>

      <Divider sx={{ my: 3 }} />

      {/* Net Salary */}
      <Box sx={{ bgcolor: 'primary.light', p: 2, borderRadius: 1 }}>
        <Grid container>
          <Grid item xs={6}>
            <Typography variant="h6" fontWeight="bold">
              Net Salary
            </Typography>
          </Grid>
          <Grid item xs={6}>
            <Typography variant="h6" fontWeight="bold" align="right">
              {formatCurrency(data.summary.net_salary)}
            </Typography>
          </Grid>
        </Grid>
      </Box>

      {/* Footer */}
      <Box sx={{ mt: 4, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary">
          This is a computer-generated payslip and does not require a signature.
        </Typography>
      </Box>
    </Paper>
  );
}
