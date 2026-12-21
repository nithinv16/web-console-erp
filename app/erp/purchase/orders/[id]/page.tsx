'use client'
import { useParams } from 'next/navigation'
import PurchaseOrderForm from '@/components/erp/PurchaseOrderForm'

export default function PurchaseOrderPage() {
  const { id } = useParams<{ id: string }>()
  return <PurchaseOrderForm id={id} />
}
