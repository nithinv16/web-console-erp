'use client'

import React, { Suspense, useEffect, useMemo, useState } from 'react'
import { Box, Typography, Paper, Grid, TextField, MenuItem, Button, Alert, Stepper, Step, StepLabel, FormControlLabel, Checkbox } from '@mui/material'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import ComplianceService from '@/lib/services/compliance'

const steps = ['Business Details', 'Loan Terms', 'KYC & Consents']

function LoanApplyPageContent() {
  const router = useRouter()
  const params = useSearchParams()
  const supabase = createClient()
  const compliance = useMemo(() => new ComplianceService(), [])

  const [activeStep, setActiveStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const [form, setForm] = useState({
    product_type: params.get('product') || 'restock_credit',
    business_type: 'retailer',
    gstin: '',
    pan: '',
    avg_monthly_sales: '',
    inventory_turnover_days: '',
    requested_amount: '',
    tenure_months: 6,
    repayment_frequency: 'weekly',
    consent_privacy_policy: false,
    consent_terms_of_service: false,
    consent_data_processing: true,
  })

  useEffect(() => {
    setError(null)
    setSuccess(null)
  }, [activeStep])

  const handleChange = (key: string, value: any) => {
    setForm(prev => ({ ...prev, [key]: value }))
  }

  const validateStep = () => {
    if (activeStep === 0) {
      return form.business_type && form.pan
    }
    if (activeStep === 1) {
      return form.requested_amount && Number(form.requested_amount) > 0 && form.tenure_months > 0
    }
    if (activeStep === 2) {
      return form.consent_privacy_policy && form.consent_terms_of_service
    }
    return true
  }

  const handleNext = async () => {
    if (!validateStep()) {
      setError('Please complete required fields')
      return
    }
    if (activeStep < steps.length - 1) {
      setActiveStep(s => s + 1)
      return
    }

    try {
      setLoading(true)
      setError(null)

      const { data: sessionData } = await supabase.auth.getSession()
      const userId = sessionData.session?.user?.id

      if (userId) {
        if (form.consent_privacy_policy) {
          await compliance.recordConsent(userId, 'privacy_policy', true, undefined, undefined)
        }
        if (form.consent_terms_of_service) {
          await compliance.recordConsent(userId, 'terms_of_service', true)
        }
        if (form.consent_data_processing) {
          await compliance.recordConsent(userId, 'data_processing', true)
        }
      }

      const payload = {
        product_type: form.product_type,
        business_type: form.business_type,
        gstin: form.gstin || null,
        pan: form.pan,
        avg_monthly_sales: Number(form.avg_monthly_sales || 0),
        inventory_turnover_days: Number(form.inventory_turnover_days || 0),
        requested_amount: Number(form.requested_amount),
        tenure_months: Number(form.tenure_months),
        repayment_frequency: form.repayment_frequency,
      }

      const res = await fetch('/api/ocen/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      const out = await res.json()
      if (!res.ok) {
        throw new Error(out.error || 'Failed to submit application')
      }

      setSuccess('Application submitted successfully')
      router.push('/finance/loans')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Loan Application
      </Typography>

      <Stepper activeStep={activeStep} sx={{ mb: 3 }}>
        {steps.map(label => (
          <Step key={label}><StepLabel>{label}</StepLabel></Step>
        ))}
      </Stepper>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>
      )}

      {activeStep === 0 && (
        <Paper sx={{ p: 3 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <TextField
                select
                label="Business Type"
                value={form.business_type}
                onChange={(e) => handleChange('business_type', e.target.value)}
                fullWidth
              >
                <MenuItem value="retailer">Retailer</MenuItem>
                <MenuItem value="distributor">Distributor</MenuItem>
                <MenuItem value="manufacturer">Manufacturer</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                select
                label="Product"
                value={form.product_type}
                onChange={(e) => handleChange('product_type', e.target.value)}
                fullWidth
              >
                <MenuItem value="restock_credit">Restock Credit</MenuItem>
                <MenuItem value="supply_chain_credit">Supply-chain Credit</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="PAN"
                value={form.pan}
                onChange={(e) => handleChange('pan', e.target.value.toUpperCase())}
                fullWidth
                inputProps={{ maxLength: 10 }}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="GSTIN"
                value={form.gstin}
                onChange={(e) => handleChange('gstin', e.target.value.toUpperCase())}
                fullWidth
                inputProps={{ maxLength: 15 }}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="Avg Monthly Sales (₹)"
                type="number"
                value={form.avg_monthly_sales}
                onChange={(e) => handleChange('avg_monthly_sales', e.target.value)}
                fullWidth
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="Inventory Turnover (days)"
                type="number"
                value={form.inventory_turnover_days}
                onChange={(e) => handleChange('inventory_turnover_days', e.target.value)}
                fullWidth
              />
            </Grid>
          </Grid>
        </Paper>
      )}

      {activeStep === 1 && (
        <Paper sx={{ p: 3 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <TextField
                label="Requested Amount (₹)"
                type="number"
                value={form.requested_amount}
                onChange={(e) => handleChange('requested_amount', e.target.value)}
                fullWidth
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                label="Tenure (months)"
                type="number"
                value={form.tenure_months}
                onChange={(e) => handleChange('tenure_months', Number(e.target.value))}
                fullWidth
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                select
                label="Repayment Frequency"
                value={form.repayment_frequency}
                onChange={(e) => handleChange('repayment_frequency', e.target.value)}
                fullWidth
              >
                <MenuItem value="weekly">Weekly</MenuItem>
                <MenuItem value="biweekly">Bi-Weekly</MenuItem>
                <MenuItem value="monthly">Monthly</MenuItem>
              </TextField>
            </Grid>
          </Grid>
        </Paper>
      )}

      {activeStep === 2 && (
        <Paper sx={{ p: 3 }}>
          <Typography variant="subtitle1" gutterBottom>
            Consents
          </Typography>
          <FormControlLabel
            control={<Checkbox checked={form.consent_privacy_policy} onChange={(e) => handleChange('consent_privacy_policy', e.target.checked)} />}
            label={<Typography variant="body2">I accept the <a href="/privacy-policy" target="_blank" rel="noreferrer">Privacy Policy</a></Typography>}
          />
          <FormControlLabel
            control={<Checkbox checked={form.consent_terms_of_service} onChange={(e) => handleChange('consent_terms_of_service', e.target.checked)} />}
            label={<Typography variant="body2">I accept the <a href="/terms-of-service" target="_blank" rel="noreferrer">Terms of Service</a></Typography>}
          />
          <FormControlLabel
            control={<Checkbox checked={form.consent_data_processing} onChange={(e) => handleChange('consent_data_processing', e.target.checked)} />}
            label={<Typography variant="body2">I consent to data processing for underwriting</Typography>}
          />
          <Alert severity="info" sx={{ mt: 2 }}>
            For cash-flow underwriting, you may be redirected to an Account Aggregator flow.
          </Alert>
        </Paper>
      )}

      <Box sx={{ mt: 3, display: 'flex', gap: 2 }}>
        <Button variant="outlined" onClick={() => setActiveStep(s => Math.max(0, s - 1))} disabled={activeStep === 0 || loading}>
          Back
        </Button>
        <Button variant="contained" onClick={handleNext} disabled={loading}>
          {activeStep < steps.length - 1 ? 'Next' : 'Submit Application'}
        </Button>
      </Box>
    </Box>
  )
}

/**
 * useSearchParams() forces a client-side bailout, which Next.js requires to sit
 * inside a Suspense boundary. Without it this route failed production
 * prerendering with "useSearchParams() should be wrapped in a suspense boundary".
 */
export default function LoanApplyPage() {
  return (
    <Suspense fallback={null}>
      <LoanApplyPageContent />
    </Suspense>
  );
}
