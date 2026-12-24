'use client'
import { useParams } from 'next/navigation'
import SchemeForm from '@/components/erp/SchemeForm'

export default function SchemePage() {
  const { id } = useParams<{ id: string }>()
  return <SchemeForm key={id} id={id} />
}
