/**
 * /api/reports/schedule-email
 *
 * Scheduled report email delivery is NOT implemented: lib/services/reports/report-email.ts
 * only provides sendReportEmail / sendTestEmail (immediate sends). There is no
 * scheduleReportEmail / getScheduledEmails / cancelScheduledEmail and no storage for
 * email schedules, so every method answers 501 instead of reporting a fake success.
 * Requirements: 16.4
 */
import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/api/route-guard'

async function notImplemented(): Promise<NextResponse> {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  return NextResponse.json(
    {
      error: 'Scheduled report emails are not available yet. Export the report and send it manually.',
      code: 'NOT_IMPLEMENTED',
    },
    { status: 501 }
  )
}

/** POST: schedule automatic email delivery of a report (not implemented). */
export async function POST() {
  return notImplemented()
}

/** GET: list scheduled report emails (not implemented). */
export async function GET() {
  return notImplemented()
}

/** DELETE: cancel a scheduled report email (not implemented). */
export async function DELETE() {
  return notImplemented()
}
