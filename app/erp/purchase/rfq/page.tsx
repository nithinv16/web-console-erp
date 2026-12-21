'use client'
/**
 * Requests for quotation: ask several suppliers for prices, record each reply, award
 * the best one, which creates a draft purchase order at the quoted rates.
 */
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Button, Card, Chip, LinearProgress, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
} from '@mui/material'
import { Add } from '@mui/icons-material'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { listRfqs } from '@/lib/repositories/erp-modules'

const STATUS_COLOR: Record<string, any> = { draft: 'default', sent: 'info', closed: 'warning', awarded: 'success', cancelled: 'error' }

export default function RfqPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) return
    listRfqs(user.id).then(setRows).catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [user?.id])

  const count = (rel: any) => (Array.isArray(rel) ? rel[0]?.count ?? 0 : 0)
  const open = useMemo(() => rows.filter((r) => ['draft', 'sent'].includes(r.status)).length, [rows])

  return (
    <PageShell
      title="Requests for Quotation"
      subtitle={`Collect supplier prices before you buy • ${open} open`}
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => router.push('/erp/purchase/rfq/new')}>Create RFQ</Button>}
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!loading && !error && rows.length === 0 && <Alert severity="info">No RFQs yet. Create one to compare supplier prices.</Alert>}
      {rows.length > 0 && (
        <Card>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>RFQ #</TableCell><TableCell>Title</TableCell><TableCell>Needed by</TableCell>
                  <TableCell align="right">Items</TableCell><TableCell align="right">Quotes</TableCell><TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/erp/purchase/rfq/${r.id}`)}>
                    <TableCell>{r.rfq_number}</TableCell>
                    <TableCell>{r.title}</TableCell>
                    <TableCell>{r.required_by ? new Date(r.required_by).toLocaleDateString('en-IN') : '—'}</TableCell>
                    <TableCell align="right">{count(r.items)}</TableCell>
                    <TableCell align="right">{count(r.quotes)}</TableCell>
                    <TableCell><Chip size="small" label={r.status} color={STATUS_COLOR[r.status]} sx={{ textTransform: 'capitalize' }} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
    </PageShell>
  )
}
