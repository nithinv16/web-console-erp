import { localDate } from '@/lib/services/print-document'

export type EffectiveSchemeStatus = 'draft' | 'active' | 'scheduled' | 'ended' | 'paused' | 'archived'

/** What the seller should read: a running offer outside its dates is not applying. */
export function schemeStatusOf(
  s: { status: string; valid_from: string | null; valid_to: string | null },
  today: string = localDate()
): EffectiveSchemeStatus {
  if (s.status !== 'active') return s.status as EffectiveSchemeStatus
  if (s.valid_from && s.valid_from > today) return 'scheduled'
  if (s.valid_to && s.valid_to < today) return 'ended'
  return 'active'
}

export const SCHEME_STATUS_LABEL: Record<EffectiveSchemeStatus, string> = {
  active: 'Running', scheduled: 'Scheduled', ended: 'Ended', paused: 'Paused', draft: 'Draft', archived: 'Archived',
}

export const SCHEME_STATUS_COLOR: Record<EffectiveSchemeStatus, 'default' | 'success' | 'info' | 'warning'> = {
  active: 'success', scheduled: 'info', ended: 'warning', paused: 'warning', draft: 'default', archived: 'default',
}

const q = (v: number | string | null | undefined) => Number(v ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })

/** One line: "Buy 10, get 1 free" / "5% off from ₹1,000". */
export function schemeSummary(s: {
  kind: string; buy_quantity: number | string | null; free_quantity: number | string | null;
  reward_product_id: string | null; min_amount: number | string | null; discount_percent: number | string | null;
}, rewardName?: string | null): string {
  if (s.kind === 'free_goods') {
    return `Buy ${q(s.buy_quantity)}, get ${q(s.free_quantity)} ${s.reward_product_id ? (rewardName || 'reward item') : 'of the same'} free`
  }
  const parts = [`${q(s.discount_percent)}% off`]
  if (s.min_amount) parts.push(`from ₹${q(s.min_amount)}`)
  if (s.buy_quantity) parts.push(`from ${q(s.buy_quantity)} units`)
  return parts.join(' ')
}
