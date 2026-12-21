'use client'

import React, { useCallback, useEffect, useId, useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, Typography, Skeleton, Stack } from '@mui/material'
import { useAuth } from '@/contexts/AuthContext'
import { loadOiDataset } from '@/lib/oi/oi-data'
import type { OiDataset } from '@/lib/oi/types'
import { fmtINR, gradeLabel } from '@/lib/oi/scoring'

/** The signed-in seller's OI dataset. `reload(true)` bypasses the 60-second cache. */
export function useOiData() {
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [data, setData] = useState<OiDataset | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async (force = false) => {
    if (!sellerId) return
    setError(null)
    try {
      setData(await loadOiDataset(sellerId, { force }))
    } catch (e: any) {
      console.error('[OI] load failed:', e)
      setError(e?.message || 'Could not load your data')
    }
  }, [sellerId])

  useEffect(() => { reload() }, [reload])
  return { data, error, reload, sellerId }
}

/** Loading / error placeholder shared by the OI pages. */
export function OiLoading({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (error) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={onRetry}>Retry</Button>}>
        Could not load Operational Intelligence: {error}
      </Alert>
    )
  }
  return <LoadingGrid />
}

/** Empty state that tells the seller where the data for this panel comes from. */
export function OiEmpty({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <Box sx={{ py: 3, px: 1, textAlign: 'center' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{title}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 520, mx: 'auto' }}>{text}</Typography>
      {action && <Box sx={{ mt: 1.5 }}>{action}</Box>}
    </Box>
  )
}

/* Neumorphic KPI card — tactile weight for critical metrics */
export function KpiCard({ label, value, sub, color, testId }: {
  label: string; value: string; sub?: React.ReactNode; color?: string; testId: string
}) {
  const accent = color || '#00B8D4'
  return (
    <Card
      data-testid={testId}
      className="slide-up"
      sx={{
        height: '100%',
        '&:hover': { transform: 'translateY(-3px)', boxShadow: 'var(--shadow-neu-hover)' },
      }}
    >
      <CardContent sx={{ py: 2.5, px: 2.75, '&:last-child': { pb: 2.5 } }}>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.25 }}>
          <Box sx={{ width: 9, height: 9, borderRadius: '2px', bgcolor: accent, flexShrink: 0, boxShadow: `0 0 8px ${accent}66` }} />
          <Typography sx={{ fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'text.secondary' }}>
            {label}
          </Typography>
        </Stack>
        <Typography className="tabular-nums" sx={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: '1.7rem', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
          {value}
        </Typography>
        {sub && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.75 }}>{sub}</Typography>}
      </CardContent>
    </Card>
  )
}

export const gradeColor: Record<string, string> = {
  Platinum: '#0E7490', Gold: '#B45309', Silver: '#475569', Watch: '#B45309', Risk: '#B91C1C', New: '#475569'
}

const gradeBg: Record<string, string> = {
  Platinum: '#CFFAFE', Gold: '#FDE68A', Silver: '#E2E8F0', Watch: '#FFEDD5', Risk: '#FECACA', New: '#F1F5F9'
}

/* Neubrutalist grade chip — hard borders, offset shadow, zero radius */
export function GradeChip({ grade }: { grade: string }) {
  return (
    <Chip size="small" label={gradeLabel(grade as any)}
      sx={{
        bgcolor: gradeBg[grade] || '#E2E8F0',
        color: gradeColor[grade] || '#475569',
        fontWeight: 800,
        fontSize: '0.62rem',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        borderRadius: 0,
        border: '2px solid var(--brutal)',
        boxShadow: '2px 2px 0 var(--brutal)',
        '& .MuiChip-label': { px: 1 },
      }} />
  )
}

/* Skeuomorphic trust dial — inset well + gradient stroke mimics a physical gauge */
export function TrustRing({ score: rawScore, size = 64 }: { score: number | null; size?: number }) {
  const gid = useId().replace(/:/g, '')
  const score = rawScore ?? 0
  const color = rawScore == null ? '#94A3B8' : score >= 70 ? '#10B981' : score >= 55 ? '#F59E0B' : '#EF4444'
  const light = rawScore == null ? '#CBD5E1' : score >= 70 ? '#6EE7B7' : score >= 55 ? '#FCD34D' : '#FCA5A5'
  const r = (size - 14) / 2
  const c = 2 * Math.PI * r
  return (
    <Box sx={{
      position: 'relative', width: size, height: size, flexShrink: 0,
      borderRadius: '50%', bgcolor: 'var(--surface)',
      boxShadow: 'var(--shadow-neu-inset)',
    }}>
      <svg width={size} height={size} style={{ display: 'block' }}>
        <defs>
          <linearGradient id={`tr-${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={light} />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring-track)" strokeWidth={6} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#tr-${gid})`} strokeWidth={6}
          strokeDasharray={`${(score / 100) * c} ${c}`} strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 0.6s ease' }}
        />
      </svg>
      <Typography className="tabular-nums" sx={{
        position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
        justifyContent: 'center', fontWeight: 800, fontSize: size / 3.6, fontFamily: 'var(--font-heading)'
      }}>
        {rawScore == null ? '—' : score}
      </Typography>
    </Box>
  )
}

/* High severity gets the full neubrutalist alarm treatment */
export function SeverityChip({ severity }: { severity: string }) {
  if (severity === 'high') {
    return (
      <Chip size="small" label="HIGH" sx={{
        bgcolor: '#FF3B30', color: '#fff', fontWeight: 800, fontSize: '0.6rem',
        letterSpacing: '0.1em', borderRadius: 0,
        border: '2px solid var(--brutal)', boxShadow: '2px 2px 0 var(--brutal)',
        '& .MuiChip-label': { px: 1 },
      }} />
    )
  }
  const styles: Record<string, { bg: string; fg: string }> = {
    medium: { bg: '#FEF3C7', fg: '#B45309' },
    low: { bg: '#F1F5F9', fg: '#64748B' }
  }
  const s = styles[severity] || styles.low
  return <Chip size="small" label={severity.toUpperCase()} sx={{ bgcolor: s.bg, color: s.fg, fontWeight: 700, fontSize: '0.62rem', letterSpacing: '0.06em', borderRadius: 0 }} />
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 3.5 }} flexWrap="wrap" gap={1.5}>
      <Box sx={{ borderLeft: '4px solid #00E5FF', pl: 1.75 }}>
        <Typography variant="h4">{title}</Typography>
        {subtitle && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, maxWidth: 640 }}>{subtitle}</Typography>}
      </Box>
      {action}
    </Stack>
  )
}

export function LoadingGrid() {
  return (
    <Stack spacing={2}>
      <Skeleton variant="rounded" height={110} />
      <Skeleton variant="rounded" height={300} />
      <Skeleton variant="rounded" height={300} />
    </Stack>
  )
}

export function Money({ v }: { v: number }) {
  return <>{fmtINR(v)}</>
}


