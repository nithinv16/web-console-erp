'use client'

import React, { useState, useEffect } from 'react'
import {
  FormHelperText,
  Box,
  Card,
  CardContent,
  Typography,
  Switch,
  FormControlLabel,
  Divider,
  Button,
  Grid,
  IconButton,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip
} from '@mui/material'
import {
  ArrowBack,
  Notifications,
  DarkMode,
  Language,
  Security,
  Save,
  Refresh
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useColorMode } from '@/contexts/ColorModeContext'
import { createClient } from '@/lib/supabase'

interface UserSettings {
  notifications_enabled: boolean
  order_updates_enabled: boolean
  promotions_enabled: boolean
  dark_mode: boolean
  language: string
  email_notifications: boolean
}

export default function SettingsPage() {
  // The theme is driven by ColorModeContext (localStorage 'dukaaon-theme'); the switch
  // used to save user_settings.dark_mode only, which nothing reads.
  const { mode, toggleColorMode } = useColorMode()
  const router = useRouter()
  const { user } = useAuth()
  const [settings, setSettings] = useState<UserSettings>({
    notifications_enabled: true,
    order_updates_enabled: true,
    promotions_enabled: false,
    dark_mode: false,
    language: 'en',
    email_notifications: true
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const supabase = createClient()

  const fetchSettings = async () => {
    try {
      setLoading(true)
      
      // Check if user_settings table exists and fetch settings
      const { data, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', user?.id)
        .single()

      if (error) {
        // If table doesn't exist, try to create it
        if (error.code === '42P01') {
          console.log('user_settings table does not exist, creating default settings...')
          // Use default settings for now
          setSettings({
            notifications_enabled: true,
            order_updates_enabled: true,
            promotions_enabled: false,
            dark_mode: false,
            language: 'en',
            email_notifications: true
          })
          setError('Settings table not found. Using default settings. Please contact administrator to set up the database.')
          return
        }
        
        if (error.code !== 'PGRST116') {
          console.error('Error fetching settings:', error)
          setError('Failed to load settings')
          return
        }
      }

      if (data) {
        setSettings({
          notifications_enabled: data.notifications_enabled ?? true,
          order_updates_enabled: data.order_updates_enabled ?? true,
          promotions_enabled: data.promotions_enabled ?? false,
          dark_mode: data.dark_mode ?? false,
          language: data.language ?? 'en',
          email_notifications: data.email_notifications ?? true
        })
      }
    } catch (error) {
      console.error('Error in fetchSettings:', error)
      setError('Failed to load settings')
    } finally {
      setLoading(false)
    }
  }

  const saveSettings = async () => {
    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const { error } = await supabase
        .from('user_settings')
        // Conflict on user_id (unique idx_user_settings_user_id). Without onConflict the
        // upsert keyed on the primary key, so saving an existing row always failed with
        // 23505 "duplicate key" and Settings could never be saved.
        .upsert(
          {
            user_id: user?.id,
            notifications_enabled: settings.notifications_enabled,
            order_updates_enabled: settings.order_updates_enabled,
            promotions_enabled: settings.promotions_enabled,
            dark_mode: settings.dark_mode,
            language: settings.language,
            email_notifications: settings.email_notifications,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id' }
        )

      if (error) {
        // If table doesn't exist, show helpful error
        if (error.code === '42P01') {
          setError('Settings table not found. Please contact administrator to set up the database. Your preferences have been saved locally for this session.')
          return
        }
        
        console.error('Error saving settings:', error)
        setError('Failed to save settings')
        return
      }

      setSuccess('Settings saved successfully!')
      setTimeout(() => setSuccess(''), 3000)
    } catch (error) {
      console.error('Error in saveSettings:', error)
      setError('Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (user?.id) {
      fetchSettings()
    }
  }, [user?.id])

  // user_settings is created by the shared database (trigger_create_user_settings on
  // profiles). The browser must never create schema: the previous helper called an
  // `exec_sql` RPC, which would let any signed-in user run arbitrary SQL if it existed.

  const handleSettingChange = (key: keyof UserSettings, value: boolean | string) => {
    setSettings(prev => ({
      ...prev,
      [key]: value
    }))
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <Typography>Loading settings...</Typography>
      </Box>
    )
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <IconButton onClick={() => router.back()} sx={{ mr: 2 }}>
            <ArrowBack />
          </IconButton>
          <Typography variant="h4">
            Settings
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={saving ? <Refresh className="animate-spin" /> : <Save />}
          onClick={saveSettings}
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 3 }}>
          {success}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Notifications Settings */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <Notifications color="primary" sx={{ mr: 1 }} />
                <Typography variant="h6">
                  Notifications
                </Typography>
              </Box>
              <Divider sx={{ mb: 2 }} />
              
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.notifications_enabled}
                    onChange={(e) => handleSettingChange('notifications_enabled', e.target.checked)}
                  />
                }
                label="Enable Notifications"
                sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', ml: 0 }}
              />
              
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.order_updates_enabled}
                    onChange={(e) => handleSettingChange('order_updates_enabled', e.target.checked)}
                    disabled={!settings.notifications_enabled}
                  />
                }
                label="Order Updates"
                sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', ml: 0 }}
              />
              
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.promotions_enabled}
                    onChange={(e) => handleSettingChange('promotions_enabled', e.target.checked)}
                    disabled={!settings.notifications_enabled}
                  />
                }
                label="Promotional Notifications"
                sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', ml: 0 }}
              />
              
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.email_notifications}
                    onChange={(e) => handleSettingChange('email_notifications', e.target.checked)}
                  />
                }
                label="Email Notifications"
                sx={{ display: 'flex', justifyContent: 'space-between', ml: 0 }}
              />
            </CardContent>
          </Card>
        </Grid>

        {/* Appearance Settings */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <DarkMode color="primary" sx={{ mr: 1 }} />
                <Typography variant="h6">
                  Appearance
                </Typography>
              </Box>
              <Divider sx={{ mb: 2 }} />
              
              <FormControlLabel
                control={
                  <Switch
                    checked={mode === 'dark'}
                    onChange={(e) => {
                      if ((mode === 'dark') !== e.target.checked) toggleColorMode()
                      handleSettingChange('dark_mode', e.target.checked)
                    }}
                  />
                }
                label="Dark Mode"
                sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', ml: 0 }}
              />
              
              <FormControl fullWidth>
                <InputLabel>Language</InputLabel>
                <Select
                  value={settings.language}
                  label="Language"
                  onChange={(e) => handleSettingChange('language', e.target.value)}
                  startAdornment={<Language sx={{ mr: 1, color: 'text.secondary' }} />}
                >
                  <MenuItem value="en">English</MenuItem>
                  <MenuItem value="hi">हिंदी (Hindi)</MenuItem>
                  <MenuItem value="ml">മലയാളം (Malayalam)</MenuItem>
                  <MenuItem value="ta">தமிழ் (Tamil)</MenuItem>
                  <MenuItem value="te">తెలుగు (Telugu)</MenuItem>
                  <MenuItem value="kn">ಕನ್ನಡ (Kannada)</MenuItem>
                  <MenuItem value="mr">मराठी (Marathi)</MenuItem>
                  <MenuItem value="bn">বাংলা (Bengali)</MenuItem>
                </Select>
                <FormHelperText>
                  The console is in English for now; your choice is saved for when other languages are added.
                </FormHelperText>
              </FormControl>
            </CardContent>
          </Card>
        </Grid>

        {/* Account Information */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <Security color="primary" sx={{ mr: 1 }} />
                <Typography variant="h6">
                  Account Information
                </Typography>
              </Box>
              <Divider sx={{ mb: 2 }} />
              
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    User ID
                  </Typography>
                  <Typography variant="body1" sx={{ mb: 2 }}>
                    {user?.id || 'Not available'}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Email
                  </Typography>
                  <Typography variant="body1" sx={{ mb: 2 }}>
                    {user?.email || 'Not available'}
                  </Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="body2" color="text.secondary">
                    Account Status
                  </Typography>
                  <Chip
                    label="Active"
                    color="success"
                    size="small"
                    sx={{ mt: 1 }}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}