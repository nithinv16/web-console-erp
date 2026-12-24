import { localDate } from '@/lib/services/print-document'

export type EffectiveListStatus = 'draft' | 'active' | 'scheduled' | 'ended' | 'archived'

/** What the seller should read: a published list outside its dates is not in force. */
export function effectiveListStatus(
  l: { status: string; valid_from: string | null; valid_to: string | null },
  today: string = localDate()
): EffectiveListStatus {
  if (l.status !== 'active') return l.status as EffectiveListStatus
  if (l.valid_from && l.valid_from > today) return 'scheduled'
  if (l.valid_to && l.valid_to < today) return 'ended'
  return 'active'
}

export const LIST_STATUS_LABEL: Record<EffectiveListStatus, string> = {
  active: 'In force', scheduled: 'Scheduled', ended: 'Ended', draft: 'Draft', archived: 'Archived',
}

export const LIST_STATUS_COLOR: Record<EffectiveListStatus, 'default' | 'success' | 'info' | 'warning'> = {
  active: 'success', scheduled: 'info', ended: 'warning', draft: 'default', archived: 'warning',
}
