'use client'
import { useParams } from 'next/navigation'
import QuotationForm from '@/components/erp/QuotationForm'

export default function QuotationPage() {
  const { id } = useParams<{ id: string }>()
  return <QuotationForm id={id} />
}
