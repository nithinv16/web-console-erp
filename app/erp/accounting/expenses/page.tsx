'use client'
/**
 * Business expenses (table `expenses`): rent, power, fuel, wages paid outside payroll,
 * etc. They feed the profit & loss on Financial Reports.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, IconButton, LinearProgress, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Tooltip, Typography,
} from '@mui/material'
import { Add, Delete, Edit } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { deleteExpense, EXPENSE_CATEGORIES, listExpenses, saveExpense } from '@/lib/repositories/erp-modules'
import { localDate } from '@/lib/services/print-document'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const METHODS = ['cash', 'upi', 'bank_transfer', 'cheque', 'card']
const today = () => localDate()
const monthStart = () => today().slice(0, 8) + '01'

const blank = () => ({
  expense_date: today(), category: 'Rent', description: '', supplier_id: null as string | null, vendor_name: '',
  amount: '', tax_amount: '0', payment_method: 'cash', reference_number: '', status: 'paid', notes: '',
})

export default function ExpensesPage() {
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [rows, setRows] = useState<any[]>([])
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(today())
  const [category, setCategory] = useState('')
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState(blank())
  const [saving, setSaving] = useState(false)

  const load = async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      setRows(await listExpenses(sellerId))
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    if (!sellerId) return
    load()
    ;(createClient() as any).from('suppliers').select('id, name').eq('seller_id', sellerId).order('name')
      .then(({ data }: any) => setSuppliers(data || []))
  }, [sellerId]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => rows.filter((r) => (!from || r.expense_date >= from) && (!to || r.expense_date <= to) && (!category || r.category === category)), [rows, from, to, category])
  const total = shown.reduce((s, r) => s + Number(r.amount || 0), 0)
  const gst = shown.reduce((s, r) => s + Number(r.tax_amount || 0), 0)
  const unpaid = shown.filter((r) => r.status === 'unpaid').reduce((s, r) => s + Number(r.amount || 0), 0)
  const byCategory = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of shown) m.set(r.category, (m.get(r.category) || 0) + Number(r.amount || 0))
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4)
  }, [shown])

  const openNew = () => { setEditingId(null); setDraft(blank()); setOpen(true) }
  const openEdit = (r: any) => {
    setEditingId(r.id)
    setDraft({
      expense_date: r.expense_date, category: r.category, description: r.description, supplier_id: r.supplier_id,
      vendor_name: r.vendor_name || '', amount: String(r.amount), tax_amount: String(r.tax_amount || 0),
      payment_method: r.payment_method || 'cash', reference_number: r.reference_number || '', status: r.status, notes: r.notes || '',
    })
    setOpen(true)
  }

  const amount = Number(draft.amount)
  const tax = Number(draft.tax_amount) || 0
  const invalid = !draft.description.trim() || !(amount > 0) || tax < 0 || tax > amount

  const save = async () => {
    if (invalid) return
    setSaving(true)
    try {
      await saveExpense(sellerId, editingId, {
        expense_date: draft.expense_date, category: draft.category, description: draft.description.trim(),
        supplier_id: draft.supplier_id, vendor_name: draft.vendor_name.trim() || null, amount, tax_amount: tax,
        payment_method: draft.payment_method, reference_number: draft.reference_number.trim() || null,
        status: draft.status, notes: draft.notes.trim() || null,
      })
      toast.success(editingId ? 'Expense updated' : 'Expense recorded')
      setOpen(false)
      load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (r: any) => {
    if (!confirm(`Delete expense ${r.expense_number}?`)) return
    try {
      await deleteExpense(sellerId, r.id)
      toast.success('Expense deleted')
      load()
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  return (
    <PageShell title="Expenses" subtitle="Running costs of the business. They reduce profit on Financial Reports."
      actions={<Button variant="contained" startIcon={<Add />} onClick={openNew}>Add Expense</Button>}>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={3}><Card><CardContent><Typography color="text.secondary">Total</Typography><Typography variant="h5">{money(total)}</Typography></CardContent></Card></Grid>
        <Grid item xs={6} md={3}><Card><CardContent><Typography color="text.secondary">GST paid (input credit)</Typography><Typography variant="h5">{money(gst)}</Typography></CardContent></Card></Grid>
        <Grid item xs={6} md={3}><Card><CardContent><Typography color="text.secondary">Unpaid</Typography><Typography variant="h5">{money(unpaid)}</Typography></CardContent></Card></Grid>
        <Grid item xs={6} md={3}><Card><CardContent><Typography color="text.secondary">Top categories</Typography>
          {byCategory.length === 0 ? <Typography>—</Typography> : byCategory.map(([k, v]) => <Typography key={k} variant="body2">{k}: {money(v)}</Typography>)}
        </CardContent></Card></Grid>
      </Grid>
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <TextField size="small" type="date" label="From" value={from} onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField size="small" type="date" label="To" value={to} onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField size="small" select label="Category" value={category} onChange={(e) => setCategory(e.target.value)} sx={{ minWidth: 200 }}>
            <MenuItem value="">All</MenuItem>
            {EXPENSE_CATEGORIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
          </TextField>
        </CardContent>
      </Card>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!loading && !error && shown.length === 0 && <Alert severity="info">No expenses in this period.</Alert>}
      {shown.length > 0 && (
        <Card>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow><TableCell>Date</TableCell><TableCell>#</TableCell><TableCell>Category</TableCell><TableCell>Description</TableCell><TableCell>Paid to</TableCell><TableCell align="right">Amount</TableCell><TableCell>Status</TableCell><TableCell /></TableRow>
              </TableHead>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell>{new Date(r.expense_date).toLocaleDateString('en-IN')}</TableCell>
                    <TableCell>{r.expense_number}</TableCell>
                    <TableCell>{r.category}</TableCell>
                    <TableCell>{r.description}</TableCell>
                    <TableCell>{r.supplier?.name || r.vendor_name || '—'}</TableCell>
                    <TableCell align="right">{money(r.amount)}</TableCell>
                    <TableCell><Chip size="small" label={r.status} color={r.status === 'paid' ? 'success' : 'warning'} /></TableCell>
                    <TableCell>
                      <Tooltip title="Edit"><IconButton size="small" onClick={() => openEdit(r)}><Edit fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Delete"><IconButton size="small" onClick={() => remove(r)}><Delete fontSize="small" /></IconButton></Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <Dialog open={open} onClose={() => !saving && setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit expense' : 'Add expense'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={6}><TextField label="Date" type="date" fullWidth value={draft.expense_date} onChange={(e) => setDraft({ ...draft, expense_date: e.target.value })} InputLabelProps={{ shrink: true }} /></Grid>
            <Grid item xs={6}>
              <TextField select label="Category" fullWidth value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                {EXPENSE_CATEGORIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12}><TextField label="Description" required fullWidth value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete options={suppliers} getOptionLabel={(s: any) => s.name}
                value={suppliers.find((s) => s.id === draft.supplier_id) || null}
                onChange={(_, s: any) => setDraft({ ...draft, supplier_id: s?.id ?? null })}
                renderInput={(p) => <TextField {...p} label="Supplier (optional)" />} />
            </Grid>
            <Grid item xs={12} sm={6}><TextField label="Or paid to" fullWidth value={draft.vendor_name} onChange={(e) => setDraft({ ...draft, vendor_name: e.target.value })} placeholder="e.g. KSEB, landlord" /></Grid>
            <Grid item xs={6}><TextField label="Amount (incl. GST)" type="number" required fullWidth value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} error={draft.amount !== '' && !(amount > 0)} /></Grid>
            <Grid item xs={6}><TextField label="of which GST" type="number" fullWidth value={draft.tax_amount} onChange={(e) => setDraft({ ...draft, tax_amount: e.target.value })} error={tax > amount} helperText={tax > amount ? 'More than the amount' : ' '} /></Grid>
            <Grid item xs={6}>
              <TextField select label="Paid by" fullWidth value={draft.payment_method} onChange={(e) => setDraft({ ...draft, payment_method: e.target.value })}>
                {METHODS.map((m) => <MenuItem key={m} value={m}>{m.replace('_', ' ')}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6}>
              <TextField select label="Status" fullWidth value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
                <MenuItem value="paid">Paid</MenuItem><MenuItem value="unpaid">Unpaid (bill to pay)</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12}><TextField label="Reference / bill no." fullWidth value={draft.reference_number} onChange={(e) => setDraft({ ...draft, reference_number: e.target.value })} /></Grid>
          </Grid>
          <Box sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving || invalid}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  )
}
