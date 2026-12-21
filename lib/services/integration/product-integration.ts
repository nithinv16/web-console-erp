// @ts-nocheck
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Product Integration Service
 * 
 * Connects ERP products (erp_products) with regular seller products (products)
 * Ensures data consistency and provides unified access to both
 * 
 * Features:
 * - Sync products between tables
 * - Unified product queries
 * - Bidirectional updates
 * - Company/Seller mapping
 */

import { SupabaseClient } from '@supabase/supabase-js'
import { Database } from '@/types/database'

type ERPProduct = Database['public']['Tables']['erp_products']['Row']
type Product = Database['public']['Tables']['products']['Row']

export interface UnifiedProduct {
  id: string
  name: string
  description?: string
  sku?: string
  barcode?: string
  category?: string
  category_id?: string
  price: number
  cost?: number
  stock_available?: number
  current_stock?: number
  min_stock_level?: number
  unit?: string
  image_url?: string
  status: 'active' | 'inactive'
  source: 'erp' | 'seller' | 'both'
  erp_product_id?: string
  seller_product_id?: string
  company_id?: string
  seller_id?: string
  created_at: string
  updated_at: string
}

export interface ProductSyncOptions {
  syncDirection?: 'erp_to_seller' | 'seller_to_erp' | 'bidirectional'
  createMissing?: boolean
  updateExisting?: boolean
}

export class ProductIntegrationService {
  constructor(private supabase: SupabaseClient<Database>) {}

  /**
   * Get unified products - combines ERP and seller products
   */
  async getUnifiedProducts(options: {
    companyId?: string
    sellerId?: string
    search?: string
    category?: string
    status?: 'active' | 'inactive'
    limit?: number
    offset?: number
  }): Promise<{ products: UnifiedProduct[]; total: number }> {
    const { companyId, sellerId, search, category, status, limit = 100, offset = 0 } = options

    const unifiedProducts: UnifiedProduct[] = []
    const productMap = new Map<string, UnifiedProduct>()

    // Fetch ERP products
    if (companyId) {
      let erpQuery = this.supabase
        .from('erp_products')
        .select('*, category:product_categories(name)')
        .eq('company_id', companyId)

      if (search) {
        erpQuery = erpQuery.or(`name.ilike.%${sanitizePostgRestFilterValue(search)}%,sku.ilike.%${sanitizePostgRestFilterValue(search)}%,barcode.ilike.%${sanitizePostgRestFilterValue(search)}%`)
      }
      if (category) {
        erpQuery = erpQuery.eq('category_id', category)
      }
      if (status) {
        erpQuery = erpQuery.eq('status', status)
      }

      const { data: erpProducts, error: erpError } = await erpQuery
        .range(offset, offset + limit - 1)
        .order('created_at', { ascending: false })

      if (!erpError && erpProducts) {
        erpProducts.forEach(product => {
          const unified: UnifiedProduct = {
            id: product.id,
            name: product.name,
            description: product.description || undefined,
            sku: product.sku || undefined,
            barcode: product.barcode || undefined,
            category: (product.category as any)?.name || product.category_id || undefined,
            category_id: product.category_id || undefined,
            price: product.selling_price || 0,
            cost: product.cost_price || undefined,
            current_stock: product.current_stock || 0,
            min_stock_level: product.min_stock_level || undefined,
            unit: product.unit || 'piece',
            image_url: product.image_url || undefined,
            status: (product.status as 'active' | 'inactive') || 'active',
            source: 'erp',
            erp_product_id: product.id,
            company_id: product.company_id,
            created_at: product.created_at,
            updated_at: product.updated_at
          }
          productMap.set(product.id, unified)
        })
      }
    }

    // Fetch seller products
    if (sellerId) {
      let sellerQuery = this.supabase
        .from('products')
        .select('*')
        .eq('seller_id', sellerId)

      if (search) {
        sellerQuery = sellerQuery.or(`name.ilike.%${sanitizePostgRestFilterValue(search)}%,category.ilike.%${sanitizePostgRestFilterValue(search)}%`)
      }
      if (category) {
        sellerQuery = sellerQuery.eq('category', category)
      }
      if (status) {
        sellerQuery = sellerQuery.eq('is_active', status === 'active')
      }

      const { data: sellerProducts, error: sellerError } = await sellerQuery
        .range(offset, offset + limit - 1)
        .order('created_at', { ascending: false })

      if (!sellerError && sellerProducts) {
        sellerProducts.forEach(product => {
          const existing = productMap.get(product.id)
          if (existing) {
            // Merge with ERP product
            existing.source = 'both'
            existing.seller_product_id = product.id
            existing.seller_id = product.seller_id
            // Update with seller data if more recent
            if (new Date(product.updated_at) > new Date(existing.updated_at)) {
              existing.price = product.price
              existing.stock_available = product.stock_available || 0
              existing.image_url = product.image_url || existing.image_url
            }
          } else {
            // New seller product
            const unified: UnifiedProduct = {
              id: product.id,
              name: product.name,
              description: product.description || undefined,
              category: product.category || undefined,
              price: product.price,
              stock_available: product.stock_available || 0,
              unit: product.unit || 'piece',
              image_url: product.image_url || undefined,
              status: product.is_active ? 'active' : 'inactive',
              source: 'seller',
              seller_product_id: product.id,
              seller_id: product.seller_id,
              created_at: product.created_at,
              updated_at: product.updated_at
            }
            productMap.set(product.id, unified)
          }
        })
      }
    }

    return {
      products: Array.from(productMap.values()),
      total: productMap.size
    }
  }

  /**
   * Sync a product from ERP to seller products
   */
  async syncERPToSeller(erpProductId: string, sellerId: string): Promise<string> {
    // Get ERP product
    const { data: erpProduct, error: erpError } = await this.supabase
      .from('erp_products')
      .select('*')
      .eq('id', erpProductId)
      .single()

    if (erpError || !erpProduct) {
      throw new Error(`ERP product not found: ${erpProductId}`)
    }

    // Check if seller product already exists
    const { data: existing } = await this.supabase
      .from('products')
      .select('id')
      .eq('seller_id', sellerId)
      .eq('name', erpProduct.name)
      .maybeSingle()

    const productData = {
      name: erpProduct.name,
      description: erpProduct.description || '',
      category: erpProduct.category_id || '',
      price: erpProduct.selling_price || 0,
      stock_available: erpProduct.current_stock || 0,
      unit: erpProduct.unit || 'piece',
      image_url: erpProduct.image_url || null,
      // Keep both activation columns in step. The seller-facing product screens read
      // `is_active`, while their add/edit forms read and write the `status` text column,
      // so writing only one left synced products inconsistent between the two views.
      // Normalised to the two values those forms understand rather than passed through.
      is_active: erpProduct.status === 'active',
      status: erpProduct.status === 'active' ? 'active' : 'inactive',
      seller_id: sellerId,
      updated_at: new Date().toISOString()
    }

    if (existing) {
      // Update existing
      const { data, error } = await this.supabase
        .from('products')
        .update(productData)
        .eq('id', existing.id)
        .select()
        .single()

      if (error) throw error
      return existing.id
    } else {
      // Create new
      const { data, error } = await this.supabase
        .from('products')
        .insert(productData)
        .select()
        .single()

      if (error) throw error
      return data.id
    }
  }

  /**
   * Sync a product from seller to ERP
   */
  async syncSellerToERP(sellerProductId: string, companyId: string): Promise<string> {
    // Get seller product
    const { data: sellerProduct, error: sellerError } = await this.supabase
      .from('products')
      .select('*')
      .eq('id', sellerProductId)
      .single()

    if (sellerError || !sellerProduct) {
      throw new Error(`Seller product not found: ${sellerProductId}`)
    }

    // Check if ERP product already exists
    const { data: existing } = await this.supabase
      .from('erp_products')
      .select('id')
      .eq('company_id', companyId)
      .eq('name', sellerProduct.name)
      .maybeSingle()

    const erpProductData = {
      name: sellerProduct.name,
      description: sellerProduct.description || null,
      sku: sellerProduct.name.substring(0, 20).toUpperCase().replace(/\s/g, '-'), // Generate SKU from name
      selling_price: sellerProduct.price,
      current_stock: sellerProduct.stock_available || 0,
      unit: sellerProduct.unit || 'piece',
      image_url: sellerProduct.image_url || null,
      status: sellerProduct.is_active ? 'active' : 'inactive',
      company_id: companyId,
      updated_at: new Date().toISOString()
    }

    if (existing) {
      // Update existing
      const { data, error } = await this.supabase
        .from('erp_products')
        .update(erpProductData)
        .eq('id', existing.id)
        .select()
        .single()

      if (error) throw error
      return existing.id
    } else {
      // Create new
      const { data, error } = await this.supabase
        .from('erp_products')
        .insert(erpProductData)
        .select()
        .single()

      if (error) throw error
      return data.id
    }
  }

  /**
   * Get company ID from seller ID
   */
  async getCompanyIdFromSeller(sellerId: string): Promise<string | null> {
    // Try to get from seller's business details
    const { data: profile } = await this.supabase
      .from('profiles')
      .select('business_details')
      .eq('id', sellerId)
      .single()

    if (profile?.business_details?.company_id) {
      return profile.business_details.company_id
    }

    // Try to find company by seller email
    const { data: sellerProfile } = await this.supabase
      .from('profiles')
      .select('email')
      .eq('id', sellerId)
      .single()

    if (sellerProfile?.email) {
      const { data: company } = await this.supabase
        .from('companies')
        .select('id')
        .eq('email', sellerProfile.email)
        .maybeSingle()

      return company?.id || null
    }

    return null
  }

  /**
   * Get seller ID from company ID
   */
  async getSellerIdFromCompany(companyId: string): Promise<string | null> {
    const { data: company } = await this.supabase
      .from('companies')
      .select('email')
      .eq('id', companyId)
      .single()

    if (company?.email) {
      const { data: profile } = await this.supabase
        .from('profiles')
        .select('id')
        .eq('email', company.email)
        .maybeSingle()

      return profile?.id || null
    }

    return null
  }
}

