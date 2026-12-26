'use client'
/**
 * Optional batch choice on a bill line for a product that tracks batches. Empty =
 * automatic (earliest expiry first, saleable batches only). Renders nothing for other
 * products.
 */
import { MenuItem, TextField } from '@mui/material'
import type { LotRow } from '@/lib/repositories/batches'

const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })
const qty = (n: number) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })

export default function BatchPicker({ lots, value, quantity, onChange, disabled }: {
  lots: LotRow[] | undefined
  value: string | null | undefined
  quantity: number
  onChange: (batch: string | null) => void
  disabled?: boolean
}) {
  if (!lots) return null
  const chosen = value ? lots.find((l) => l.lot_number === value) : undefined
  const short_ = !!chosen && quantity > chosen.quantity + 1e-9
  return (
    <TextField
      select
      size="small"
      label="Batch"
      value={value || ''}
      onChange={(e) => onChange(e.target.value || null)}
      disabled={disabled}
      error={short_ || (!!value && !chosen)}
      helperText={short_ ? `Only ${qty(chosen!.quantity)} in batch ${chosen!.lot_number}` : value && !chosen ? 'This batch can no longer be sold' : undefined}
      SelectProps={{ displayEmpty: true }}
      InputLabelProps={{ shrink: true }}
      sx={{ mt: 1, minWidth: 200, display: 'flex' }}
    >
      <MenuItem value="">Automatic (earliest expiry first)</MenuItem>
      {lots.map((l) => (
        <MenuItem key={l.id} value={l.lot_number}>
          {l.lot_number}{l.expiry_date ? ` · exp ${short(l.expiry_date)}` : ''} · {qty(l.quantity)} left{l.mrp != null ? ` · MRP ₹${l.mrp}` : ''}
        </MenuItem>
      ))}
      {value && !chosen && <MenuItem value={value}>{value}</MenuItem>}
    </TextField>
  )
}
