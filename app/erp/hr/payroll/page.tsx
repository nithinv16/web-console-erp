'use client'
/**
 * Monthly payroll (table `payroll_records`). Generate drafts from the employee list,
 * adjust days and deductions, approve, mark paid. Gross / deductions / net are
 * computed by the database (generated columns); a paid record is locked.
 */
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton,
  LinearProgress, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material'
import { Delete, Edit } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { deletePayroll, generatePayroll, listEmployees, listPayroll, statutoryDeductions, updatePayroll } from '@/lib/repositories/erp-modules'
import { localDate } from '@/lib/services/print-document'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
const thisMonth = () => localDate().slice(0, 7)
const FIELDS: Array<[string, string]> = [
  ['basic', 'Basic'], ['allowances', 'Allowances'], ['overtime', 'Overtime'], ['bonus', 'Bonus'],
  ['pf', 'PF (employee)'], ['esi', 'ESI (employee)'], ['professional_tax', 'Professional tax'], ['tds', 'TDS'], ['other_deductions', 'Other deductions / advance'],
]

export default function PayrollPage() {
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [month, setMonth] = useState(thisMonth())
  const [rows, setRows] = useState<any[]>([])
  const [employees, setEmployees] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<any>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [payOpen, setPayOpen] = useState(false)
  const [paidOn, setPaidOn] = useState(localDate())
  const [payMethod, setPayMethod] = useState('bank_transfer')
  const period = `${month}-01`

  const load = async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      const [p, e] = await Promise.all([listPayroll(sellerId, period), listEmployees(sellerId)])
      setRows(p)
      setEmployees(e)
      setError(null)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [sellerId, month]) // eslint-disable-line react-hooks/exhaustive-deps

  const totals = useMemo(() => ({
    gross: rows.reduce((s, r) => s + Number(r.gross_pay || 0), 0),
    deductions: rows.reduce((s, r) => s + Number(r.total_deductions || 0), 0),
    net: rows.reduce((s, r) => s + Number(r.net_pay || 0), 0),
    paid: rows.filter((r) => r.status === 'paid').reduce((s, r) => s + Number(r.net_pay || 0), 0),
  }), [rows])
  const activeWithout = employees.filter((e) => e.status === 'active' && !rows.some((r) => r.employee_id === e.id)).length

  const generate = async () => {
    setBusy(true)
    try {
      const n = await generatePayroll(sellerId, period)
      toast.success(n ? `${n} payslip${n > 1 ? 's' : ''} drafted` : 'Everyone already has a payslip this month')
      load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const openEdit = (r: any) => {
    setEditing(r)
    setDraft(Object.fromEntries([['working_days', r.working_days], ['paid_days', r.paid_days], ...FIELDS.map(([k]) => [k, r[k]]), ['notes', r.notes || '']].map(([k, v]) => [k, String(v ?? '')])))
  }
  // Changing paid days prorates basic and allowances from the employee master.
  const setDays = (paid: string) => {
    const emp = employees.find((e) => e.id === editing.employee_id)
    const working = Number(draft.working_days) || 26
    const ratio = Math.min(1, Math.max(0, (Number(paid) || 0) / working))
    if (!emp) return setDraft({ ...draft, paid_days: paid })
    const basic = Math.round(Number(emp.monthly_salary) * ratio)
    const allowances = Math.round(Number(emp.allowances) * ratio)
    // PF and ESI follow the prorated wages.
    const { pf, esi } = statutoryDeductions(basic, basic + allowances + (Number(draft.overtime) || 0) + (Number(draft.bonus) || 0))
    setDraft({ ...draft, paid_days: paid, basic: String(basic), allowances: String(allowances), pf: String(pf), esi: String(esi) })
  }
  const draftGross = ['basic', 'allowances', 'overtime', 'bonus'].reduce((s, k) => s + (Number(draft[k]) || 0), 0)
  const draftDed = ['pf', 'esi', 'professional_tax', 'tds', 'other_deductions'].reduce((s, k) => s + (Number(draft[k]) || 0), 0)

  const saveEdit = async () => {
    setBusy(true)
    try {
      await updatePayroll(sellerId, editing.id, {
        ...Object.fromEntries(['working_days', 'paid_days', ...FIELDS.map(([k]) => k)].map((k) => [k, Number(draft[k]) || 0])),
        notes: draft.notes || null,
      })
      setEditing(null)
      load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const approveAll = async () => {
    setBusy(true)
    try {
      for (const r of rows.filter((x) => x.status === 'draft')) await updatePayroll(sellerId, r.id, { status: 'approved' })
      toast.success('Payroll approved')
      load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const payApproved = async () => {
    setBusy(true)
    try {
      for (const r of rows.filter((x) => x.status === 'approved')) {
        await updatePayroll(sellerId, r.id, { status: 'paid', paid_on: paidOn, payment_method: payMethod })
      }
      toast.success('Marked paid')
      setPayOpen(false)
      load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (r: any) => {
    if (!confirm(`Remove ${r.employee?.full_name}'s payslip for this month?`)) return
    try {
      await deletePayroll(sellerId, r.id)
      load()
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  const drafts = rows.filter((r) => r.status === 'draft').length
  const approved = rows.filter((r) => r.status === 'approved').length

  return (
    <PageShell
      title="Payroll"
      subtitle="Monthly salaries. PF and ESI are suggested at the statutory employee rates; edit any figure on a draft."
      actions={
        <>
          <TextField size="small" type="month" label="Month" value={month} onChange={(e) => setMonth(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ minWidth: 180 }} />
          <Button variant="outlined" disabled={busy || activeWithout === 0} onClick={generate}>Generate payslips{activeWithout ? ` (${activeWithout})` : ''}</Button>
          <Button variant="outlined" disabled={busy || drafts === 0} onClick={approveAll}>Approve drafts</Button>
          <Button variant="contained" disabled={busy || approved === 0} onClick={() => setPayOpen(true)}>Mark approved paid</Button>
        </>
      }
    >
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[['Gross', totals.gross], ['Deductions', totals.deductions], ['Net pay', totals.net], ['Paid', totals.paid]].map(([k, v]) => (
          <Grid item xs={6} md={3} key={String(k)}><Card><CardContent><Typography color="text.secondary">{k}</Typography><Typography variant="h5">{money(Number(v))}</Typography></CardContent></Card></Grid>
        ))}
      </Grid>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!loading && employees.length === 0 && (
        <Alert severity="info" action={<Button onClick={() => router.push('/erp/hr/employees')}>Add employees</Button>}>Add your staff first; payslips are generated from the employee list.</Alert>
      )}
      {!loading && employees.length > 0 && rows.length === 0 && <Alert severity="info">No payslips for this month yet. Use “Generate payslips”.</Alert>}
      {rows.length > 0 && (
        <Card>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow><TableCell>Employee</TableCell><TableCell align="right">Days</TableCell><TableCell align="right">Gross</TableCell><TableCell align="right">Deductions</TableCell><TableCell align="right">Net pay</TableCell><TableCell>Status</TableCell><TableCell /></TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell>{r.employee?.full_name}<Typography variant="caption" display="block" color="text.secondary">{r.employee?.employee_code} {r.employee?.designation ? `· ${r.employee.designation}` : ''}</Typography></TableCell>
                    <TableCell align="right">{Number(r.paid_days)}/{Number(r.working_days)}</TableCell>
                    <TableCell align="right">{money(r.gross_pay)}</TableCell>
                    <TableCell align="right">{money(r.total_deductions)}</TableCell>
                    <TableCell align="right"><b>{money(r.net_pay)}</b></TableCell>
                    <TableCell><Chip size="small" label={r.status === 'paid' ? `paid ${new Date(r.paid_on).toLocaleDateString('en-IN')}` : r.status} color={r.status === 'paid' ? 'success' : r.status === 'approved' ? 'info' : 'default'} /></TableCell>
                    <TableCell>
                      {r.status === 'draft' && (
                        <>
                          <Tooltip title="Edit"><IconButton size="small" onClick={() => openEdit(r)}><Edit fontSize="small" /></IconButton></Tooltip>
                          <Tooltip title="Remove"><IconButton size="small" onClick={() => remove(r)}><Delete fontSize="small" /></IconButton></Tooltip>
                        </>
                      )}
                      {r.status === 'approved' && <Button size="small" onClick={() => updatePayroll(sellerId, r.id, { status: 'draft' }).then(load)}>Back to draft</Button>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <Dialog open={!!editing} onClose={() => !busy && setEditing(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Payslip · {editing?.employee?.full_name}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={6}><TextField label="Working days" type="number" fullWidth value={draft.working_days ?? ''} onChange={(e) => setDraft({ ...draft, working_days: e.target.value })} /></Grid>
            <Grid item xs={6}><TextField label="Paid days" type="number" fullWidth value={draft.paid_days ?? ''} onChange={(e) => setDays(e.target.value)} helperText="Prorates basic and allowances" /></Grid>
            {FIELDS.map(([k, label]) => (
              <Grid item xs={6} key={k}><TextField label={label} type="number" fullWidth value={draft[k] ?? ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></Grid>
            ))}
            <Grid item xs={12}><TextField label="Notes" fullWidth value={draft.notes ?? ''} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></Grid>
          </Grid>
          <Typography sx={{ mt: 2 }}>Gross {money(draftGross)} − deductions {money(draftDed)} = <b>{money(draftGross - draftDed)}</b></Typography>
          {draftDed > draftGross && <Alert severity="error" sx={{ mt: 1 }}>Deductions are more than the gross pay.</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={saveEdit} disabled={busy || draftDed > draftGross}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={payOpen} onClose={() => !busy && setPayOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Mark {approved} payslip{approved > 1 ? 's' : ''} paid</DialogTitle>
        <DialogContent>
          <TextField label="Paid on" type="date" fullWidth sx={{ mt: 1 }} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField select label="Paid by" fullWidth sx={{ mt: 2 }} value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
            {['bank_transfer', 'cash', 'upi', 'cheque'].map((m) => <MenuItem key={m} value={m}>{m.replace('_', ' ')}</MenuItem>)}
          </TextField>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Paid payslips are locked.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPayOpen(false)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={payApproved} disabled={busy}>Mark paid</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  )
}
