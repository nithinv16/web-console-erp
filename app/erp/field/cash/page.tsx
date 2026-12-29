'use client'
/** Field team → Cash handover (F10 step 3). 20270105000000_field_handover.sql. */
import PageShell from '@/components/erp/PageShell'
import CashHandoverPanel from '@/components/field/CashHandoverPanel'
import { useAuth } from '@/contexts/AuthContext'

export default function FieldCashPage() {
  const { user } = useAuth()
  return (
    <PageShell title="Cash handover"
      subtitle="Cash and cheques your reps collected and have not handed over yet. Count what you receive: a shortage stays open until you resolve it with a note. Receipts never change.">
      {user?.id && <CashHandoverPanel sellerId={user.id} />}
    </PageShell>
  )
}
