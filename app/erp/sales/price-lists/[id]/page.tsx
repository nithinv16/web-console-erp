'use client'
import { useParams } from 'next/navigation'
import PriceListForm from '@/components/erp/PriceListForm'

export default function PriceListPage() {
  const { id } = useParams<{ id: string }>()
  return <PriceListForm key={id} id={id} />
}
