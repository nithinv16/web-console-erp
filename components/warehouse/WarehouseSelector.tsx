'use client'

import { useState, useEffect } from 'react'
import {
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Box,
  Typography,
  Chip,
  CircularProgress,
  SelectChangeEvent
} from '@mui/material'
import { Warehouse as WarehouseIcon, Warning as WarningIcon } from '@mui/icons-material'
import { warehouseService } from '@/lib/services/warehouse'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import type { Database } from '@/types/database'

type Warehouse = Database['public']['Tables']['warehouses']['Row']

interface WarehouseSelectorProps {
  value?: string
  onChange: (warehouseId: string) => void
  label?: string
  required?: boolean
  error?: boolean
  helperText?: string
  disabled?: boolean
  showCapacity?: boolean
  onlyActive?: boolean
}

export function WarehouseSelector({
  value,
  onChange,
  label = 'Warehouse',
  required = false,
  error = false,
  helperText,
  disabled = false,
  showCapacity = false,
  onlyActive = true
}: WarehouseSelectorProps) {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (sellerId) {
      loadWarehouses()
    }
  }, [sellerId, onlyActive])

  const loadWarehouses = async () => {
    if (!sellerId) return
    
    try {
      setLoading(true)
      const data = onlyActive
        ? await warehouseService.getActiveByCompany(sellerId)
        : await warehouseService.getByCompany(sellerId)
      setWarehouses(data)
    } catch (error) {
      console.error('Failed to load warehouses:', error)
      setWarehouses([])
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (event: SelectChangeEvent) => {
    onChange(event.target.value)
  }

  const getUtilizationPercentage = (warehouse: Warehouse) => {
    if (!warehouse.capacity) return 0
    return (warehouse.current_utilization / warehouse.capacity) * 100
  }

  const isNearCapacity = (warehouse: Warehouse) => {
    return getUtilizationPercentage(warehouse) >= 80
  }

  const formatAddress = (warehouse: Warehouse) => {
    const addr = warehouse.address as any
    if (!addr) return ''
    return `${addr.city || ''}, ${addr.state || ''}`
  }

  if (loading) {
    return (
      <FormControl fullWidth disabled>
        <InputLabel>{label}</InputLabel>
        <Select value="" label={label}>
          <MenuItem value="">
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CircularProgress size={20} />
              <Typography>Loading warehouses...</Typography>
            </Box>
          </MenuItem>
        </Select>
      </FormControl>
    )
  }

  if (warehouses.length === 0) {
    return (
      <FormControl fullWidth disabled error={error}>
        <InputLabel>{label}</InputLabel>
        <Select value="" label={label}>
          <MenuItem value="">
            <Typography color="text.secondary">No warehouses available</Typography>
          </MenuItem>
        </Select>
        {helperText && (
          <Typography variant="caption" color="error" sx={{ mt: 0.5, ml: 1.75 }}>
            {helperText}
          </Typography>
        )}
      </FormControl>
    )
  }

  return (
    <FormControl fullWidth required={required} error={error} disabled={disabled}>
      <InputLabel>{label}</InputLabel>
      <Select
        value={value || ''}
        onChange={handleChange}
        label={label}
        renderValue={(selected) => {
          const warehouse = warehouses.find(w => w.id === selected)
          if (!warehouse) return ''
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <WarehouseIcon fontSize="small" />
              <Typography>{warehouse.name}</Typography>
              {showCapacity && warehouse.capacity && (
                <Chip
                  label={`${getUtilizationPercentage(warehouse).toFixed(0)}%`}
                  size="small"
                  color={isNearCapacity(warehouse) ? 'warning' : 'default'}
                />
              )}
            </Box>
          )
        }}
      >
        {warehouses.map((warehouse) => (
          <MenuItem key={warehouse.id} value={warehouse.id}>
            <Box sx={{ width: '100%' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <WarehouseIcon fontSize="small" color="action" />
                  <Typography variant="body1" fontWeight="medium">
                    {warehouse.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    ({warehouse.code})
                  </Typography>
                </Box>
                {showCapacity && isNearCapacity(warehouse) && (
                  <Chip
                    icon={<WarningIcon />}
                    label="Near Capacity"
                    size="small"
                    color="warning"
                  />
                )}
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, ml: 4 }}>
                <Typography variant="caption" color="text.secondary">
                  {formatAddress(warehouse)}
                </Typography>
                {showCapacity && warehouse.capacity && (
                  <Typography variant="caption" color="text.secondary">
                    Capacity: {warehouse.current_utilization.toLocaleString()} / {warehouse.capacity.toLocaleString()} 
                    ({getUtilizationPercentage(warehouse).toFixed(1)}%)
                  </Typography>
                )}
              </Box>
            </Box>
          </MenuItem>
        ))}
      </Select>
      {helperText && (
        <Typography variant="caption" color={error ? 'error' : 'text.secondary'} sx={{ mt: 0.5, ml: 1.75 }}>
          {helperText}
        </Typography>
      )}
    </FormControl>
  )
}
