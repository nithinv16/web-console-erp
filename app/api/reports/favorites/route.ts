/**
 * Report Favorites API Routes
 * 
 * Endpoints for managing user favorite reports
 * Requirements: 16.10
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

export const dynamic = 'force-dynamic'

/**
 * GET /api/reports/favorites
 * Get all favorites for the current user (including shared)
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = createClient()
    
    // Get current user
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Get user's favorites using the function
    const { data, error } = await supabase
      .rpc('get_user_accessible_favorites', { p_user_id: user.id })

    if (error) {
      console.error('Error fetching favorites:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch favorites',
        { originalError: error }
      )
    }

    return NextResponse.json({
      success: true,
      data: data || [],
    })
  } catch (error) {
    console.error('Error in GET /api/reports/favorites:', error)
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/reports/favorites
 * Create a new favorite report
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    
    // Get current user
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { reportId, reportName, savedConfiguration, displayOrder } = body

    // Validate required fields
    if (!reportId || !reportName) {
      return NextResponse.json(
        { error: 'reportId and reportName are required' },
        { status: 400 }
      )
    }

    // Insert favorite
    const { data, error } = await supabase
      .from('user_favorite_reports')
      .insert({
        user_id: user.id,
        report_id: reportId,
        report_name: reportName,
        saved_configuration: savedConfiguration || {},
        display_order: displayOrder || 0,
      })
      .select()
      .single()

    if (error) {
      // Check for duplicate
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'This report is already in your favorites' },
          { status: 409 }
        )
      }

      console.error('Error creating favorite:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create favorite',
        { originalError: error }
      )
    }

    return NextResponse.json({
      success: true,
      data,
    }, { status: 201 })
  } catch (error) {
    console.error('Error in POST /api/reports/favorites:', error)
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
