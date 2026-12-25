'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Typography,
  Button,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  TextField,
  InputAdornment,
  Grid,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem
} from '@mui/material'
import {
  Add,
  Search,
  ReceiptLong,
  OpenInNew
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from 'react-hot-toast'
import { printReceipt, sellerBlock } from '@/lib/services/print-document'
import RecordCollectionDialog from '@/components/erp/RecordCollectionDialog'
import { listReceipts, reverseReceipt, type ReceiptRow } from '@/lib/repositories/credit'
import { Undo } from '@mui/icons-material'

interface PaymentRecord {
  id: string
  payment_number: string
  customer_name: string
  invoice_number: string
  date: string
  amount: number
  payment_method: 'cash' | 'bank_transfer' | 'cheque' | 'card' | 'upi'
  status: 'pending' | 'completed' | 'failed' | 'cancelled'
  reference_number?: string
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'pending': return 'warning'
    case 'completed': return 'success'
    case 'failed': return 'error'
    case 'cancelled': return 'default'
    default: return 'default'
  }
}

const getPaymentMethodLabel = (method: string) => {
  switch (method) {
    case 'cash': return 'Cash'
    case 'bank_transfer': return 'Bank Transfer'
    case 'cheque': return 'Cheque'
    case 'card': return 'Card'
    case 'upi': return 'UPI'
    default: return method
  }
}

export default function PaymentsPage() {
  const { user, sellerDetails } = useAuth()
  const [payments, setPayments] = useState<PaymentRecord[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const supabase = createClient()
  const [collectOpen, setCollectOpen] = useState(false)
  const [receipts, setReceipts] = useState<ReceiptRow[]>([])

  const fetchReceipts = async () => {
    if (!user?.id) return
    try {
      setReceipts(await listReceipts(user.id))
    } catch (e: any) {
      console.error('Error fetching receipts:', e)
    }
  }

  useEffect(() => {
    if (user) { fetchPayments(); fetchReceipts() }
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleReverse = async (r: ReceiptRow) => {
    const reason = window.prompt(`Reverse receipt ${r.receipt_number} (${r.customer_name}, ₹${r.amount})? Its bills become due again. Reason:`)
    if (!reason || !user?.id) return
    try {
      await reverseReceipt(user.id, r.id, reason)
      toast.success(`Receipt ${r.receipt_number} reversed`)
      fetchPayments(); fetchReceipts()
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  const fetchPayments = async () => {
    try {
      setLoading(true)
      // payments has payment_date (not date) and stores ids, not names: embed the
      // customer and invoice. Scoped to the seller explicitly rather than relying on RLS.
      const { data, error } = await supabase
        .from('payments')
        .select(
          'id, payment_number, payment_date, amount, payment_method, status, reference_number, customer:customers(business_name), invoice:invoices(invoice_number)'
        )
        .eq('seller_id', user!.id)
        .order('payment_date', { ascending: false })
      if (error) throw error
      setPayments(
        (data || []).map((p: any) => ({
          id: p.id,
          payment_number: p.payment_number || '',
          customer_name: p.customer?.business_name || 'Walk-in',
          invoice_number: p.invoice?.invoice_number || '-',
          date: p.payment_date,
          amount: Number(p.amount) || 0,
          payment_method: p.payment_method,
          status: p.status,
          reference_number: p.reference_number || undefined,
        }))
      )
    } catch (error: any) {
      console.error('Error fetching payments:', error)
      toast.error('Failed to load payments')
    } finally {
      setLoading(false)
    }
  }


  const filteredPayments = payments.filter(payment => {
    const matchesSearch = payment.payment_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         payment.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         payment.invoice_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (payment.reference_number || '').toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || payment.status === statusFilter
    return matchesSearch && matchesStatus
  })

  // One collection from a customer, split across their open bills (erp_record_receipt).
  const handleCreatePayment = () => setCollectOpen(true)

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Payments
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={handleCreatePayment}
        >
          Record collection
        </Button>
      </Box>
      <RecordCollectionDialog
        open={collectOpen}
        onClose={() => setCollectOpen(false)}
        onSaved={() => { fetchPayments(); fetchReceipts() }}
      />

      {receipts.length > 0 && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 1 }}>Receipts</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              One collection split across several bills. Each part also appears in the payments list below.
            </Typography>
            <TableContainer component={Paper}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Receipt #</TableCell><TableCell>Customer</TableCell><TableCell>Date</TableCell>
                    <TableCell align="right">Amount</TableCell><TableCell>Applied to</TableCell><TableCell>Status</TableCell><TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {receipts.slice(0, 50).map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.receipt_number}</TableCell>
                      <TableCell>{r.customer_name}</TableCell>
                      <TableCell>{new Date(r.payment_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</TableCell>
                      <TableCell align="right">₹{r.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                      <TableCell>{r.parts.map((p) => `${p.invoice_number} ₹${p.amount.toLocaleString('en-IN')}`).join(', ')}</TableCell>
                      <TableCell>
                        <Chip size="small" label={r.status === 'reversed' ? 'REVERSED' : 'COMPLETED'} color={r.status === 'reversed' ? 'default' : 'success'}
                          title={r.reversal_reason || undefined} />
                      </TableCell>
                      <TableCell>
                        <IconButton size="small" title="Print receipt" aria-label="Print receipt" onClick={() => {
                          const ok = printReceipt({
                            number: r.receipt_number,
                            date: new Date(r.payment_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
                            amount: r.amount,
                            method: getPaymentMethodLabel(String(r.payment_method || '').toLowerCase()),
                            reference: r.reference_number,
                            partyName: r.customer_name,
                            seller: sellerBlock(sellerDetails),
                            allocations: r.parts.map((p) => ({ invoiceNumber: p.invoice_number, amount: p.amount })),
                            reversed: r.status === 'reversed' ? r.reversal_reason || 'reversed' : null,
                          })
                          if (!ok) toast.error('Allow pop-ups to print the receipt')
                        }}>
                          <ReceiptLong />
                        </IconButton>
                        {r.status === 'completed' && (
                          <IconButton size="small" title="Reverse receipt" aria-label="Reverse receipt" onClick={() => handleReverse(r)}>
                            <Undo />
                          </IconButton>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <TextField
            fullWidth
            placeholder="Search payment, customer, invoice or reference"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
            }}
          />
        </Grid>
        <Grid item xs={12} md={3}>
          <FormControl fullWidth>
            <InputLabel>Status</InputLabel>
            <Select
              value={statusFilter}
              label="Status"
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <MenuItem value="all">All Status</MenuItem>
              <MenuItem value="pending">Pending</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
              <MenuItem value="failed">Failed</MenuItem>
              <MenuItem value="cancelled">Cancelled</MenuItem>
            </Select>
          </FormControl>
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Payment #</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Invoice #</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Amount</TableCell>
                  <TableCell>Method</TableCell>
                  <TableCell>Reference</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredPayments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>{payment.payment_number}</TableCell>
                    <TableCell>{payment.customer_name}</TableCell>
                    <TableCell>{payment.invoice_number}</TableCell>
                    <TableCell>{new Date(payment.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</TableCell>
                    <TableCell>₹{payment.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell>{getPaymentMethodLabel(String(payment.payment_method || '').toLowerCase())}</TableCell>
                    <TableCell>{payment.reference_number || '-'}</TableCell>
                    <TableCell>
                      <Chip
                        label={payment.status.toUpperCase()}
                        color={getStatusColor(payment.status) as any}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      {/* Payments are not edited or deleted: they are recorded through
                          erp_record_payment and reversed with a credit note. */}
                      {payment.invoice_number !== '-' && (
                        <IconButton size="small" title="View invoice" aria-label="View invoice"
                          onClick={() => router.push(`/erp/accounting/invoices?search=${encodeURIComponent(payment.invoice_number)}`)}>
                          <OpenInNew />
                        </IconButton>
                      )}
                      <IconButton size="small" title="Print receipt" aria-label="Print receipt"
                        onClick={() => {
                          const ok = printReceipt({
                            number: payment.payment_number,
                            date: new Date(payment.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
                            amount: payment.amount,
                            method: getPaymentMethodLabel(String(payment.payment_method || '').toLowerCase()),
                            reference: payment.reference_number,
                            invoiceNumber: payment.invoice_number !== '-' ? payment.invoice_number : null,
                            partyName: payment.customer_name,
                            seller: sellerBlock(sellerDetails),
                          })
                          if (!ok) toast.error('Allow pop-ups to print the receipt')
                        }}>
                        <ReceiptLong />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {filteredPayments.length === 0 && (
            <Alert severity="info" sx={{ mt: 2 }}>
              No payments found. Record your first payment to get started.
            </Alert>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}