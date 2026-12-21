/**
 * Report Favorite Sharing API Routes
 * 
 * Endpoints for sharing favorite reports with other users or teams
 * Requirements: 16.10
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

export const dynamic = 'force-dynamic'

/**
 * POST /api/reports/favorites/[id]/share
 * Share a favorite report with users or teams
 */
export async function POST(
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
    const { sharedWithUserIds, sharedWithTeamIds, accessLevel = 'view' } = body

    // Validate input
    if (!sharedWithUserIds && !sharedWithTeamIds) {
      return NextResponse.json(
        { error: 'Must specify sharedWithUserIds or sharedWithTeamIds' },
        { status: 400 }
      )
    }

    // Verify user owns this favorite
    const { data: favorite, error: favoriteError } = await supabase
      .from('user_favorite_reports')
      .select('id, user_id')
      .eq('id', (await params).id)
      .eq('user_id', user.id)
      .single()

    if (favoriteError || !favorite) {
      return NextResponse.json(
        { error: 'Favorite not found or you do not have permission to share it' },
        { status: 404 }
      )
    }

    // Update favorite to mark as shared
    await supabase
      .from('user_favorite_reports')
      .update({ is_shared: true })
      .eq('id', (await params).id)

    // Create sharing records
    const sharingRecords = []

    if (sharedWithUserIds && Array.isArray(sharedWithUserIds)) {
      for (const userId of sharedWithUserIds) {
        sharingRecords.push({
          favorite_id: (await params).id,
          shared_by_user_id: user.id,
          shared_with_user_id: userId,
          access_level: accessLevel,
        })
      }
    }

    if (sharedWithTeamIds && Array.isArray(sharedWithTeamIds)) {
      for (const teamId of sharedWithTeamIds) {
        sharingRecords.push({
          favorite_id: (await params).id,
          shared_by_user_id: user.id,
          shared_with_team_id: teamId,
          access_level: accessLevel,
        })
      }
    }

    if (sharingRecords.length > 0) {
      const { data, error } = await supabase
        .from('shared_report_favorites')
        .insert(sharingRecords)
        .select()

      if (error) {
        console.error('Error creating sharing records:', error)
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to share favorite',
          { originalError: error }
        )
      }

      return NextResponse.json({
        success: true,
        data,
        message: 'Favorite shared successfully',
      })
    }

    return NextResponse.json({
      success: true,
      message: 'No sharing records created',
    })
  } catch (error) {
    console.error('Error in POST /api/reports/favorites/[id]/share:', error)
    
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
 * DELETE /api/reports/favorites/[id]/share
 * Unshare a favorite report (remove all sharing)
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

    // Verify user owns this favorite
    const { data: favorite, error: favoriteError } = await supabase
      .from('user_favorite_reports')
      .select('id, user_id')
      .eq('id', (await params).id)
      .eq('user_id', user.id)
      .single()

    if (favoriteError || !favorite) {
      return NextResponse.json(
        { error: 'Favorite not found or you do not have permission to unshare it' },
        { status: 404 }
      )
    }

    // Delete all sharing records
    await supabase
      .from('shared_report_favorites')
      .delete()
      .eq('favorite_id', (await params).id)
      .eq('shared_by_user_id', user.id)

    // Update favorite to mark as not shared
    await supabase
      .from('user_favorite_reports')
      .update({ is_shared: false })
      .eq('id', (await params).id)

    return NextResponse.json({
      success: true,
      message: 'Favorite unshared successfully',
    })
  } catch (error) {
    console.error('Error in DELETE /api/reports/favorites/[id]/share:', error)
    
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
