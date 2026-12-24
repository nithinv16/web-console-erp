'use client'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import SchemeForm from '@/components/erp/SchemeForm'

function NewScheme() {
  const copy = useSearchParams().get('copy')
  return <SchemeForm key={copy || 'new'} copyOf={copy || undefined} />
}

export default function NewSchemePage() {
  return <Suspense fallback={null}><NewScheme /></Suspense>
}
