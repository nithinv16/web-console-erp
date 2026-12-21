'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Box, Button, Card, CardContent, Grid, TextField } from '@mui/material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import LineItemsEditor, { EditableLine, emptyLine, toDocLines } from '@/components/erp/LineItemsEditor'
import { useAuth } from '@/contexts/AuthContext'
import { createRfq } from '@/lib/repositories/erp-modules'

export default function NewRfqPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [title, setTitle] = useState('')
  const [requiredBy, setRequiredBy] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<EditableLine[]>([emptyLine()])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSave = async () => {
    if (!user?.id) return
    if (!title.trim()) return setError('Give the RFQ a title')
    const items = toDocLines(lines, false).map((l) => ({ ...l, description: l.description || '' }))
    if (items.length === 0 || items.some((l) => !l.description)) return setError('Add at least one item with a description and quantity')
    setSaving(true)
    setError(null)
    try {
      const id = await createRfq({ sellerId: user.id, title: title.trim(), requiredBy: requiredBy || null, notes, lines: items })
      toast.success('RFQ created')
      router.replace(`/erp/purchase/rfq/${id}`)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageShell title="New request for quotation" subtitle="List what you want to buy; you record each supplier's prices on the next screen." backPath="/erp/purchase/rfq">
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={8}><TextField label="Title" required fullWidth value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Rice stock for December" /></Grid>
            <Grid item xs={12} md={4}><TextField label="Needed by" type="date" fullWidth value={requiredBy} onChange={(e) => setRequiredBy(e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
          </Grid>
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}><CardContent><LineItemsEditor sellerId={user?.id || ''} lines={lines} onChange={setLines} showPrices={false} /></CardContent></Card>
      <Card sx={{ mb: 2 }}><CardContent><TextField label="Notes for suppliers" fullWidth multiline minRows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></CardContent></Card>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        <Button onClick={() => router.push('/erp/purchase/rfq')}>Cancel</Button>
        <Button variant="contained" disabled={saving} onClick={handleSave}>{saving ? 'Saving…' : 'Create RFQ'}</Button>
      </Box>
    </PageShell>
  )
}
