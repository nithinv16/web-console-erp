'use client'
/** Staff master (table `employees`): who works here and what they are paid. */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton,
  InputAdornment, LinearProgress, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Tooltip, Typography,
} from '@mui/material'
import { Add, Delete, Edit, Search } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { deleteEmployee, listEmployees, saveEmployee } from '@/lib/repositories/erp-modules'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
const TYPES = [['full_time', 'Full time'], ['part_time', 'Part time'], ['contract', 'Contract'], ['daily_wage', 'Daily wage']]
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/

const blank = () => ({
  full_name: '', phone: '', email: '', designation: '', department: '', date_of_joining: '', employment_type: 'full_time',
  status: 'active', monthly_salary: '', allowances: '0', pan: '', uan: '', bank_account: '', bank_ifsc: '', address: '',
})

export default function EmployeesPage() {
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('active')
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState(blank())
  const [saving, setSaving] = useState(false)

  const load = async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      setRows(await listEmployees(sellerId))
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [sellerId]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => rows.filter((r) => (!statusFilter || r.status === statusFilter)).filter((r) => {
    const t = search.trim().toLowerCase()
    return !t || [r.full_name, r.employee_code, r.designation, r.department, r.phone].some((v) => (v || '').toLowerCase().includes(t))
  }), [rows, search, statusFilter])
  const active = rows.filter((r) => r.status === 'active')
  const monthlyCost = active.reduce((s, r) => s + Number(r.monthly_salary || 0) + Number(r.allowances || 0), 0)

  const openNew = () => { setEditingId(null); setDraft(blank()); setOpen(true) }
  const openEdit = (r: any) => {
    setEditingId(r.id)
    setDraft(Object.fromEntries(Object.keys(blank()).map((k) => [k, r[k] == null ? '' : String(r[k])])) as any)
    setOpen(true)
  }

  const pan = draft.pan.trim().toUpperCase()
  const ifsc = draft.bank_ifsc.trim().toUpperCase()
  const errors = {
    pan: pan && !PAN.test(pan) ? 'PAN looks like ABCDE1234F' : '',
    ifsc: ifsc && !IFSC.test(ifsc) ? 'IFSC looks like SBIN0001234' : '',
    salary: draft.monthly_salary !== '' && Number(draft.monthly_salary) < 0 ? 'Cannot be negative' : '',
  }
  const invalid = !draft.full_name.trim() || !!errors.pan || !!errors.ifsc || !!errors.salary

  const save = async () => {
    if (invalid) return
    setSaving(true)
    try {
      await saveEmployee(sellerId, editingId, {
        full_name: draft.full_name.trim(), phone: draft.phone.trim() || null, email: draft.email.trim() || null,
        designation: draft.designation.trim() || null, department: draft.department.trim() || null,
        date_of_joining: draft.date_of_joining || null, employment_type: draft.employment_type, status: draft.status,
        monthly_salary: Number(draft.monthly_salary) || 0, allowances: Number(draft.allowances) || 0,
        pan: pan || null, uan: draft.uan.trim() || null, bank_account: draft.bank_account.trim() || null,
        bank_ifsc: ifsc || null, address: draft.address.trim() || null,
      })
      toast.success(editingId ? 'Employee updated' : 'Employee added')
      setOpen(false)
      load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (r: any) => {
    if (!confirm(`Delete ${r.full_name}? Only possible if they have no payslips.`)) return
    try {
      await deleteEmployee(sellerId, r.id)
      toast.success('Employee deleted')
      load()
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  const f = (k: keyof ReturnType<typeof blank>, label: string, props: any = {}) => (
    <TextField label={label} fullWidth value={(draft as any)[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} {...props} />
  )

  return (
    <PageShell title="Employees" subtitle="Staff, roles and salaries. Payroll is generated from this list each month."
      actions={<Button variant="contained" startIcon={<Add />} onClick={openNew}>Add Employee</Button>}>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={4}><Card><CardContent><Typography color="text.secondary">Active staff</Typography><Typography variant="h5">{active.length}</Typography></CardContent></Card></Grid>
        <Grid item xs={6} md={4}><Card><CardContent><Typography color="text.secondary">Monthly salary cost</Typography><Typography variant="h5">{money(monthlyCost)}</Typography></CardContent></Card></Grid>
        <Grid item xs={12} md={4}><Card><CardContent><Typography color="text.secondary">Departments</Typography><Typography variant="h5">{new Set(active.map((r) => r.department).filter(Boolean)).size}</Typography></CardContent></Card></Grid>
      </Grid>
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <TextField size="small" placeholder="Search name, code, role, phone" value={search} onChange={(e) => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }} sx={{ minWidth: 280 }} />
          <TextField size="small" select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="">All</MenuItem><MenuItem value="active">Active</MenuItem><MenuItem value="inactive">Inactive</MenuItem><MenuItem value="terminated">Left</MenuItem>
          </TextField>
        </CardContent>
      </Card>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!loading && !error && shown.length === 0 && <Alert severity="info">No employees yet.</Alert>}
      {shown.length > 0 && (
        <Card>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow><TableCell>Code</TableCell><TableCell>Name</TableCell><TableCell>Role</TableCell><TableCell>Phone</TableCell><TableCell>Type</TableCell><TableCell align="right">Monthly pay</TableCell><TableCell>Status</TableCell><TableCell /></TableRow>
              </TableHead>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell>{r.employee_code}</TableCell>
                    <TableCell>{r.full_name}</TableCell>
                    <TableCell>{[r.designation, r.department].filter(Boolean).join(' · ') || '—'}</TableCell>
                    <TableCell>{r.phone || '—'}</TableCell>
                    <TableCell>{TYPES.find(([k]) => k === r.employment_type)?.[1]}</TableCell>
                    <TableCell align="right">{money(Number(r.monthly_salary) + Number(r.allowances))}</TableCell>
                    <TableCell><Chip size="small" label={r.status === 'terminated' ? 'left' : r.status} color={r.status === 'active' ? 'success' : 'default'} /></TableCell>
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

      <Dialog open={open} onClose={() => !saving && setOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editingId ? 'Edit employee' : 'Add employee'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} md={6}>{f('full_name', 'Full name', { required: true })}</Grid>
            <Grid item xs={6} md={3}>{f('phone', 'Phone')}</Grid>
            <Grid item xs={6} md={3}>{f('email', 'Email', { type: 'email' })}</Grid>
            <Grid item xs={6} md={3}>{f('designation', 'Designation', { placeholder: 'e.g. Salesman' })}</Grid>
            <Grid item xs={6} md={3}>{f('department', 'Department', { placeholder: 'e.g. Godown' })}</Grid>
            <Grid item xs={6} md={3}>{f('date_of_joining', 'Joined on', { type: 'date', InputLabelProps: { shrink: true } })}</Grid>
            <Grid item xs={6} md={3}>
              <TextField select label="Type" fullWidth value={draft.employment_type} onChange={(e) => setDraft({ ...draft, employment_type: e.target.value })}>
                {TYPES.map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} md={3}>{f('monthly_salary', 'Basic salary / month', { type: 'number', error: !!errors.salary, helperText: errors.salary || ' ' })}</Grid>
            <Grid item xs={6} md={3}>{f('allowances', 'Allowances / month', { type: 'number' })}</Grid>
            <Grid item xs={6} md={3}>{f('pan', 'PAN', { inputProps: { maxLength: 10, style: { textTransform: 'uppercase' } }, error: !!errors.pan, helperText: errors.pan || ' ' })}</Grid>
            <Grid item xs={6} md={3}>{f('uan', 'PF UAN')}</Grid>
            <Grid item xs={6} md={4}>{f('bank_account', 'Bank account no.')}</Grid>
            <Grid item xs={6} md={4}>{f('bank_ifsc', 'IFSC', { inputProps: { maxLength: 11, style: { textTransform: 'uppercase' } }, error: !!errors.ifsc, helperText: errors.ifsc || ' ' })}</Grid>
            <Grid item xs={12} md={4}>
              <TextField select label="Status" fullWidth value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
                <MenuItem value="active">Active</MenuItem><MenuItem value="inactive">Inactive</MenuItem><MenuItem value="terminated">Left the business</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12}>{f('address', 'Address', { multiline: true, minRows: 2 })}</Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving || invalid}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  )
}
