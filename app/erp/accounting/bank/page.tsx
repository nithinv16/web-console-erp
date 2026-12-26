'use client'
/**
 * Accounting → Bank reconciliation: bank accounts and their imported statements.
 * Opening a statement goes to the matching screen. 20261229000000_bank_reconciliation.sql.
 */
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import BankImportDialog from '@/components/erp/BankImportDialog'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { listAccounts, listStatements, saveAccount, type BankAccount, type BankStatement } from '@/lib/repositories/bank'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmt = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

export default function BankPage() {
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [accounts, setAccounts] = useState<BankAccount[]>([])
  const [accountId, setAccountId] = useState('')
  const [statements, setStatements] = useState<BankStatement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [accountDlg, setAccountDlg] = useState<Partial<BankAccount> | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const loadAccounts = async (select?: string) => {
    if (!sellerId) return
    try {
      const a = await listAccounts(sellerId)
      setAccounts(a)
      const keep = select || accountId
      setAccountId(a.some((x) => x.id === keep) ? keep : a.find((x) => x.is_active)?.id || a[0]?.id || '')
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { loadAccounts() }, [sellerId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!sellerId || !accountId) { setStatements([]); return }
    listStatements(sellerId, accountId).then(setStatements).catch((e) => setError(e.message))
  }, [sellerId, accountId])

  const openAccountDialog = async (a?: BankAccount) => {
    if (a) return setAccountDlg({ ...a })
    // Prefill from Company Settings when it has bank details.
    const { data } = await (createClient() as any).from('company_settings').select('bank_name, bank_account, bank_ifsc').eq('seller_id', sellerId).maybeSingle()
    const acct = String(data?.bank_account || '').replace(/\s/g, '')
    setAccountDlg({ name: data?.bank_name ? `${data.bank_name} current account` : '', bank_name: data?.bank_name || '', account_last4: acct ? acct.slice(-4) : '', ifsc: data?.bank_ifsc || '', is_active: true })
  }
  const saveAcct = async () => {
    if (!accountDlg?.name?.trim()) return toast.error('Name the account')
    try {
      const res = await saveAccount(sellerId, { ...accountDlg, name: accountDlg.name.trim() } as any)
      toast.success('Bank account saved')
      setAccountDlg(null)
      loadAccounts(res.bank_account_id)
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  const account = accounts.find((a) => a.id === accountId)

  return (
    <PageShell
      title="Bank reconciliation"
      subtitle="Import your bank statement and match each line to the receipts, payments and expenses already in your books."
      actions={<>
        <Button variant="outlined" onClick={() => openAccountDialog()}>Add bank account</Button>
        <Button variant="contained" disabled={!account} onClick={() => setImportOpen(true)}>Import statement</Button>
      </>}
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!loading && accounts.length === 0 && (
        <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => openAccountDialog()}>Add bank account</Button>}>
          Add the bank account you want to reconcile first.
        </Alert>
      )}

      {accounts.length > 0 && (
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
            <TextField select size="small" label="Bank account" value={accountId} onChange={(e) => setAccountId(e.target.value)} sx={{ minWidth: 280 }}>
              {accounts.map((a) => <MenuItem key={a.id} value={a.id}>{a.name}{a.account_last4 ? ` ··${a.account_last4}` : ''}{a.is_active ? '' : ' (inactive)'}</MenuItem>)}
            </TextField>
            {account && <Typography variant="body2" color="text.secondary">{[account.bank_name, account.ifsc].filter(Boolean).join(' · ')}</Typography>}
            {account && <Button size="small" onClick={() => openAccountDialog(account)}>Edit</Button>}
          </CardContent>
        </Card>
      )}

      {account && (
        statements.length === 0 ? <Alert severity="info">No statement imported for this account yet.</Alert> : (
          <Card>
            <Table size="small">
              <TableHead><TableRow>
                <TableCell>Period</TableCell><TableCell>File</TableCell><TableCell align="right">Opening</TableCell><TableCell align="right">Closing</TableCell>
                <TableCell align="right">Rows</TableCell><TableCell>Status</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {statements.map((s) => (
                  <TableRow key={s.id} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/erp/accounting/bank/${s.id}`)}>
                    <TableCell>{fmt(s.period_from)} – {fmt(s.period_to)}</TableCell>
                    <TableCell>{s.file_name || '—'}<Typography variant="caption" display="block" color="text.secondary">Imported {fmt(s.created_at)}</Typography></TableCell>
                    <TableCell align="right">{money(s.opening_balance)}</TableCell>
                    <TableCell align="right">{money(s.closing_balance)}</TableCell>
                    <TableCell align="right">{s.rows_imported}{s.rows_skipped ? <Typography variant="caption" display="block" color="text.secondary">{s.rows_skipped} skipped as already imported</Typography> : null}</TableCell>
                    <TableCell><Chip size="small" color={s.status === 'closed' ? 'success' : 'warning'} label={s.status === 'closed' ? `Reconciled ${fmt(s.closed_at)}` : 'To reconcile'} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )
      )}

      <Dialog open={!!accountDlg} onClose={() => setAccountDlg(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{accountDlg?.id ? 'Edit bank account' : 'Add bank account'}</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <TextField label="Name" required value={accountDlg?.name || ''} onChange={(e) => setAccountDlg({ ...accountDlg, name: e.target.value })} placeholder="e.g. HDFC current account" />
          <TextField label="Bank" value={accountDlg?.bank_name || ''} onChange={(e) => setAccountDlg({ ...accountDlg, bank_name: e.target.value })} />
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <TextField label="Last 4 digits" value={accountDlg?.account_last4 || ''} onChange={(e) => setAccountDlg({ ...accountDlg, account_last4: e.target.value.replace(/\s/g, '').slice(-6) })}
              helperText="Only the last digits are kept" fullWidth />
            <TextField label="IFSC" value={accountDlg?.ifsc || ''} onChange={(e) => setAccountDlg({ ...accountDlg, ifsc: e.target.value.toUpperCase() })} fullWidth />
          </Box>
          {accountDlg?.id && (
            <TextField select label="Status" value={accountDlg.is_active === false ? 'no' : 'yes'} onChange={(e) => setAccountDlg({ ...accountDlg, is_active: e.target.value === 'yes' })}>
              <MenuItem value="yes">Active</MenuItem><MenuItem value="no">Inactive</MenuItem>
            </TextField>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setAccountDlg(null)}>Cancel</Button><Button variant="contained" onClick={saveAcct}>Save</Button></DialogActions>
      </Dialog>

      {account && (
        <BankImportDialog open={importOpen} sellerId={sellerId} accountId={account.id} accountName={account.name}
          onClose={() => setImportOpen(false)} onImported={(id) => { setImportOpen(false); router.push(`/erp/accounting/bank/${id}`) }} />
      )}
    </PageShell>
  )
}
