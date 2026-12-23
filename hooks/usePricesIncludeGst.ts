'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { getPricesIncludeGstDefault } from '@/lib/repositories/erp-modules'

/**
 * State for a "Prices include GST" switch on a new document or product.
 *
 * Starts at TRUE, then takes the seller's default from ERP Settings
 * (company_settings.prices_include_gst) unless the user already moved the switch.
 * Pass `enabled = false` for an existing document, whose own stored value wins.
 */
export function usePricesIncludeGst(
  sellerId: string | null | undefined,
  enabled = true
): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(true)
  const touched = useRef(false)

  useEffect(() => {
    if (!sellerId || !enabled) return
    let cancelled = false
    getPricesIncludeGstDefault(sellerId).then((v) => {
      if (!cancelled && !touched.current) setValue(v)
    })
    return () => {
      cancelled = true
    }
  }, [sellerId, enabled])

  const set = useCallback((v: boolean) => {
    touched.current = true
    setValue(v)
  }, [])

  return [value, set]
}
