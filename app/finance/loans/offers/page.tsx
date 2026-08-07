// @ts-nocheck
'use client'

import React, { useEffect, useState } from 'react'
import { Box, Typography, Card, CardContent, Grid, Chip, Button, Alert, LinearProgress } from '@mui/material'
import { createClient } from '@/lib/supabase'

interface LoanOffer {
  id: string
  request_id: string
  lender_id: string | null
  principal: number
  rate_annual: number
  tenure_months: number
  fees: number
  status: 'offered' | 'accepted' | 'declined'
  created_at: string
}

export default function LoanOffersPage() {
  const supabase = createClient()
  const [offers, setOffers] = useState<LoanOffer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    try {
      setLoading(true)
      setError(null)
      const { data, error } = await supabase
        .from('loan_offers')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error && (error as any).code !== '42P01') throw error
      setOffers(data || [])
    } catch (err: any) {
      setError(err.message || 'Failed to load offers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleAccept = async (id: string) => {
    await fetch(`/api/ocen/offers/${id}/accept`, { method: 'POST' })
    load()
  }

  const handleDecline = async (id: string) => {
    await fetch(`/api/ocen/offers/${id}/decline`, { method: 'POST' })
    load()
  }

  const statusColor = (s: LoanOffer['status']) => s === 'accepted' ? 'success' : s === 'declined' ? 'error' : 'info'

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>Loan Offers</Typography>

      {loading && (<Box sx={{ mb: 2 }}><LinearProgress /></Box>)}
      {error && (<Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>)}

      <Grid container spacing={3}>
        {offers.map(offer => (
          <Grid item xs={12} md={6} key={offer.id}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Box>
                    <Typography variant="subtitle1">Request: {offer.request_id}</Typography>
                    <Typography variant="caption" color="text.secondary">Lender: {offer.lender_id || 'N/A'}</Typography>
                  </Box>
                  <Chip label={offer.status.toUpperCase()} color={statusColor(offer.status) as any} size="small" />
                </Box>
                <Typography variant="body2" sx={{ mt: 1 }}>
                  Principal: ₹{(offer.principal || 0).toLocaleString()} • Tenure: {offer.tenure_months} months • Rate: {offer.rate_annual}% • Fees: ₹{(offer.fees || 0).toLocaleString()}
                </Typography>
                <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                  <Button variant="contained" disabled={offer.status !== 'offered'} onClick={() => handleAccept(offer.id)}>Accept</Button>
                  <Button variant="outlined" disabled={offer.status !== 'offered'} onClick={() => handleDecline(offer.id)}>Decline</Button>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
        {offers.length === 0 && !loading && (
          <Grid item xs={12}><Alert severity="info">No offers available</Alert></Grid>
        )}
      </Grid>
    </Box>
  )
}

