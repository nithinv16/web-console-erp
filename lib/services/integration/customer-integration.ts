// @ts-nocheck
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Customer Integration Service
 * 
 * Connects ERP customers (customers) with regular seller profiles (profiles)
 * Ensures data consistency and provides unified access to both
 */

import { SupabaseClient } from '@supabase/supabase-js'
import { Database } from '@/types/database'

type ERPCustomer = Database['public']['Tables']['customers']['Row']
type Profile = Database['public']['Tables']['profiles']['Row']

export interface UnifiedCustomer {
  id: string
  name: string
  email?: string
  phone?: string
  business_name?: string
  address?: any
  gst_number?: string
  source: 'erp' | 'seller' | 'both'
  erp_customer_id?: string
  profile_id?: string
  company_id?: string
  created_at: string
  updated_at: string
}

export class CustomerIntegrationService {
  constructor(private supabase: SupabaseClient<Database>) {}

  /**
   * Get unified customers - combines ERP customers and seller profiles
   */
  async getUnifiedCustomers(options: {
    companyId?: string
    sellerId?: string
    search?: string
    limit?: number
    offset?: number
  }): Promise<{ customers: UnifiedCustomer[]; total: number }> {
    const { companyId, sellerId, search, limit = 100, offset = 0 } = options

    const unifiedCustomers: UnifiedCustomer[] = []
    const customerMap = new Map<string, UnifiedCustomer>()

    // Fetch ERP customers
    if (companyId) {
      let erpQuery = this.supabase
        .from('customers')
        .select('*')
        .eq('company_id', companyId)

      if (search) {
        erpQuery = erpQuery.or(`name.ilike.%${sanitizePostgRestFilterValue(search)}%,email.ilike.%${sanitizePostgRestFilterValue(search)}%,phone.ilike.%${sanitizePostgRestFilterValue(search)}%`)
      }

      const { data: erpCustomers, error: erpError } = await erpQuery
        .range(offset, offset + limit - 1)
        .order('created_at', { ascending: false })

      if (!erpError && erpCustomers) {
        erpCustomers.forEach(customer => {
          const unified: UnifiedCustomer = {
            id: customer.id,
            name: customer.name,
            email: customer.email || undefined,
            phone: customer.phone || undefined,
            business_name: customer.business_name || undefined,
            address: customer.address || undefined,
            gst_number: customer.gst_number || undefined,
            source: 'erp',
            erp_customer_id: customer.id,
            company_id: customer.company_id,
            created_at: customer.created_at,
            updated_at: customer.updated_at
          }
          customerMap.set(customer.id, unified)
        })
      }
    }

    // Fetch seller profiles (customers who have placed orders)
    if (sellerId) {
      // Get unique customer IDs from orders
      const { data: orders } = await this.supabase
        .from('orders')
        .select('user_id')
        .eq('seller_id', sellerId)
        .not('user_id', 'is', null)

      const customerIds = [...new Set(orders?.map(o => o.user_id).filter(Boolean) || [])]

      if (customerIds.length > 0) {
        let profileQuery = this.supabase
          .from('profiles')
          .select('id, email, business_details')
          .in('id', customerIds)

        if (search) {
          profileQuery = profileQuery.or(`email.ilike.%${sanitizePostgRestFilterValue(search)}%,business_details->>shopName.ilike.%${sanitizePostgRestFilterValue(search)}%`)
        }

        const { data: profiles, error: profileError } = await profileQuery
          .range(offset, offset + limit - 1)

        if (!profileError && profiles) {
          profiles.forEach(profile => {
            const businessDetails = profile.business_details as any
            const customerName = businessDetails?.shopName || 
                                businessDetails?.ownerName || 
                                profile.email || 
                                'Customer'

            const unified: UnifiedCustomer = {
              id: profile.id,
              name: customerName,
              email: profile.email || undefined,
              phone: businessDetails?.phone || undefined,
              business_name: businessDetails?.shopName || undefined,
              address: businessDetails?.address || undefined,
              gst_number: businessDetails?.gstNumber || undefined,
              source: 'seller',
              profile_id: profile.id,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            }
            customerMap.set(profile.id, unified)
          })
        }
      }
    }

    return {
      customers: Array.from(customerMap.values()),
      total: customerMap.size
    }
  }

  /**
   * Sync customer from ERP to seller profiles
   */
  async syncERPToSeller(erpCustomerId: string): Promise<string | null> {
    const { data: erpCustomer, error: erpError } = await this.supabase
      .from('customers')
      .select('*')
      .eq('id', erpCustomerId)
      .single()

    if (erpError || !erpCustomer) {
      throw new Error(`ERP customer not found: ${erpCustomerId}`)
    }

    // Check if profile exists by email
    if (erpCustomer.email) {
      const { data: existingProfile } = await this.supabase
        .from('profiles')
        .select('id')
        .eq('email', erpCustomer.email)
        .maybeSingle()

      if (existingProfile) {
        // Update existing profile with ERP customer data
        const businessDetails = {
          shopName: erpCustomer.business_name || erpCustomer.name,
          ownerName: erpCustomer.name,
          phone: erpCustomer.phone,
          address: erpCustomer.address,
          gstNumber: erpCustomer.gst_number
        }

        await this.supabase
          .from('profiles')
          .update({ business_details: businessDetails })
          .eq('id', existingProfile.id)

        return existingProfile.id
      }
    }

    return null
  }

  /**
   * Sync customer from seller profile to ERP
   */
  async syncSellerToERP(profileId: string, companyId: string): Promise<string> {
    const { data: profile, error: profileError } = await this.supabase
      .from('profiles')
      .select('id, email, business_details')
      .eq('id', profileId)
      .single()

    if (profileError || !profile) {
      throw new Error(`Profile not found: ${profileId}`)
    }

    const businessDetails = profile.business_details as any
    const customerName = businessDetails?.shopName || 
                        businessDetails?.ownerName || 
                        profile.email || 
                        'Customer'

    // Check if ERP customer already exists
    // profile.email / customerName come from user-controlled profile data, so
    // sanitize before interpolating into the PostgREST `.or()` filter.
    const { data: existing } = await this.supabase
      .from('customers')
      .select('id')
      .eq('company_id', companyId)
      .or(`email.eq.${sanitizePostgRestFilterValue(profile.email)},name.eq.${sanitizePostgRestFilterValue(customerName)}`)
      .maybeSingle()

    const customerData = {
      name: customerName,
      email: profile.email || null,
      phone: businessDetails?.phone || null,
      business_name: businessDetails?.shopName || null,
      address: businessDetails?.address || null,
      gst_number: businessDetails?.gstNumber || null,
      company_id: companyId,
      updated_at: new Date().toISOString()
    }

    if (existing) {
      // Update existing
      const { data, error } = await this.supabase
        .from('customers')
        .update(customerData)
        .eq('id', existing.id)
        .select()
        .single()

      if (error) throw error
      return existing.id
    } else {
      // Create new
      const { data, error } = await this.supabase
        .from('customers')
        .insert(customerData)
        .select()
        .single()

      if (error) throw error
      return data.id
    }
  }
}

