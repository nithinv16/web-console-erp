'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Container,
  Paper,
  Typography,
  TextField,
  Button,
  Grid,
  Avatar,
  IconButton,
  Divider,
  Alert,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material'
import {
  PhotoCamera,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Business as BusinessIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { companyService } from '@/lib/services/company'
import { useForm, Controller } from 'react-hook-form'
import toast from 'react-hot-toast'
import type { Database } from '@/types/database'

type Company = Database['public']['Tables']['companies']['Row']

interface CompanyFormData {
  name: string
  registration_number: string
  gst_number: string
  pan_number: string
  email: string
  phone: string
  website: string
  address: string
  city: string
  state: string
  postal_code: string
  country: string
  fiscal_year_start: string
  fiscal_year_end: string
  currency: string
  timezone: string
}

export default function CompanySettingsPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [company, setCompany] = useState<Company | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<CompanyFormData>()

  useEffect(() => {
    if (sellerId) {
      loadCompanyData()
    }
  }, [sellerId])

  const loadCompanyData = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      const companyData = await companyService.getCompanyById(sellerId)
      setCompany(companyData)
      setLogoPreview(companyData.logo_url || null)

      // Parse settings
      const settings = (companyData.settings as any) || {}

      // Reset form with company data
      reset({
        name: companyData.name || '',
        registration_number: companyData.registration_number || '',
        gst_number: companyData.gst_number || '',
        pan_number: companyData.pan_number || '',
        email: companyData.email || '',
        phone: companyData.phone || '',
        website: companyData.website || '',
        address: companyData.address || '',
        city: companyData.city || '',
        state: companyData.state || '',
        postal_code: companyData.postal_code || '',
        country: companyData.country || 'India',
        fiscal_year_start: settings.fiscal_year_start || '04-01',
        fiscal_year_end: settings.fiscal_year_end || '03-31',
        currency: settings.currency || 'INR',
        timezone: settings.timezone || 'Asia/Kolkata',
      })
    } catch (error) {
      console.error('Error loading company:', error)
      toast.error('Failed to load company data')
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = async (data: CompanyFormData) => {
    if (!sellerId) return

    try {
      setSaving(true)

      // Validate company data
      const validation = companyService.validateCompanyData(data)
      if (!validation.isValid) {
        validation.errors.forEach((error) => toast.error(error))
        return
      }

      // Update company basic info
      await companyService.updateCompany(sellerId, {
        name: data.name,
        registration_number: data.registration_number,
        gst_number: data.gst_number,
        pan_number: data.pan_number,
        email: data.email,
        phone: data.phone,
        website: data.website,
        address: data.address,
        city: data.city,
        state: data.state,
        postal_code: data.postal_code,
        country: data.country,
      })

      // Update company settings
      await companyService.updateCompanySettings(sellerId, {
        fiscal_year_start: data.fiscal_year_start,
        fiscal_year_end: data.fiscal_year_end,
        currency: data.currency,
        timezone: data.timezone,
      })

      toast.success('Company settings updated successfully')
      await loadCompanyData()
    } catch (error) {
      console.error('Error updating company:', error)
      toast.error('Failed to update company settings')
    } finally {
      setSaving(false)
    }
  }

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !sellerId) return

    try {
      setUploadingLogo(true)

      const result = await companyService.uploadCompanyLogo(sellerId, file)
      setLogoPreview(result.url)
      toast.success('Company logo uploaded successfully')
      await loadCompanyData()
    } catch (error: any) {
      console.error('Error uploading logo:', error)
      toast.error(error.message || 'Failed to upload logo')
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleLogoDelete = async () => {
    if (!sellerId) return

    try {
      setUploadingLogo(true)
      await companyService.deleteCompanyLogo(sellerId)
      setLogoPreview(null)
      toast.success('Company logo deleted successfully')
      await loadCompanyData()
    } catch (error) {
      console.error('Error deleting logo:', error)
      toast.error('Failed to delete logo')
    } finally {
      setUploadingLogo(false)
    }
  }

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    )
  }

  if (!company) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="error">Company not found</Alert>
      </Container>
    )
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" gutterBottom>
        Company Settings
      </Typography>
      <Typography variant="body2" color="text.secondary" paragraph>
        Manage your company information and settings
      </Typography>

      <form onSubmit={handleSubmit(onSubmit)}>
        <Grid container spacing={3}>
          {/* Company Logo Section */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Company Logo
              </Typography>
              <Box display="flex" alignItems="center" gap={3}>
                <Avatar
                  src={logoPreview || undefined}
                  sx={{ width: 100, height: 100 }}
                >
                  <BusinessIcon sx={{ fontSize: 50 }} />
                </Avatar>
                <Box>
                  <input
                    accept="image/*"
                    style={{ display: 'none' }}
                    id="logo-upload"
                    type="file"
                    onChange={handleLogoUpload}
                    disabled={uploadingLogo}
                  />
                  <label htmlFor="logo-upload">
                    <Button
                      variant="outlined"
                      component="span"
                      startIcon={uploadingLogo ? <CircularProgress size={20} /> : <PhotoCamera />}
                      disabled={uploadingLogo}
                    >
                      Upload Logo
                    </Button>
                  </label>
                  {logoPreview && (
                    <IconButton
                      color="error"
                      onClick={handleLogoDelete}
                      disabled={uploadingLogo}
                      sx={{ ml: 1 }}
                    >
                      <DeleteIcon />
                    </IconButton>
                  )}
                  <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                    Recommended: Square image, max 5MB (JPEG, PNG, WebP)
                  </Typography>
                </Box>
              </Box>
            </Paper>
          </Grid>

          {/* Basic Information */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Basic Information
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="name"
                    control={control}
                    rules={{ required: 'Company name is required' }}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Company Name"
                        fullWidth
                        required
                        error={!!errors.name}
                        helperText={errors.name?.message}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="registration_number"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Registration Number"
                        fullWidth
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="gst_number"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="GST Number"
                        fullWidth
                        error={!!errors.gst_number}
                        helperText={errors.gst_number?.message}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="pan_number"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="PAN Number"
                        fullWidth
                        error={!!errors.pan_number}
                        helperText={errors.pan_number?.message}
                      />
                    )}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* Contact Information */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Contact Information
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="email"
                    control={control}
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
                <Grid item xs={12} md={6}>
                  <Controller
                    name="phone"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Phone"
                        fullWidth
                        error={!!errors.phone}
                        helperText={errors.phone?.message}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12}>
                  <Controller
                    name="website"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Website"
                        fullWidth
                      />
                    )}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* Address */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Address
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <Controller
                    name="address"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Street Address"
                        fullWidth
                        multiline
                        rows={2}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="city"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="City" fullWidth />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="state"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="State" fullWidth />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="postal_code"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="Postal Code" fullWidth />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="country"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="Country" fullWidth />
                    )}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* System Settings */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                System Settings
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="fiscal_year_start"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Fiscal Year Start (MM-DD)"
                        fullWidth
                        placeholder="04-01"
                        helperText="Format: MM-DD (e.g., 04-01 for April 1st)"
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="fiscal_year_end"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Fiscal Year End (MM-DD)"
                        fullWidth
                        placeholder="03-31"
                        helperText="Format: MM-DD (e.g., 03-31 for March 31st)"
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="currency"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Currency</InputLabel>
                        <Select {...field} label="Currency">
                          <MenuItem value="INR">INR - Indian Rupee</MenuItem>
                          <MenuItem value="USD">USD - US Dollar</MenuItem>
                          <MenuItem value="EUR">EUR - Euro</MenuItem>
                          <MenuItem value="GBP">GBP - British Pound</MenuItem>
                        </Select>
                      </FormControl>
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="timezone"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Timezone</InputLabel>
                        <Select {...field} label="Timezone">
                          <MenuItem value="Asia/Kolkata">Asia/Kolkata (IST)</MenuItem>
                          <MenuItem value="America/New_York">America/New_York (EST)</MenuItem>
                          <MenuItem value="Europe/London">Europe/London (GMT)</MenuItem>
                          <MenuItem value="Asia/Dubai">Asia/Dubai (GST)</MenuItem>
                        </Select>
                      </FormControl>
                    )}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* Action Buttons */}
          <Grid item xs={12}>
            <Box display="flex" justifyContent="flex-end" gap={2}>
              <Button
                variant="outlined"
                onClick={() => loadCompanyData()}
                disabled={saving || !isDirty}
              >
                Reset
              </Button>
              <Button
                type="submit"
                variant="contained"
                startIcon={saving ? <CircularProgress size={20} /> : <SaveIcon />}
                disabled={saving || !isDirty}
              >
                Save Changes
              </Button>
            </Box>
          </Grid>
        </Grid>
      </form>
    </Container>
  )
}
