'use client'
/**
 * Purchase → Claims: what suppliers owe the seller (scheme shares, damaged / expired
 * batches, write-offs, short supplies), the claims raised, and where each stands.
 * 20261228000000_supplier_claims.sql; data access in lib/repositories/claims.ts.
 */
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Box, Button, Card, CardContent, Checkbox, Chip, Grid, InputAdornment, LinearProgress, MenuItem, Tab, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material'
import { Search } from '@mui/icons-material'
import PageShell from '@/components/erp/PageShell'
import ClaimEditor, { linesFromEntitlements, type EditorLine } from '@/components/erp/ClaimEditor'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import {
  REASON_LABEL, STATUS_COLOR, STATUS_LABEL, daysOverdue, listClaims, listEntitlements, type ClaimReason, type ClaimRow, type Entitlement,
} from '@/lib/repositories/claims'
import { todayIst } from '@/lib/repositories/batches'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const fmt = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

type TabKey = 'open' | 'draft' | 'submitted' | 'approved' | 'disputed' | 'rejected' | 'settled' | 'all'
const TABS: [TabKey, string][] = [
  ['open', 'To claim'], ['draft', 'Draft'], ['submitted', 'Sent'], ['approved', 'To recover'], ['disputed', 'Disputed'],
  ['rejected', 'Rejected'], ['settled', 'Settled'], ['all', 'All claims'],
]
const SOURCE_LABEL: Record<string, string> = { scheme: 'Scheme share', lot: 'Batch', adjustment: 'Write-off', po_item: 'Short supply' }

export default function ClaimsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [claims, setClaims] = useState<ClaimRow[]>([])
  const [ents, setEnts] = useState<Entitlement[]>([])
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<TabKey>('open')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [editor, setEditor] = useState<{ supplier_id: string | null; reason: ClaimReason; lines: EditorLine[] } | null>(null)

  useEffect(() => {
    // ?supplier=<id> from the Suppliers page.
    const s = new URLSearchParams(window.location.search).get('supplier')
    if (s) setSupplierFilter(s)
  }, [])

  const load = async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      const supabase = createClient() as any
      const [c, e, s] = await Promise.all([
        listClaims(sellerId),
        listEntitlements(sellerId),
        supabase.from('suppliers').select('id, name').eq('seller_id', sellerId).order('name'),
      ])
      setClaims(c)
      setEnts(e)
      setSuppliers(s.data || [])
      setError(null)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [sellerId]) // eslint-disable-line react-hooks/exhaustive-deps

  const today = todayIst()
  const term = search.trim().toLowerCase()
  const shownClaims = useMemo(() => claims
    .filter((c) => !supplierFilter || c.supplier_id === supplierFilter)
    .filter((c) => !term || `${c.claim_number} ${c.supplier_name} ${c.supplier_reference || ''} ${c.assigned_to || ''}`.toLowerCase().includes(term))
    .filter((c) => {
      if (tab === 'all') return true
      if (tab === 'approved') return c.to_recover > 0.004
      if (tab === 'disputed') return c.disputed_amount > 0.004
      if (tab === 'rejected') return c.rejected_amount > 0.004 && c.status !== 'cancelled'
      return c.status === tab
    }), [claims, supplierFilter, term, tab])

  const shownEnts = useMemo(() => ents
    .filter((e) => !supplierFilter || e.supplier_id === supplierFilter || e.supplier_id == null)
    .filter((e) => !term || `${e.description} ${e.supplier_name || ''}`.toLowerCase().includes(term)), [ents, supplierFilter, term])

  const live = claims.filter((c) => c.status !== 'cancelled')
  const kpi = [
    { label: 'Still to claim', value: ents.reduce((s, e) => s + e.remaining_amount, 0), tab: 'open' as TabKey },
    { label: 'Awaiting reply', value: live.reduce((s, c) => s + c.undecided, 0), tab: 'submitted' as TabKey },
    { label: 'Disputed', value: live.reduce((s, c) => s + c.disputed_amount, 0), tab: 'disputed' as TabKey },
    { label: 'Approved, to recover', value: live.reduce((s, c) => s + c.to_recover, 0), tab: 'approved' as TabKey },
    { label: 'Recovered', value: live.reduce((s, c) => s + c.recovered_amount, 0), tab: 'settled' as TabKey },
  ]

  const key = (e: Entitlement) => `${e.source_type}:${e.source_id}`
  const pickedRows = shownEnts.filter((e) => picked.has(key(e)))
  const pickedSuppliers = Array.from(new Set(pickedRows.map((e) => e.supplier_id).filter(Boolean)))
  const startClaim = (rows: Entitlement[]) => {
    const sup = rows.find((r) => r.supplier_id)?.supplier_id ?? (supplierFilter || null)
    const reasons = Array.from(new Set(rows.map((r) => r.suggested_reason)))
    setEditor({ supplier_id: sup, reason: reasons.length === 1 ? reasons[0] : 'other', lines: linesFromEntitlements(rows) })
  }

  return (
    <PageShell
      title="Supplier claims"
      subtitle="Recover what suppliers owe you: scheme shares, damaged or expired stock, short supplies. Approval alone is not money: record the credit note, payment or replacement."
      actions={<Button variant="contained" onClick={() => setEditor({ supplier_id: supplierFilter || null, reason: 'other', lines: [] })}>New claim</Button>}
    >
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {kpi.map((k) => (
          <Grid item xs={6} md={12 / 5 as any} key={k.label}>
            <Card sx={{ cursor: 'pointer', outline: tab === k.tab ? 2 : 0, outlineColor: 'primary.main' }} onClick={() => setTab(k.tab)}>
              <CardContent>
                <Typography color="text.secondary" variant="body2">{k.label}</Typography>
                <Typography variant="h5">{money(k.value)}</Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', pb: '12px !important' }}>
          <TextField size="small" placeholder="Search claim, supplier, reference" value={search} onChange={(e) => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }} sx={{ minWidth: 260 }} />
          <TextField select size="small" label="Supplier" value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} sx={{ minWidth: 220 }}>
            <MenuItem value="">All suppliers</MenuItem>
            {suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
          </TextField>
        </CardContent>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ px: 1 }}>
          {TABS.map(([k, label]) => <Tab key={k} value={k} label={label} />)}
        </Tabs>
      </Card>

      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{error}</Alert>}

      {tab === 'open' && !loading && (
        shownEnts.length === 0 ? (
          <Alert severity="info">
            Nothing waiting to be claimed. Claims show up here when a scheme has a supplier share, a batch from a supplier is held,
            recalled, expired or written off, or a purchase order arrived short. You can also raise a claim by hand with New claim.
          </Alert>
        ) : (
          <Card>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 1.5 }}>
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>Tick the items to claim from one supplier.</Typography>
              <Button variant="contained" size="small" disabled={pickedRows.length === 0 || pickedSuppliers.length > 1} onClick={() => startClaim(pickedRows)}>
                {pickedSuppliers.length > 1 ? 'Pick one supplier at a time' : `Claim ${pickedRows.length || ''} selected`}
              </Button>
            </Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox" /><TableCell>What</TableCell><TableCell>Supplier</TableCell><TableCell>Date</TableCell>
                    <TableCell align="right">Eligible</TableCell><TableCell align="right">Already claimed</TableCell><TableCell align="right">Left to claim</TableCell><TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shownEnts.map((e) => (
                    <TableRow key={key(e)} hover>
                      <TableCell padding="checkbox">
                        <Checkbox size="small" checked={picked.has(key(e))} onChange={(ev) => setPicked((p) => {
                          const next = new Set(p)
                          if (ev.target.checked) next.add(key(e)); else next.delete(key(e))
                          return next
                        })} />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={SOURCE_LABEL[e.source_type]} sx={{ mr: 1 }} />{e.description}
                      </TableCell>
                      <TableCell>{e.supplier_name || <Typography variant="caption" color="text.secondary">Choose when claiming</Typography>}</TableCell>
                      <TableCell>{fmt(e.source_date)}</TableCell>
                      <TableCell align="right">{e.eligible_units != null ? `${e.eligible_units} units` : money(e.eligible_amount)}</TableCell>
                      <TableCell align="right">{e.eligible_units != null ? `${e.claimed_units} units` : money(e.claimed_amount)}</TableCell>
                      <TableCell align="right"><b>{e.remaining_units != null ? `${e.remaining_units} units · ` : ''}{money(e.remaining_amount)}</b></TableCell>
                      <TableCell align="right"><Button size="small" onClick={() => startClaim([e])}>Claim</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        )
      )}

      {tab !== 'open' && !loading && (
        shownClaims.length === 0 ? <Alert severity="info">No claims here.</Alert> : (
          <Card>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Claim</TableCell><TableCell>Supplier</TableCell><TableCell>For</TableCell>
                    <TableCell align="right">Claimed</TableCell><TableCell align="right">Approved</TableCell><TableCell align="right">Disputed</TableCell>
                    <TableCell align="right">Recovered</TableCell><TableCell align="right">To recover</TableCell><TableCell>Reply by</TableCell><TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shownClaims.map((c) => {
                    const late = daysOverdue(c, today)
                    return (
                      <TableRow key={c.id} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/erp/purchase/claims/${c.id}`)}>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{c.claim_number}</Typography>
                          <Typography variant="caption" color="text.secondary">{fmt(c.claim_date)}{c.assigned_to ? ` · ${c.assigned_to}` : ''}</Typography>
                        </TableCell>
                        <TableCell>{c.supplier_name}{c.supplier_reference && <Typography variant="caption" display="block" color="text.secondary">Ref {c.supplier_reference}</Typography>}</TableCell>
                        <TableCell>{REASON_LABEL[c.reason]}</TableCell>
                        <TableCell align="right">{money(c.requested_amount)}</TableCell>
                        <TableCell align="right">{c.approved_amount ? money(c.approved_amount) : '—'}</TableCell>
                        <TableCell align="right" sx={{ color: c.disputed_amount ? 'warning.main' : undefined }}>{c.disputed_amount ? money(c.disputed_amount) : '—'}</TableCell>
                        <TableCell align="right">{c.recovered_amount ? money(c.recovered_amount) : '—'}</TableCell>
                        <TableCell align="right"><b>{c.to_recover ? money(c.to_recover) : '—'}</b></TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {fmt(c.deadline)}{late && <Chip size="small" color="error" label={`${late} days late`} sx={{ ml: 1 }} />}
                        </TableCell>
                        <TableCell><Chip size="small" color={STATUS_COLOR[c.status]} label={STATUS_LABEL[c.status]} /></TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        )
      )}

      <ClaimEditor
        open={!!editor}
        sellerId={sellerId}
        suppliers={suppliers}
        initial={editor}
        onClose={() => setEditor(null)}
        onSaved={(id) => { setEditor(null); setPicked(new Set()); router.push(`/erp/purchase/claims/${id}`) }}
      />
    </PageShell>
  )
}
