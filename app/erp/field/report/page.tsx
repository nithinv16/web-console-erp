'use client'
/**
 * Field team → Rep report (F10 step 3): per rep for a date range. Conversion = distinct
 * visited shops the rep booked an order for / distinct visited shops. Booked (what reps
 * ordered) is kept apart from delivered (what was billed) and returns.
 */
import { useCallback, useEffect, useState } from 'react'
import {
  Alert, Card, CardContent, Chip, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { RepReportRow, fieldReport } from '@/lib/repositories/field-team'
import { istToday } from '@/components/field/TeamDayPanel'

const money = (v: number) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
const daysAgo = (n: number) => new Date(new Date(`${istToday()}T00:00:00Z`).getTime() - n * 86400000).toISOString().slice(0, 10)

export default function FieldReportPage() {
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [from, setFrom] = useState(daysAgo(6))
  const [to, setTo] = useState(istToday())
  const [rows, setRows] = useState<RepReportRow[]>([])
  const [unassigned, setUnassigned] = useState({ visits: 0, visited_shops: 0 })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!sellerId || !from || !to) return
    setLoading(true)
    try {
      const r = await fieldReport(sellerId, from, to)
      setRows(r.members)
      setUnassigned(r.unassigned)
      setError(null)
    } catch (e: any) {
      setError(e?.message || 'Could not load the report')
    } finally {
      setLoading(false)
    }
  }, [sellerId, from, to])
  useEffect(() => { void load() }, [load])

  return (
    <PageShell title="Rep report" subtitle="Per rep: shops assigned and visited, conversion, what was booked, billed and returned, money collected and handed over.">
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <TextField type="date" size="small" label="From" value={from} onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
        <TextField type="date" size="small" label="To" value={to} onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
      </Stack>
      {loading && <LinearProgress sx={{ mb: 1 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Card>
        <CardContent>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Rep</TableCell>
                  <TableCell align="right">Stops</TableCell>
                  <TableCell align="right">Visits</TableCell>
                  <TableCell align="right">Shops visited</TableCell>
                  <TableCell align="right"><Tooltip title="Distinct visited shops the rep booked an order for ÷ distinct visited shops"><span>Conversion</span></Tooltip></TableCell>
                  <TableCell align="right">Booked</TableCell>
                  <TableCell align="right">Billed</TableCell>
                  <TableCell align="right">Returns</TableCell>
                  <TableCell align="right">Collected</TableCell>
                  <TableCell align="right">Handed over</TableCell>
                  <TableCell align="right">With rep now</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 && !loading && (
                  <TableRow><TableCell colSpan={11}><Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>No team members yet.</Typography></TableCell></TableRow>
                )}
                {rows.map((r) => (
                  <TableRow key={r.member_id}>
                    <TableCell>{r.name}{r.status === 'disabled' && <Chip size="small" label="Off" sx={{ ml: 1 }} />}</TableCell>
                    <TableCell align="right">{r.assigned_stops}</TableCell>
                    <TableCell align="right">{r.visits}</TableCell>
                    <TableCell align="right">{r.visited_shops}</TableCell>
                    <TableCell align="right">{r.conversion === null ? '—' : `${r.conversion}% (${r.ordering_shops}/${r.visited_shops})`}</TableCell>
                    <TableCell align="right">{money(r.booked)}{r.held_orders ? <Typography variant="caption" display="block">{r.held_orders} held</Typography> : null}</TableCell>
                    <TableCell align="right">{money(r.delivered)}</TableCell>
                    <TableCell align="right">{r.returns ? money(r.returns) : '—'}</TableCell>
                    <TableCell align="right">
                      {money(r.collected_total)}
                      {Object.keys(r.collected).length > 0 && (
                        <Typography variant="caption" display="block">{Object.entries(r.collected).map(([m, v]) => `${m === 'upi' ? 'UPI' : m} ${money(v)}`).join(', ')}</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">{money(r.handed_cash + r.handed_cheques)}</TableCell>
                    <TableCell align="right" sx={{ color: r.shortage_open ? 'error.main' : undefined }}>
                      {money(r.cash_in_hand)}{r.shortage_open ? <Typography variant="caption" display="block">{money(r.shortage_open)} short</Typography> : null}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell><i>Unassigned</i><Typography variant="caption" display="block">logged with your own login</Typography></TableCell>
                  <TableCell /><TableCell align="right">{unassigned.visits}</TableCell><TableCell align="right">{unassigned.visited_shops}</TableCell>
                  <TableCell colSpan={7} />
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Booked = orders reps placed (held ones included). Billed = those orders turned into bills. Collected counts receipts by the rep who collected them.
          </Typography>
        </CardContent>
      </Card>
    </PageShell>
  )
}
