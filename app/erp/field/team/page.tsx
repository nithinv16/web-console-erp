'use client'
/**
 * Field team → Team (F10): who can sign in to the rep app, and the location rule.
 * Reps sign in on their own phone with an SMS code at /rep/login; the owner login is
 * never used as a rep. 20270103000000_field_reps.sql.
 */
import { useCallback, useEffect, useState } from 'react'
import {
  Alert, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem, Stack,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import {
  LOCATION_LABEL, LocationMode, MemberRole, TeamMember, getLocationMode, saveMember, setLocationMode, setMemberAccess, teamMembers,
} from '@/lib/repositories/field-team'

const STATUS: Record<string, { label: string; color: 'default' | 'success' | 'warning' }> = {
  invited: { label: 'Invited, not signed in yet', color: 'warning' },
  active: { label: 'Active', color: 'success' },
  disabled: { label: 'Turned off', color: 'default' },
}

export default function FieldTeamPage() {
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [members, setMembers] = useState<TeamMember[]>([])
  const [employees, setEmployees] = useState<{ id: string; full_name: string; phone: string | null }[]>([])
  const [mode, setMode] = useState<LocationMode>('ask')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<{ id: string | null; employeeId: string; name: string; phone: string; role: MemberRole } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      const [m, e, l] = await Promise.all([
        teamMembers(sellerId),
        (createClient() as any).from('employees').select('id, full_name, phone').eq('seller_id', sellerId).eq('status', 'active').order('full_name'),
        getLocationMode(sellerId),
      ])
      setMembers(m)
      setEmployees(e.data || [])
      setMode(l)
      setError(null)
    } catch (err: any) {
      setError(err?.message || 'Could not load the team')
    } finally {
      setLoading(false)
    }
  }, [sellerId])
  useEffect(() => { void load() }, [load])

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    try {
      await fn()
      if (done) toast.success(done)
      await load()
      return true
    } catch (err: any) {
      setError(err?.message || 'That did not work')
      return false
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    if (!form) return
    if (!form.employeeId && !form.name.trim()) return setError('Enter the name')
    const ok = await act(() => saveMember(sellerId, { id: form.id, employeeId: form.employeeId || null, name: form.name, phone: form.phone, role: form.role }),
      form.id ? 'Saved' : 'Added. They can now sign in at seller.dukaaon.in/rep with this phone.')
    if (ok) setForm(null)
  }

  return (
    <PageShell
      title="Field team"
      subtitle="Reps and supervisors sign in on their own phone at seller.dukaaon.in/rep with an SMS code. A rep sees only the shops on their route."
      actions={<Button variant="contained" disabled={!sellerId} onClick={() => setForm({ id: null, employeeId: '', name: '', phone: '', role: 'rep' })}>Add a team member</Button>}>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="subtitle1" fontWeight={700} gutterBottom>Location at check-in</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <TextField select size="small" value={mode} sx={{ minWidth: 380 }}
              onChange={(e) => { const v = e.target.value as LocationMode; void act(() => setLocationMode(sellerId, v), 'Location rule saved') }}>
              {(Object.keys(LOCATION_LABEL) as LocationMode[]).map((k) => <MenuItem key={k} value={k}>{LOCATION_LABEL[k]}</MenuItem>)}
            </TextField>
            <Typography variant="body2" color="text.secondary">The phone asks the rep&apos;s permission before reading the location.</Typography>
          </Stack>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Table size="small">
            <TableHead><TableRow><TableCell>Name</TableCell><TableCell>Phone</TableCell><TableCell>Role</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {members.length === 0 && !loading && (
                <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>No team members yet.</Typography></TableCell></TableRow>
              )}
              {members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>{m.name}</TableCell>
                  <TableCell>{m.phone}</TableCell>
                  <TableCell>{m.role === 'supervisor' ? 'Supervisor' : 'Rep'}</TableCell>
                  <TableCell><Chip size="small" color={STATUS[m.status].color} label={STATUS[m.status].label} /></TableCell>
                  <TableCell align="right">
                    <Button size="small" onClick={() => setForm({ id: m.id, employeeId: m.employee_id ?? '', name: m.name, phone: m.phone, role: m.role })}>Edit</Button>
                    <Button size="small" disabled={busy} color={m.status === 'disabled' ? 'primary' : 'error'}
                      onClick={() => void act(() => setMemberAccess(sellerId, m.id, m.status === 'disabled'), m.status === 'disabled' ? 'Turned on' : 'Turned off: they can no longer use the rep app')}>
                      {m.status === 'disabled' ? 'Turn on' : 'Turn off'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!form} onClose={() => !busy && setForm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{form?.id ? 'Edit team member' : 'Add a team member'}</DialogTitle>
        <DialogContent>
          {form && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField select size="small" label="Employee (optional)" value={form.employeeId}
                onChange={(e) => {
                  const emp = employees.find((x) => x.id === e.target.value)
                  setForm({ ...form, employeeId: e.target.value, name: emp?.full_name ?? form.name, phone: emp?.phone ?? form.phone })
                }}>
                <MenuItem value="">Not an employee record</MenuItem>
                {employees.map((e) => <MenuItem key={e.id} value={e.id}>{e.full_name}</MenuItem>)}
              </TextField>
              <TextField size="small" label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} inputProps={{ maxLength: 80 }} />
              <TextField size="small" label="Mobile number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                helperText="They sign in with an SMS code sent to this number. Changing it means signing in again." />
              <TextField select size="small" label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as MemberRole })}
                helperText={form.role === 'supervisor' ? 'Can plan routes, reassign shops and review visits from the rep app' : 'Sees only their own route'}>
                <MenuItem value="rep">Rep</MenuItem>
                <MenuItem value="supervisor">Supervisor</MenuItem>
              </TextField>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setForm(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={busy}>Save</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  )
}
