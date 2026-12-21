'use client'

/**
 * Lazily allocate a real document number (packing slip, delivery note, shipment, ...)
 * from erp_next_document_number via lib/services/document-number.ts.
 *
 * The number is allocated the first time the document is saved or printed, not on
 * mount, so opening and abandoning a form does not burn numbers. Concurrent calls share
 * one allocation. On failure the error is thrown to the caller (which must show it);
 * there is no random fallback, because a made-up number is not a valid document number.
 */
import { useCallback, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createClient } from '@/lib/supabase'
import { nextDocumentNumberForCurrentUser } from '@/lib/services/document-number'

export function useDocumentNumber(docType: string, prefix: string, initialNumber = '') {
  const [documentNumber, setDocumentNumber] = useState(initialNumber)
  const [allocating, setAllocating] = useState(false)
  const numberRef = useRef(initialNumber)
  const inflight = useRef<Promise<string> | null>(null)

  /** Returns the existing number, or allocates one and renders it before resolving. */
  const ensureDocumentNumber = useCallback(async (): Promise<string> => {
    if (numberRef.current) return numberRef.current
    if (!inflight.current) {
      setAllocating(true)
      inflight.current = nextDocumentNumberForCurrentUser(createClient(), docType, prefix)
        .then((allocated) => {
          numberRef.current = allocated
          // Commit synchronously so a following window.print() shows the number.
          flushSync(() => setDocumentNumber(allocated))
          return allocated
        })
        .finally(() => {
          inflight.current = null
          setAllocating(false)
        })
    }
    return inflight.current
  }, [docType, prefix])

  return { documentNumber, allocating, ensureDocumentNumber }
}

/** User-facing message for a failed allocation. */
export function documentNumberErrorMessage(label: string, err: unknown): string {
  const detail = err instanceof Error && err.message ? ` (${err.message})` : ''
  return `Could not allocate a ${label} number${detail}. Check your connection and try again.`
}
