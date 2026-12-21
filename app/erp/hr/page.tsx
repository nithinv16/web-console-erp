'use client'
/** HR overview: staff and this month's payroll, from `employees` and `payroll_records`. */
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Card, CardContent, Grid, LinearProgress, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { listEmployees, listPayroll } from '@/lib/repositories/erp-modules'
import { localDate } from '@/lib/services/print-document'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

export default function HrOverviewPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [employees, setEmployees] = useState<any[]>([])
  const [payroll, setPayroll] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const period = `${localDate().slice(0, 7)}-01`

  useEffect(() => {
    if (!user?.id) return
    Promise.all([listEmployees(user.id), listPayroll(user.id, period)])
      .then(([e, p]) => { setEmployees(e); setPayroll(p) })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const active = employees.filter((e) => e.status === 'active')
  const cost = active.reduce((s, e) => s + Number(e.monthly_salary || 0) + Number(e.allowances || 0), 0)
  const net = payroll.reduce((s, r) => s + Number(r.net_pay || 0), 0)
  const paid = payroll.filter((r) => r.status === 'paid').length
  const recent = [...employees].filter((e) => e.date_of_joining).sort((a, b) => String(b.date_of_joining).localeCompare(a.date_of_joining)).slice(0, 5)

  return (
    <PageShell title="Human Resources" subtitle="Staff and payroll"
      actions={<><Button variant="outlined" onClick={() => router.push('/erp/hr/employees')}>Employees</Button><Button variant="contained" onClick={() => router.push('/erp/hr/payroll')}>Payroll</Button></>}>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={3}><Card><CardContent><Typography color="text.secondary">Active staff</Typography><Typography variant="h5">{active.length}</Typography></CardContent></Card></Grid>
        <Grid item xs={6} md={3}><Card><CardContent><Typography color="text.secondary">Monthly salary cost</Typography><Typography variant="h5">{money(cost)}</Typography></CardContent></Card></Grid>
        <Grid item xs={6} md={3}><Card><CardContent><Typography color="text.secondary">This month&apos;s net pay</Typography><Typography variant="h5">{money(net)}</Typography></CardContent></Card></Grid>
        <Grid item xs={6} md={3}><Card><CardContent><Typography color="text.secondary">Payslips paid</Typography><Typography variant="h5">{paid}/{payroll.length}</Typography></CardContent></Card></Grid>
      </Grid>
      {!loading && employees.length === 0 && (
        <Alert severity="info" action={<Button onClick={() => router.push('/erp/hr/employees')}>Add employees</Button>}>No staff added yet.</Alert>
      )}
      {recent.length > 0 && (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>Recently joined</Typography>
            <Table size="small">
              <TableHead><TableRow><TableCell>Name</TableCell><TableCell>Role</TableCell><TableCell>Joined</TableCell></TableRow></TableHead>
              <TableBody>
                {recent.map((e) => (
                  <TableRow key={e.id}><TableCell>{e.full_name}</TableCell><TableCell>{e.designation || '—'}</TableCell><TableCell>{new Date(e.date_of_joining).toLocaleDateString('en-IN')}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </PageShell>
  )
}
