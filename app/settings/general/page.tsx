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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  Divider,
  Card,
  CardContent,
  FormHelperText,
  Chip,
  Stack,
} from '@mui/material'
import {
  Save as SaveIcon,
  Refresh as RefreshIcon,
  Settings as SettingsIcon,
  CalendarToday,
  AttachMoney,
  Schedule,
  FormatListNumbered,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import {
  settingsService,
  SUPPORTED_CURRENCIES,
  SUPPORTED_TIMEZONES,
  DATE_FORMATS,
  NUMBER_FORMATS,
  type SystemSettings,
} from '@/lib/services/settings'
import { useForm, Controller } from 'react-hook-form'
import toast from 'react-hot-toast'

interface SettingsFormData {
  fiscal_year_start: string
  fiscal_year_end: string
  currency: string
  currency_position: 'before' | 'after'
  date_format: string
  time_format: '12h' | '24h'
  timezone: string
  number_format: string
  decimal_places: number
  week_start: 'sunday' | 'monday'
}

export default function GeneralSettingsPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [fiscalYearLabel, setFiscalYearLabel] = useState('')

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty },
  } = useForm<SettingsFormData>()

  const watchedCurrency = watch('currency')
  const watchedDateFormat = watch('date_format')
  const watchedNumberFormat = watch('number_format')
  const watchedDecimalPlaces = watch('decimal_places')

  useEffect(() => {
    if (sellerId) {
      loadSettings()
    }
  }, [sellerId])

  useEffect(() => {
    if (settings) {
      const label = settingsService.getFiscalYearLabel(settings)
      setFiscalYearLabel(label)
    }
  }, [settings])

  const loadSettings = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      const data = await settingsService.getSettings(sellerId)
      setSettings(data)

      reset({
        fiscal_year_start: data.fiscal_year_start || '04-01',
        fiscal_year_end: data.fiscal_year_end || '03-31',
        currency: data.currency || 'INR',
        currency_position: data.currency_position || 'before',
        date_format: data.date_format || 'DD/MM/YYYY',
        time_format: data.time_format || '24h',
        timezone: data.timezone || 'Asia/Kolkata',
        number_format: data.number_format || 'en-IN',
        decimal_places: data.decimal_places ?? 2,
        week_start: data.week_start || 'monday',
      })
    } catch (error: any) {
      console.error('Error loading settings:', error)
      toast.error(error.message || 'Failed to load settings')
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = async (data: SettingsFormData) => {
    if (!sellerId) return

    try {
      setSaving(true)

      const updatedSettings = await settingsService.updateSettings(sellerId, {
        fiscal_year_start: data.fiscal_year_start,
        fiscal_year_end: data.fiscal_year_end,
        currency: data.currency,
        currency_position: data.currency_position,
        date_format: data.date_format,
        time_format: data.time_format,
        timezone: data.timezone,
        number_format: data.number_format,
        decimal_places: data.decimal_places,
        week_start: data.week_start,
      })

      setSettings(updatedSettings)
      toast.success('Settings updated successfully')
      
      // Reload to apply changes
      setTimeout(() => {
        window.location.reload()
      }, 1000)
    } catch (error: any) {
      console.error('Error updating settings:', error)
      toast.error(error.message || 'Failed to update settings')
    } finally {
      setSaving(false)
    }
  }

  const handleResetToDefaults = async () => {
    if (!sellerId) return
    
    if (!confirm('Are you sure you want to reset all settings to defaults?')) {
      return
    }

    try {
      setSaving(true)
      const defaultSettings = await settingsService.resetToDefaults(sellerId)
      setSettings(defaultSettings)
      
      reset({
        fiscal_year_start: defaultSettings.fiscal_year_start || '04-01',
        fiscal_year_end: defaultSettings.fiscal_year_end || '03-31',
        currency: defaultSettings.currency || 'INR',
        currency_position: defaultSettings.currency_position || 'before',
        date_format: defaultSettings.date_format || 'DD/MM/YYYY',
        time_format: defaultSettings.time_format || '24h',
        timezone: defaultSettings.timezone || 'Asia/Kolkata',
        number_format: defaultSettings.number_format || 'en-IN',
        decimal_places: defaultSettings.decimal_places ?? 2,
        week_start: defaultSettings.week_start || 'monday',
      })
      
      toast.success('Settings reset to defaults')
    } catch (error: any) {
      console.error('Error resetting settings:', error)
      toast.error(error.message || 'Failed to reset settings')
    } finally {
      setSaving(false)
    }
  }

  // Preview examples
  const getPreviewExamples = () => {
    if (!settings) return null

    const sampleNumber = 1234567.89
    const sampleDate = new Date()
    const sampleCurrency = 50000

    return {
      number: settingsService.formatNumber(sampleNumber, {
        ...settings,
        number_format: watchedNumberFormat,
        decimal_places: watchedDecimalPlaces,
      }),
      currency: settingsService.formatCurrency(sampleCurrency, {
        ...settings,
        currency: watchedCurrency,
        number_format: watchedNumberFormat,
        decimal_places: watchedDecimalPlaces,
      }),
      date: settingsService.formatDate(sampleDate, {
        ...settings,
        date_format: watchedDateFormat,
      }),
    }
  }

  const previews = getPreviewExamples()

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    )
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box display="flex" alignItems="center" gap={2} mb={3}>
        <SettingsIcon sx={{ fontSize: 32 }} />
        <Box>
          <Typography variant="h4">
            General Settings
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Configure system-wide preferences and formats
          </Typography>
        </Box>
      </Box>

      {fiscalYearLabel && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Current Fiscal Year: <strong>{fiscalYearLabel}</strong>
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)}>
        <Grid container spacing={3}>
          {/* Fiscal Year Configuration */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <CalendarToday color="primary" />
                <Typography variant="h6">
                  Fiscal Year Configuration
                </Typography>
              </Box>
              <Divider sx={{ mb: 3 }} />
              
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="fiscal_year_start"
                    control={control}
                    rules={{
                      required: 'Fiscal year start is required',
                      pattern: {
                        value: /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/,
                        message: 'Invalid format. Use MM-DD (e.g., 04-01)',
                      },
                    }}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Fiscal Year Start"
                        fullWidth
                        required
                        placeholder="04-01"
                        helperText={errors.fiscal_year_start?.message || 'Format: MM-DD (e.g., 04-01 for April 1st)'}
                        error={!!errors.fiscal_year_start}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="fiscal_year_end"
                    control={control}
                    rules={{
                      required: 'Fiscal year end is required',
                      pattern: {
                        value: /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/,
                        message: 'Invalid format. Use MM-DD (e.g., 03-31)',
                      },
                    }}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Fiscal Year End"
                        fullWidth
                        required
                        placeholder="03-31"
                        helperText={errors.fiscal_year_end?.message || 'Format: MM-DD (e.g., 03-31 for March 31st)'}
                        error={!!errors.fiscal_year_end}
                      />
                    )}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* Currency Settings */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <AttachMoney color="primary" />
                <Typography variant="h6">
                  Currency Settings
                </Typography>
              </Box>
              <Divider sx={{ mb: 3 }} />
              
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="currency"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Currency</InputLabel>
                        <Select {...field} label="Currency">
                          {SUPPORTED_CURRENCIES.map((currency) => (
                            <MenuItem key={currency.code} value={currency.code}>
                              {currency.symbol} - {currency.name} ({currency.code})
                            </MenuItem>
                          ))}
                        </Select>
                        <FormHelperText>
                          {previews && `Preview: ${previews.currency}`}
                        </FormHelperText>
                      </FormControl>
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="currency_position"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Currency Symbol Position</InputLabel>
                        <Select {...field} label="Currency Symbol Position">
                          <MenuItem value="before">Before Amount (₹1,000)</MenuItem>
                          <MenuItem value="after">After Amount (1,000₹)</MenuItem>
                        </Select>
                      </FormControl>
                    )}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* Date and Time Settings */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <Schedule color="primary" />
                <Typography variant="h6">
                  Date and Time Settings
                </Typography>
              </Box>
              <Divider sx={{ mb: 3 }} />
              
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="date_format"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Date Format</InputLabel>
                        <Select {...field} label="Date Format">
                          {DATE_FORMATS.map((format) => (
                            <MenuItem key={format.value} value={format.value}>
                              {format.label}
                            </MenuItem>
                          ))}
                        </Select>
                        <FormHelperText>
                          {previews && `Preview: ${previews.date}`}
                        </FormHelperText>
                      </FormControl>
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="time_format"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Time Format</InputLabel>
                        <Select {...field} label="Time Format">
                          <MenuItem value="12h">12-hour (01:30 PM)</MenuItem>
                          <MenuItem value="24h">24-hour (13:30)</MenuItem>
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
                          {SUPPORTED_TIMEZONES.map((tz) => (
                            <MenuItem key={tz.value} value={tz.value}>
                              {tz.label}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="week_start"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Week Starts On</InputLabel>
                        <Select {...field} label="Week Starts On">
                          <MenuItem value="sunday">Sunday</MenuItem>
                          <MenuItem value="monday">Monday</MenuItem>
                        </Select>
                      </FormControl>
                    )}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* Number Format Settings */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Box display="flex" alignItems="center" gap={1} mb={2}>
                <FormatListNumbered color="primary" />
                <Typography variant="h6">
                  Number Format Settings
                </Typography>
              </Box>
              <Divider sx={{ mb: 3 }} />
              
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="number_format"
                    control={control}
                    render={({ field }) => (
                      <FormControl fullWidth>
                        <InputLabel>Number Format</InputLabel>
                        <Select {...field} label="Number Format">
                          {NUMBER_FORMATS.map((format) => (
                            <MenuItem key={format.value} value={format.value}>
                              <Box>
                                <Typography variant="body2">{format.label}</Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {format.description}
                                </Typography>
                              </Box>
                            </MenuItem>
                          ))}
                        </Select>
                        <FormHelperText>
                          {previews && `Preview: ${previews.number}`}
                        </FormHelperText>
                      </FormControl>
                    )}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Controller
                    name="decimal_places"
                    control={control}
                    rules={{
                      min: { value: 0, message: 'Minimum 0 decimal places' },
                      max: { value: 10, message: 'Maximum 10 decimal places' },
                    }}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Decimal Places"
                        type="number"
                        fullWidth
                        inputProps={{ min: 0, max: 10 }}
                        error={!!errors.decimal_places}
                        helperText={errors.decimal_places?.message || 'Number of decimal places for amounts'}
                      />
                    )}
                  />
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* Preview Card */}
          {previews && (
            <Grid item xs={12}>
              <Card sx={{ bgcolor: 'primary.50', border: '1px solid', borderColor: 'primary.200' }}>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Format Preview
                  </Typography>
                  <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                    <Chip label={`Number: ${previews.number}`} color="primary" variant="outlined" />
                    <Chip label={`Currency: ${previews.currency}`} color="primary" variant="outlined" />
                    <Chip label={`Date: ${previews.date}`} color="primary" variant="outlined" />
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          )}

          {/* Action Buttons */}
          <Grid item xs={12}>
            <Box display="flex" justifyContent="space-between" gap={2}>
              <Button
                variant="outlined"
                color="warning"
                startIcon={<RefreshIcon />}
                onClick={handleResetToDefaults}
                disabled={saving}
              >
                Reset to Defaults
              </Button>
              <Box display="flex" gap={2}>
                <Button
                  variant="outlined"
                  onClick={() => loadSettings()}
                  disabled={saving || !isDirty}
                >
                  Cancel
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
            </Box>
          </Grid>
        </Grid>
      </form>
    </Container>
  )
}
