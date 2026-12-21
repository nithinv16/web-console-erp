'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  Typography,
  InputAdornment
} from '@mui/material'
import { useForm, Controller } from 'react-hook-form'
import { warehouseService, type WarehouseWithUtilization } from '@/lib/services/warehouse'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import toast from 'react-hot-toast'

interface WarehouseFormProps {
  warehouse?: WarehouseWithUtilization | null
  onClose: (saved: boolean) => void
}

interface WarehouseFormData {
  code: string
  name: string
  street: string
  city: string
  state: string
  postal_code: string
  country: string
  manager_id?: string
  capacity?: number
  status: string
}

export function WarehouseForm({ warehouse, onClose }: WarehouseFormProps) {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [loading, setLoading] = useState(false)

  const {
    control,
    handleSubmit,
    formState: { errors }
  } = useForm({
    defaultValues: {
      code: warehouse?.code || '',
      name: warehouse?.name || '',
      street: (warehouse?.address as any)?.street || '',
      city: (warehouse?.address as any)?.city || '',
      state: (warehouse?.address as any)?.state || '',
      postal_code: (warehouse?.address as any)?.postal_code || '',
      country: (warehouse?.address as any)?.country || 'India',
      manager_id: warehouse?.manager_id || '',
      capacity: warehouse?.capacity || undefined,
      status: warehouse?.status || 'active'
    }
  })

  const onSubmit = async (data: WarehouseFormData) => {
    if (!sellerId) {
      toast.error('Company ID not found')
      return
    }

    try {
      setLoading(true)

      const warehouseData = {
        company_id: sellerId,
        code: data.code.trim(),
        name: data.name.trim(),
        address: {
          street: data.street.trim(),
          city: data.city.trim(),
          state: data.state.trim(),
          postal_code: data.postal_code.trim(),
          country: data.country.trim()
        },
        manager_id: data.manager_id?.trim() || undefined,
        capacity: data.capacity || undefined,
        current_utilization: warehouse?.current_utilization || 0,
        status: data.status
      }

      if (warehouse) {
        await warehouseService.updateWarehouse(warehouse.id, warehouseData)
        toast.success('Warehouse updated successfully')
      } else {
        await warehouseService.createWarehouse(warehouseData)
        toast.success('Warehouse created successfully')
      }

      onClose(true)
    } catch (error: any) {
      toast.error(error.message || 'Failed to save warehouse')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <DialogTitle>
        {warehouse ? 'Edit Warehouse' : 'Create New Warehouse'}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ mt: 2 }}>
          <Grid container spacing={3}>
            {/* Basic Information */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Basic Information
              </Typography>
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="code"
                control={control}
                rules={{
                  required: 'Warehouse code is required',
                  pattern: {
                    value: /^[A-Z0-9-]+$/,
                    message: 'Code must contain only uppercase letters, numbers, and hyphens'
                  }
                }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Warehouse Code"
                    fullWidth
                    required
                    error={!!errors.code}
                    helperText={(errors.code?.message as string) || 'e.g., WH-001, MAIN-WH'}
                    disabled={!!warehouse}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="name"
                control={control}
                rules={{ required: 'Warehouse name is required' }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Warehouse Name"
                    fullWidth
                    required
                    error={!!errors.name}
                    helperText={errors.name?.message as string}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="manager_id"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Manager ID"
                    fullWidth
                    helperText="Employee ID of warehouse manager"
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
                    </Select>
                  </FormControl>
                )}
              />
            </Grid>

            {/* Capacity */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Capacity Management
              </Typography>
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="capacity"
                control={control}
                rules={{
                  min: {
                    value: 1,
                    message: 'Capacity must be greater than 0'
                  }
                }}
                render={({ field: { onChange, value, ...field } }) => (
                  <TextField
                    {...field}
                    value={value || ''}
                    onChange={(e) => {
                      const val = e.target.value
                      onChange(val === '' ? undefined : Number(val))
                    }}
                    label="Maximum Capacity"
                    type="number"
                    fullWidth
                    error={!!errors.capacity}
                    helperText={(errors.capacity?.message as string) || 'Leave empty for unlimited capacity'}
                    InputProps={{
                      endAdornment: <InputAdornment position="end">units</InputAdornment>
                    }}
                  />
                )}
              />
            </Grid>

            {warehouse && (
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Current Utilization"
                  value={warehouse.current_utilization}
                  fullWidth
                  disabled
                  InputProps={{
                    endAdornment: <InputAdornment position="end">units</InputAdornment>
                  }}
                  helperText={`${warehouse.utilization_percentage.toFixed(1)}% utilized`}
                />
              </Grid>
            )}

            {/* Address */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                Address
              </Typography>
            </Grid>

            <Grid item xs={12}>
              <Controller
                name="street"
                control={control}
                rules={{ required: 'Street address is required' }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Street Address"
                    fullWidth
                    required
                    error={!!errors.street}
                    helperText={errors.street?.message as string}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="city"
                control={control}
                rules={{ required: 'City is required' }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="City"
                    fullWidth
                    required
                    error={!!errors.city}
                    helperText={errors.city?.message as string}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="state"
                control={control}
                rules={{ required: 'State is required' }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="State"
                    fullWidth
                    required
                    error={!!errors.state}
                    helperText={errors.state?.message as string}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="postal_code"
                control={control}
                rules={{
                  required: 'Postal code is required',
                  pattern: {
                    value: /^[0-9]{6}$/,
                    message: 'Invalid postal code (6 digits required)'
                  }
                }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Postal Code"
                    fullWidth
                    required
                    error={!!errors.postal_code}
                    helperText={errors.postal_code?.message as string}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="country"
                control={control}
                rules={{ required: 'Country is required' }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Country"
                    fullWidth
                    required
                    error={!!errors.country}
                    helperText={errors.country?.message as string}
                  />
                )}
              />
            </Grid>
          </Grid>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose(false)} disabled={loading}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={loading}
        >
          {loading ? 'Saving...' : warehouse ? 'Update' : 'Create'}
        </Button>
      </DialogActions>
    </form>
  )
}
