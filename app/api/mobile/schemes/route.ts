/**
 * GET /api/mobile/schemes
 *
 * Promotional schemes are not part of the migrated schema (`schemes` exists only in
 * hand-run scripts under sql/, not in supabase/migrations). Answer an empty list with
 * `X-Feature-Status: not-configured` instead of failing the app's master-data sync.
 */
import { NextRequest } from 'next/server'
import { requireMobileUser } from '@/lib/services/mobile/auth'
import { READ_LIMIT, limitMobile, mobileJson } from '@/lib/services/mobile/http'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const limited = await limitMobile('mobile:read', auth.context.userId, READ_LIMIT, auth.context.supabase)
  if (limited) return limited
  return mobileJson([], 200, { 'X-Feature-Status': 'not-configured' })
}
