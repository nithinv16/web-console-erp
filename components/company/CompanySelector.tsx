'use client'

import { useState, useEffect } from 'react'
import {
  FormControl,
  Select,
  MenuItem,
  Box,
  Typography,
  Avatar,
  CircularProgress,
  SelectChangeEvent,
} from '@mui/material'
import { Business as BusinessIcon } from '@mui/icons-material'
import { companyService } from '@/lib/services/company'
import { useAuth } from '@/contexts/AuthContext'
import type { Database } from '@/types/database'

type Company = Database['public']['Tables']['companies']['Row']

interface CompanySelectorProps {
  onCompanyChange?: (companyId: string) => void
  variant?: 'standard' | 'outlined' | 'filled'
  size?: 'small' | 'medium'
}

export default function CompanySelector({
  onCompanyChange,
  variant = 'outlined',
  size = 'small',
}: CompanySelectorProps) {
  const { user } = useAuth()
  const [companies, setCompanies] = useState<Company[]>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (user?.id) {
      loadCompanies()
    }
  }, [user?.id])

  const loadCompanies = async () => {
    if (!user?.id) return

    try {
      setLoading(true)
      const userCompanies = await companyService.getUserCompanies(user.id)
      setCompanies(userCompanies)

      // Set default selected company
      if (userCompanies.length > 0) {
        const defaultCompany = userCompanies[0]
        setSelectedCompanyId(defaultCompany.id)
        onCompanyChange?.(defaultCompany.id)
      }
    } catch (error) {
      console.error('Error loading companies:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleCompanyChange = (event: SelectChangeEvent<string>) => {
    const companyId = event.target.value
    setSelectedCompanyId(companyId)
    onCompanyChange?.(companyId)
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <CircularProgress size={20} />
        <Typography variant="body2" color="text.secondary">
          Loading companies...
        </Typography>
      </Box>
    )
  }

  if (companies.length === 0) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <BusinessIcon color="disabled" />
        <Typography variant="body2" color="text.secondary">
          No companies available
        </Typography>
      </Box>
    )
  }

  // If only one company, show it without dropdown
  if (companies.length === 1) {
    const company = companies[0]
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Avatar
          src={company.logo_url || undefined}
          sx={{ width: 32, height: 32 }}
        >
          <BusinessIcon />
        </Avatar>
        <Typography variant="body2" fontWeight={500}>
          {company.name}
        </Typography>
      </Box>
    )
  }

  return (
    <FormControl variant={variant} size={size} sx={{ minWidth: 200 }}>
      <Select
        value={selectedCompanyId}
        onChange={handleCompanyChange}
        displayEmpty
        renderValue={(selected) => {
          const company = companies.find((c) => c.id === selected)
          if (!company) return 'Select Company'

          return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Avatar
                src={company.logo_url || undefined}
                sx={{ width: 24, height: 24 }}
              >
                <BusinessIcon fontSize="small" />
              </Avatar>
              <Typography variant="body2">{company.name}</Typography>
            </Box>
          )
        }}
      >
        {companies.map((company) => (
          <MenuItem key={company.id} value={company.id}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Avatar
                src={company.logo_url || undefined}
                sx={{ width: 32, height: 32 }}
              >
                <BusinessIcon />
              </Avatar>
              <Box>
                <Typography variant="body2" fontWeight={500}>
                  {company.name}
                </Typography>
                {company.gst_number && (
                  <Typography variant="caption" color="text.secondary">
                    GST: {company.gst_number}
                  </Typography>
                )}
              </Box>
            </Box>
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  )
}
