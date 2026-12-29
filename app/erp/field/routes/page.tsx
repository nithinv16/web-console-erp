'use client'
/**
 * Field team → Routes & visits (F10): plan each rep's day, reassign stops, review visits
 * that could not be recorded as sent. 20270103000000_field_reps.sql.
 */
import PageShell from '@/components/erp/PageShell'
import TeamDayPanel from '@/components/field/TeamDayPanel'
import { useAuth } from '@/contexts/AuthContext'

export default function FieldRoutesPage() {
  const { user } = useAuth()
  return (
    <PageShell
      title="Routes & visits"
      subtitle="Each rep's shops for the day, in order. Reps see only their own route on their phone, with each shop's amount due and available credit.">
      {user?.id && <TeamDayPanel sellerId={user.id} />}
    </PageShell>
  )
}
