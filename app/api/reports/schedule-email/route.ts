// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { reportEmailService, EmailSchedule } from '@/lib/services/reports/report-email'

/**
 * POST /api/reports/schedule-email
 * Schedule automatic email delivery of reports
 * Requirements: 16.4
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { reportId, schedule, recipients } = body

    if (!reportId) {
      return NextResponse.json(
        { error: 'Report ID is required' },
        { status: 400 }
      )
    }

    if (!schedule || !schedule.type) {
      return NextResponse.json(
        { error: 'Schedule configuration is required' },
        { status: 400 }
      )
    }

    if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
      return NextResponse.json(
        { error: 'At least one recipient is required' },
        { status: 400 }
      )
    }

    await reportEmailService.scheduleReportEmail(
      reportId,
      schedule as EmailSchedule,
      recipients
    )

    return NextResponse.json({
      success: true,
      message: 'Report email scheduled successfully',
    })
  } catch (error: any) {
    console.error('Error scheduling report email:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to schedule report email' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/reports/schedule-email
 * Get scheduled report emails
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const reportId = searchParams.get('reportId')

    const schedules = await reportEmailService.getScheduledEmails(
      reportId || undefined
    )

    return NextResponse.json({
      success: true,
      schedules,
    })
  } catch (error: any) {
    console.error('Error fetching scheduled emails:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch scheduled emails' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/reports/schedule-email
 * Cancel a scheduled report email
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const scheduleId = searchParams.get('scheduleId')

    if (!scheduleId) {
      return NextResponse.json(
        { error: 'Schedule ID is required' },
        { status: 400 }
      )
    }

    await reportEmailService.cancelScheduledEmail(scheduleId)

    return NextResponse.json({
      success: true,
      message: 'Scheduled email cancelled successfully',
    })
  } catch (error: any) {
    console.error('Error canceling scheduled email:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to cancel scheduled email' },
      { status: 500 }
    )
  }
}
