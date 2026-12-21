/**
 * Report Favorite Detail API Routes
 * 
 * Endpoints for managing individual favorite reports
 * Requirements: 16.10
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

export const dynamic = 'force-dynamic'

/**
 * GET /api/reports/favorites/[id]
 * Get a specific favorite by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { data, error } = await supabase
      .from('user_favorite_reports')
      .select('*')
      .eq('id', (await params).id)
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'Favorite not found' },
          { status: 404 }
        )
      }

      console.error('Error fetching favorite:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch favorite',
        { originalError: error }
      )
    }

    return NextResponse.json({
      success: true,
      data,
    })
  } catch (error) {
    console.error('Error in GET /api/reports/favorites/[id]:', error)
    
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
 * PATCH /api/reports/favorites/[id]
 * Update a favorite report
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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
    const { reportName, savedConfiguration, displayOrder, isShared, sharedWithTeamIds } = body

    // Build update object
    const updates: any = {}
    if (reportName !== undefined) updates.report_name = reportName
    if (savedConfiguration !== undefined) updates.saved_configuration = savedConfiguration
    if (displayOrder !== undefined) updates.display_order = displayOrder
    if (isShared !== undefined) updates.is_shared = isShared
    if (sharedWithTeamIds !== undefined) updates.shared_with_team_ids = sharedWithTeamIds

    // Update favorite
    const { data, error } = await supabase
      .from('user_favorite_reports')
      .update(updates)
      .eq('id', (await params).id)
      .eq('user_id', user.id) // Ensure user owns this favorite
      .select()
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'Favorite not found or you do not have permission to update it' },
          { status: 404 }
        )
      }

      console.error('Error updating favorite:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update favorite',
        { originalError: error }
      )
    }

    return NextResponse.json({
      success: true,
      data,
    })
  } catch (error) {
    console.error('Error in PATCH /api/reports/favorites/[id]:', error)
    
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
 * DELETE /api/reports/favorites/[id]
 * Delete a favorite report
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    // Delete favorite
    const { error } = await supabase
      .from('user_favorite_reports')
      .delete()
      .eq('id', (await params).id)
      .eq('user_id', user.id) // Ensure user owns this favorite

    if (error) {
      console.error('Error deleting favorite:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete favorite',
        { originalError: error }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'Favorite deleted successfully',
    })
  } catch (error) {
    console.error('Error in DELETE /api/reports/favorites/[id]:', error)
    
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
