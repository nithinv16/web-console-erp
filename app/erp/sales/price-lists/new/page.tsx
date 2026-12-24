'use client'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import PriceListForm from '@/components/erp/PriceListForm'

function NewPriceList() {
  const copy = useSearchParams().get('copy')
  return <PriceListForm key={copy || 'new'} copyOf={copy || undefined} />
}

export default function NewPriceListPage() {
  return <Suspense fallback={null}><NewPriceList /></Suspense>
}
