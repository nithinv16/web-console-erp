// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_ROLES } from './rbac'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * Seed default system roles into the database
 * This should be run once during initial setup or when roles need to be reset
 */
export async function seedDefaultRoles(
  supabase: SupabaseClient
): Promise<void> {
  try {
    console.log('Starting to seed default roles...')

    for (const roleData of DEFAULT_ROLES) {
      // Check if role already exists
      const { data: existing, error: checkError } = await supabase
        .from('roles')
        .select('id')
        .eq('code', roleData.code)
        .eq('is_system_role', true)
        .maybeSingle()

      if (checkError) {
        console.error(`Error checking for role ${roleData.code}:`, checkError)
        continue
      }

      if (existing) {
        console.log(`Role ${roleData.code} already exists, updating...`)
        
        // Update existing role
        const { error: updateError } = await supabase
          .from('roles')
          .update({
            name: roleData.name,
            description: roleData.description,
            permissions: roleData.permissions,
          })
          .eq('id', existing.id)

        if (updateError) {
          console.error(`Error updating role ${roleData.code}:`, updateError)
        } else {
          console.log(`✓ Updated role: ${roleData.name}`)
        }
      } else {
        console.log(`Creating new role: ${roleData.name}`)
        
        // Insert new role
        const { error: insertError } = await supabase
          .from('roles')
          .insert({
            code: roleData.code,
            name: roleData.name,
            description: roleData.description,
            permissions: roleData.permissions,
            is_system_role: roleData.is_system_role,
            company_id: null, // System roles are not company-specific
          })

        if (insertError) {
          console.error(`Error creating role ${roleData.code}:`, insertError)
        } else {
          console.log(`✓ Created role: ${roleData.name}`)
        }
      }
    }

    console.log('Finished seeding default roles')
  } catch (error) {
    console.error('Unexpected error seeding roles:', error)
    throw new ApiError(
      ErrorCode.INTERNAL_ERROR,
      'Failed to seed default roles',
      { originalError: error }
    )
  }
}

/**
 * Assign a default role to a user
 * Useful for initial setup or when creating new users
 */
export async function assignDefaultRole(
  supabase: SupabaseClient,
  userId: string,
  companyId: string,
  roleCode: string = 'VIEWER'
): Promise<void> {
  try {
    // Get the role by code
    const { data: role, error: roleError } = await supabase
      .from('roles')
      .select('id')
      .eq('code', roleCode)
      .eq('is_system_role', true)
      .single()

    if (roleError || !role) {
      throw new ApiError(
        ErrorCode.NOT_FOUND,
        `Role ${roleCode} not found`,
        { roleCode }
      )
    }

    // Check if user already has this role
    const { data: existing, error: checkError } = await supabase
      .from('user_roles')
      .select('id')
      .eq('user_id', userId)
      .eq('role_id', role.id)
      .eq('company_id', companyId)
      .maybeSingle()

    if (checkError) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Error checking existing role assignment',
        { originalError: checkError }
      )
    }

    if (existing) {
      console.log(`User ${userId} already has role ${roleCode}`)
      return
    }

    // Assign the role
    const { error: assignError } = await supabase
      .from('user_roles')
      .insert({
        user_id: userId,
        role_id: role.id,
        company_id: companyId,
      })

    if (assignError) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Error assigning role to user',
        { originalError: assignError }
      )
    }

    console.log(`✓ Assigned role ${roleCode} to user ${userId}`)
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(
      ErrorCode.INTERNAL_ERROR,
      'Failed to assign default role',
      { originalError: error }
    )
  }
}

/**
 * Get role statistics
 * Useful for admin dashboards
 */
export async function getRoleStatistics(
  supabase: SupabaseClient,
  companyId?: string
): Promise<
  Array<{
    role_code: string
    role_name: string
    user_count: number
  }>
> {
  try {
    let query = supabase
      .from('user_roles')
      .select(
        `
        role_id,
        roles!inner (
          code,
          name
        )
      `
      )

    if (companyId) {
      query = query.eq('company_id', companyId)
    }

    const { data, error } = await query

    if (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Error fetching role statistics',
        { originalError: error }
      )
    }

    // Aggregate by role
    const stats = new Map<
      string,
      { role_code: string; role_name: string; user_count: number }
    >()

    data?.forEach((item: any) => {
      const roleCode = item.roles.code
      const roleName = item.roles.name

      if (stats.has(roleCode)) {
        const existing = stats.get(roleCode)!
        existing.user_count++
      } else {
        stats.set(roleCode, {
          role_code: roleCode,
          role_name: roleName,
          user_count: 1,
        })
      }
    })

    return Array.from(stats.values())
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(
      ErrorCode.INTERNAL_ERROR,
      'Failed to get role statistics',
      { originalError: error }
    )
  }
}

/**
 * Validate role permissions structure
 * Ensures permissions follow the correct format
 */
export function validateRolePermissions(permissions: any[]): boolean {
  if (!Array.isArray(permissions)) {
    return false
  }

  return permissions.every((permission) => {
    return (
      permission &&
      typeof permission === 'object' &&
      typeof permission.module === 'string' &&
      Array.isArray(permission.actions) &&
      permission.actions.every((action: any) => typeof action === 'string')
    )
  })
}
