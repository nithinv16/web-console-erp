'use client'
/**
 * Saleable batches of the products on a bill, earliest expiry first (products that
 * track batches only; others get no entry). Used by BatchPicker on bill lines.
 */
import { useEffect, useState } from 'react'
import { saleableLotsFor, type LotRow } from '@/lib/repositories/batches'

export function useSaleableLots(sellerId: string, productIds: (string | null | undefined)[]): Record<string, LotRow[]> {
  const [lots, setLots] = useState<Record<string, LotRow[]>>({})
  const key = Array.from(new Set(productIds.filter(Boolean) as string[])).sort().join(',')
  useEffect(() => {
    if (!sellerId || !key) { setLots({}); return }
    let cancelled = false
    saleableLotsFor(sellerId, key.split(','))
      .then((m) => { if (!cancelled) setLots(m) })
      .catch(() => { if (!cancelled) setLots({}) })
    return () => { cancelled = true }
  }, [sellerId, key])
  return lots
}
