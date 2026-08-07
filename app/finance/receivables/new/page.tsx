// @ts-nocheck
'use client'

import React, { useState } from 'react'
import { Box, Typography, Paper, Tabs, Tab } from '@mui/material'
import { useRouter } from 'next/navigation'
import InvoiceForm from '@/components/finance/InvoiceForm'

export default function NewReceivableInvoicePage() {
  const router = useRouter()
  const [invoiceType, setInvoiceType] = useState<'sales' | 'purchase'>('sales')

  const handleTabChange = (_event: React.SyntheticEvent, newValue: 'sales' | 'purchase') => {
    setInvoiceType(newValue)
  }

  const handleSuccess = () => {
    router.push('/finance/receivables')
  }

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Create New Receivable Invoice
      </Typography>

      <Paper sx={{ mb: 3 }}>
        <Tabs value={invoiceType} onChange={handleTabChange}>
          <Tab label="Sales Invoice" value="sales" />
          <Tab label="Purchase Invoice" value="purchase" />
        </Tabs>
      </Paper>

      <InvoiceForm invoiceType={invoiceType} onSuccess={handleSuccess} />
    </Box>
  )
}

