'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Avatar,
  Button,
  TextField,
  Grid,
  IconButton,
  Divider,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip
} from '@mui/material'
import {
  ArrowBack,
  Edit,
  Save,
  Cancel,
  Business,
  Person,
  Email,
  Phone,
  LocationOn,
  Verified,
  Warning
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'

/**
 * Where each field lives in the deployed schema (shared with the retailer app):
 *   seller_details: business_name, owner_name, location_address, address (jsonb), gst_number
 *   profiles:       phone_number (login identity), role, status, location_address,
 *                   business_details (jsonb: shopName, ownerName, address, email, ...)
 * There is no profiles.business_name / owner_name / email / address column; writing them
 * failed the whole update.
 */
interface Profile {
  id: string
  business_name: string
  owner_name: string
  email: string
  phone: string
  address: any
  role: string
  is_active: boolean
  created_at: string
  updated_at?: string | null
  business_details?: Record<string, any> | null
  seller_details?: any
}

export default function ProfilePage() {
  const router = useRouter()
  const { user, sellerDetails, refreshUser } = useAuth()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editForm, setEditForm] = useState({
    business_name: '',
    owner_name: '',
    email: '',
    phone: '',
    address: ''
  })

  const supabase = createClient()

  const fetchProfile = useCallback(async () => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    try {
      setLoading(true)

      const [{ data: profileData, error: profileError }, { data: sellerData }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('seller_details').select('*').eq('user_id', user.id).maybeSingle(),
      ])

      if (profileError || !profileData) {
        console.error('Error fetching profile:', profileError?.message)
        setError('Failed to load profile')
        return
      }

      const bd = (profileData.business_details && typeof profileData.business_details === 'object')
        ? profileData.business_details
        : {}

      const addressText =
        sellerData?.location_address ||
        (sellerData?.address && typeof sellerData.address === 'object'
          ? [sellerData.address.street, sellerData.address.city, sellerData.address.state, sellerData.address.pincode]
              .filter(Boolean)
              .join(', ')
          : '') ||
        profileData.location_address ||
        (typeof bd.address === 'string' ? bd.address : '') ||
        ''

      const combinedProfile: Profile = {
        ...profileData,
        business_name: sellerData?.business_name || bd.shopName || '',
        owner_name: sellerData?.owner_name || bd.ownerName || '',
        email: bd.email || '',
        phone: profileData.phone_number || '',
        address: addressText,
        is_active:
          String(profileData.status ?? '').toLowerCase() === 'active' ||
          sellerData?.status === 'approved',
        business_details: bd,
        seller_details: sellerData ?? null,
      }

      setProfile(combinedProfile)
      setEditForm({
        business_name: combinedProfile.business_name,
        owner_name: combinedProfile.owner_name,
        email: combinedProfile.email,
        phone: combinedProfile.phone,
        address: combinedProfile.address || ''
      })
    } catch (error) {
      console.error('Error in fetchProfile:', (error as any)?.message ?? error)
      setError('Failed to load profile')
    } finally {
      setLoading(false)
    }
  }, [user?.id, supabase])

  useEffect(() => {
    fetchProfile()
  }, [fetchProfile])

  const handleEdit = () => {
    setEditing(true)
    setError('')
  }

  const handleCancel = () => {
    setEditing(false)
    if (profile) {
      setEditForm({
        business_name: profile.business_name || '',
        owner_name: profile.owner_name || '',
        email: profile.email || '',
        phone: profile.phone || '',
        address: profile.address || ''
      })
    }
  }

  const handleSave = async () => {
    if (!user?.id || !profile) return
    if (!editForm.business_name.trim()) {
      setError('Business name is required')
      return
    }
    try {
      setSaving(true)
      setError('')

      const businessName = editForm.business_name.trim()
      const ownerName = editForm.owner_name.trim()
      const address = editForm.address.trim()
      const email = editForm.email.trim()

      // 1. Business identity -> seller_details. UPDATE when the row exists: an upsert also
      //    has to pass the INSERT policy, which seller_details does not grant. Upsert (on
      //    user_id, so it can never raise 23505) only when there is no row yet.
      const sellerPatch = {
        business_name: businessName,
        owner_name: ownerName || null,
        location_address: address || null,
        updated_at: new Date().toISOString(),
      }
      const sellerResult = profile.seller_details
        ? await supabase.from('seller_details').update(sellerPatch).eq('user_id', user.id)
        : await supabase
            .from('seller_details')
            .upsert(
              { user_id: user.id, seller_type: 'wholesaler', ...sellerPatch },
              { onConflict: 'user_id' }
            )

      if (sellerResult.error) {
        console.error('Error updating seller details:', sellerResult.error.message)
        setError(`Could not save business details: ${sellerResult.error.message}`)
        return
      }

      // 2. Profile-level fields -> profiles. business_details is MERGED so keys the retailer
      //    app or sign-up stored (and this page does not edit) are preserved. phone_number
      //    is the login identity and is not editable here.
      const mergedDetails = {
        ...(profile.business_details ?? {}),
        shopName: businessName,
        ownerName: ownerName || (profile.business_details as any)?.ownerName || null,
        address: address || (profile.business_details as any)?.address || null,
        email: email || null,
      }
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          business_details: mergedDetails,
          location_address: address || null,
        })
        .eq('id', user.id)

      if (profileError) {
        console.error('Error updating profile:', profileError.message)
        setError(`Business details saved, but the profile could not be updated: ${profileError.message}`)
        return
      }

      await fetchProfile()
      // Keep the header / sidebar business name in step.
      refreshUser?.().catch(() => undefined)
      setEditing(false)
    } catch (error) {
      console.error('Error in handleSave:', (error as any)?.message ?? error)
      setError('Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  const formatAddress = (address: any) => {
    if (!address) return 'No address provided'
    if (typeof address === 'string') return address
    if (typeof address === 'object') {
      const { street, city, state, pincode } = address
      return [street, city, state, pincode].filter(Boolean).join(', ')
    }
    return 'No address provided'
  }

  const getInitials = (name: string) => {
    if (!name) return 'UN'
    return name
      .split(' ')
      .map(word => word.charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
      </Box>
    )
  }

  if (!profile) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Profile not found</Alert>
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
            Profile
          </Typography>
        </Box>
        {!editing && (
          <Button
            variant="contained"
            startIcon={<Edit />}
            onClick={handleEdit}
          >
            Edit Profile
          </Button>
        )}
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Profile Card */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar
                src={sellerDetails?.profile_image_url || ''}
                sx={{
                  width: 120,
                  height: 120,
                  mx: 'auto',
                  mb: 2,
                  bgcolor: 'primary.main',
                  fontSize: '2rem'
                }}
              >
                {getInitials(profile.business_name || profile.owner_name)}
              </Avatar>
              <Typography variant="h5" gutterBottom>
                {profile.business_name || 'Business Name'}
              </Typography>
              <Typography variant="body1" color="text.secondary" gutterBottom>
                {profile.owner_name || 'Owner Name'}
              </Typography>
              <Chip
                label={profile.role?.charAt(0).toUpperCase() + profile.role?.slice(1) || 'User'}
                color="primary"
                sx={{ mb: 2 }}
              />
              <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1 }}>
                {profile.is_active ? (
                  <>
                    <Verified color="success" />
                    <Typography variant="body2" color="success.main">
                      Active Account
                    </Typography>
                  </>
                ) : (
                  <>
                    <Warning color="warning" />
                    <Typography variant="body2" color="warning.main">
                      Inactive Account
                    </Typography>
                  </>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Details Card */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Profile Details
              </Typography>
              <Divider sx={{ mb: 3 }} />

              {editing ? (
                <Grid container spacing={3}>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Business Name"
                      value={editForm.business_name}
                      onChange={(e) => setEditForm({ ...editForm, business_name: e.target.value })}
                      InputProps={{
                        startAdornment: <Business sx={{ mr: 1, color: 'text.secondary' }} />
                      }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Owner Name"
                      value={editForm.owner_name}
                      onChange={(e) => setEditForm({ ...editForm, owner_name: e.target.value })}
                      InputProps={{
                        startAdornment: <Person sx={{ mr: 1, color: 'text.secondary' }} />
                      }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Email"
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      InputProps={{
                        startAdornment: <Email sx={{ mr: 1, color: 'text.secondary' }} />
                      }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Phone"
                      value={editForm.phone}
                      disabled
                      helperText="Your sign-in number. Contact support to change it."
                      InputProps={{
                        startAdornment: <Phone sx={{ mr: 1, color: 'text.secondary' }} />
                      }}
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Address"
                      multiline
                      rows={3}
                      value={editForm.address}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                      InputProps={{
                        startAdornment: <LocationOn sx={{ mr: 1, color: 'text.secondary', alignSelf: 'flex-start', mt: 1 }} />
                      }}
                      helperText="Shown on your invoices"
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                      <Button
                        variant="outlined"
                        startIcon={<Cancel />}
                        onClick={handleCancel}
                        disabled={saving}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="contained"
                        startIcon={saving ? <CircularProgress size={20} /> : <Save />}
                        onClick={handleSave}
                        disabled={saving}
                      >
                        {saving ? 'Saving...' : 'Save Changes'}
                      </Button>
                    </Box>
                  </Grid>
                </Grid>
              ) : (
                <Grid container spacing={3}>
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                      <Business color="primary" />
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Business Name
                        </Typography>
                        <Typography variant="body1">
                          {profile.business_name || 'Not provided'}
                        </Typography>
                      </Box>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                      <Person color="primary" />
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Owner Name
                        </Typography>
                        <Typography variant="body1">
                          {profile.owner_name || 'Not provided'}
                        </Typography>
                      </Box>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                      <Email color="primary" />
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Email
                        </Typography>
                        <Typography variant="body1">
                          {profile.email || 'Not provided'}
                        </Typography>
                      </Box>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                      <Phone color="primary" />
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Phone
                        </Typography>
                        <Typography variant="body1">
                          {profile.phone || 'Not provided'}
                        </Typography>
                      </Box>
                    </Box>
                  </Grid>
                  <Grid item xs={12}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 2 }}>
                      <LocationOn color="primary" sx={{ mt: 0.5 }} />
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Address
                        </Typography>
                        <Typography variant="body1">
                          {formatAddress(profile.address)}
                        </Typography>
                      </Box>
                    </Box>
                  </Grid>
                  <Grid item xs={12}>
                    <Divider sx={{ my: 2 }} />
                    <Typography variant="body2" color="text.secondary">
                      Account created: {new Date(profile.created_at).toLocaleDateString()}
                    </Typography>
                    {profile.updated_at && (
                      <Typography variant="body2" color="text.secondary">
                        Last updated: {new Date(profile.updated_at).toLocaleDateString()}
                      </Typography>
                    )}
                  </Grid>
                </Grid>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}