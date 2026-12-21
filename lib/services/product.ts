// @ts-nocheck
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { Product, TrackingMethod } from '@/types/erp'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'

type ProductRow = Database['public']['Tables']['erp_products']['Row']
type ProductInsert = Database['public']['Tables']['erp_products']['Insert']
type ProductUpdate = Database['public']['Tables']['erp_products']['Update']

export interface ProductFilters {
  company_id?: string
  category_id?: string
  status?: 'active' | 'inactive' | 'discontinued'
  tracking_method?: TrackingMethod
  search?: string
  min_price?: number
  max_price?: number
  low_stock?: boolean
}

export interface ProductWithCategory extends Product {
  category?: {
    id: string
    name: string
  }
}

/**
 * Service for managing products with advanced inventory tracking
 */
export class ProductService extends BaseService<ProductRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'erp_products')
  }

  /**
   * Get products with advanced filtering
   */
  async getProducts(filters: ProductFilters, options?: {
    orderBy?: { column: string; ascending?: boolean }
    limit?: number
    offset?: number
  }): Promise<{ products: ProductWithCategory[]; total: number }> {
    try {
      let query = this.supabase
        .from('erp_products')
        .select(`
          *,
          category:categories(id, name)
        `, { count: 'exact' })

      // Apply filters
      if (filters.company_id) {
        query = query.eq('company_id', filters.company_id)
      }

      if (filters.category_id) {
        query = query.eq('category_id', filters.category_id)
      }

      if (filters.status) {
        query = query.eq('status', filters.status)
      }

      if (filters.tracking_method) {
        query = query.eq('tracking_method', filters.tracking_method)
      }

      if (filters.search) {
        query = query.or(`name.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,sku.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,barcode.ilike.%${sanitizePostgRestFilterValue(filters.search)}%`)
      }

      if (filters.min_price !== undefined) {
        query = query.gte('selling_price', filters.min_price)
      }

      if (filters.max_price !== undefined) {
        query = query.lte('selling_price', filters.max_price)
      }

      // Apply ordering
      if (options?.orderBy) {
        query = query.order(options.orderBy.column, {
          ascending: options.orderBy.ascending ?? true,
        })
      } else {
        query = query.order('created_at', { ascending: false })
      }

      // Apply pagination
      if (options?.limit) {
        query = query.limit(options.limit)
      }

      if (options?.offset) {
        query = query.range(
          options.offset,
          options.offset + (options.limit || 10) - 1
        )
      }

      let data = null
      let error = null
      let count = null

      try {
        const res = await query
        data = res.data
        error = res.error
        count = res.count
        if (error) throw error
      } catch (err) {
        if (err.code === '42P01') {
          let fallbackQuery = this.supabase
            .from('products')
            .select(`
              *,
              category:categories(id, name)
            `, { count: 'exact' })

          if (filters.category_id) {
            fallbackQuery = fallbackQuery.eq('category_id', filters.category_id)
          }

          if (filters.status) {
            fallbackQuery = fallbackQuery.eq('status', filters.status)
          }

          if (filters.search) {
            fallbackQuery = fallbackQuery.or(`name.ilike.%${sanitizePostgRestFilterValue(filters.search)}%,sku.ilike.%${sanitizePostgRestFilterValue(filters.search)}%`)
          }

          if (filters.min_price !== undefined) {
            fallbackQuery = fallbackQuery.gte('price', filters.min_price)
          }

          if (filters.max_price !== undefined) {
            fallbackQuery = fallbackQuery.lte('price', filters.max_price)
          }

          if (options?.orderBy) {
            const col = options.orderBy.column === 'selling_price' ? 'price' : options.orderBy.column
            fallbackQuery = fallbackQuery.order(col, {
              ascending: options.orderBy.ascending ?? true,
            })
          } else {
            fallbackQuery = fallbackQuery.order('created_at', { ascending: false })
          }

          if (options?.limit) {
            fallbackQuery = fallbackQuery.limit(options.limit)
          }

          if (options?.offset) {
            fallbackQuery = fallbackQuery.range(
              options.offset,
              options.offset + (options.limit || 10) - 1
            )
          }

          const fallbackRes = await fallbackQuery
          data = fallbackRes.data
          error = fallbackRes.error
          count = fallbackRes.count
          if (error) throw error
        } else {
          throw new ApiError(
            ErrorCode.DATABASE_ERROR,
            'Failed to fetch products',
            { originalError: err }
          )
        }
      }

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch products',
          { originalError: error }
        )
      }

      const mappedProducts = (data || []).map(p => ({
        ...p,
        cost_price: p.cost_price !== undefined ? p.cost_price : 0,
        selling_price: p.selling_price !== undefined ? p.selling_price : (p.price || 0),
        tracking_method: p.tracking_method || 'none'
      }))

      return {
        products: mappedProducts as any,
        total: count || 0,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching products',
        { originalError: error }
      )
    }
  }

  async getLowStockProducts(companyId: string): Promise<ProductWithCategory[]> {
    try {
      // Get products where current inventory is below reorder point
      const { data, error } = await this.supabase
        .from('erp_products')
        .select(`
          *,
          category:categories(id, name),
          inventory:current_inventory(quantity, warehouse_id)
        `)
        .eq('company_id', companyId)
        .eq('status', 'active')

      let finalData = data
      let finalError = error

      if (error && error.code === '42P01') {
        const fallbackRes = await this.supabase
          .from('products')
          .select(`
            *,
            category:categories(id, name)
          `)
          .eq('status', 'active')
        finalData = fallbackRes.data
        finalError = fallbackRes.error
      }

      if (finalError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch low stock products',
          { originalError: finalError }
        )
      }

      // Filter products where total inventory is below reorder point
      const lowStockProducts = (finalData || []).filter((product: any) => {
        const totalQuantity = (product.inventory || []).reduce(
          (sum: number, inv: any) => sum + (inv.quantity || 0),
          0
        )
        return totalQuantity <= (product.reorder_point || 0)
      })

      return lowStockProducts.map((p: any) => ({
        ...p,
        cost_price: p.cost_price !== undefined ? p.cost_price : 0,
        selling_price: p.selling_price !== undefined ? p.selling_price : (p.price || 0),
        tracking_method: p.tracking_method || 'none'
      })) as ProductWithCategory[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching low stock products',
        { originalError: error }
      )
    }
  }

  /**
   * Create a new product
   */
  async createProduct(productData: Omit<ProductInsert, 'id' | 'created_at' | 'updated_at'>): Promise<Product> {
    try {
      // Validate SKU uniqueness
      const { data: existing } = await this.supabase
        .from('erp_products')
        .select('id')
        .eq('company_id', productData.company_id)
        .eq('sku', productData.sku)
        .single()

      if (existing) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Product with this SKU already exists',
          { sku: productData.sku }
        )
      }

      // Validate prices
      if (productData.cost_price && productData.selling_price) {
        if (productData.cost_price > productData.selling_price) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Cost price cannot be greater than selling price'
          )
        }
      }

      // Validate stock levels
      if (productData.min_stock_level && productData.max_stock_level) {
        if (productData.min_stock_level > productData.max_stock_level) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Minimum stock level cannot be greater than maximum stock level'
          )
        }
      }

      const { data, error } = await this.supabase
        .from('erp_products')
        .insert(productData)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create product',
          { originalError: error }
        )
      }

      return data as Product
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating product',
        { originalError: error }
      )
    }
  }

  /**
   * Update a product
   */
  async updateProduct(id: string, productData: ProductUpdate): Promise<Product> {
    try {
      // If SKU is being updated, validate uniqueness
      if (productData.sku) {
        const { data: existing } = await this.supabase
          .from('erp_products')
          .select('id, company_id')
          .eq('sku', productData.sku)
          .neq('id', id)
          .single()

        if (existing) {
          throw new ApiError(
            ErrorCode.CONFLICT,
            'Product with this SKU already exists',
            { sku: productData.sku }
          )
        }
      }

      // Validate prices if both are provided
      if (productData.cost_price !== undefined && productData.selling_price !== undefined) {
        if (productData.cost_price > productData.selling_price) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Cost price cannot be greater than selling price'
          )
        }
      }

      const { data, error } = await this.supabase
        .from('erp_products')
        .update({ ...productData, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update product',
          { originalError: error }
        )
      }

      return data as Product
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error updating product',
        { originalError: error }
      )
    }
  }

  /**
   * Delete a product (soft delete by setting status to discontinued)
   */
  async deleteProduct(id: string): Promise<void> {
    try {
      // Check if product has inventory
      const { data: inventory } = await this.supabase
        .from('current_inventory')
        .select('quantity')
        .eq('product_id', id)

      const totalQuantity = (inventory || []).reduce(
        (sum, inv) => sum + (inv.quantity || 0),
        0
      )

      if (totalQuantity > 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Cannot delete product with existing inventory',
          { productId: id, quantity: totalQuantity }
        )
      }

      // Soft delete by setting status to discontinued
      await this.updateProduct(id, { status: 'discontinued' })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error deleting product',
        { originalError: error }
      )
    }
  }

  /**
   * Get product by SKU
   */
  async getProductBySKU(companyId: string, sku: string): Promise<Product | null> {
    try {
      const { data, error } = await this.supabase
        .from('erp_products')
        .select('*')
        .eq('company_id', companyId)
        .eq('sku', sku)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          return null
        }
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch product by SKU',
          { originalError: error }
        )
      }

      return data as Product
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching product by SKU',
        { originalError: error }
      )
    }
  }

  /**
   * Get product by barcode
   */
  async getProductByBarcode(companyId: string, barcode: string): Promise<Product | null> {
    try {
      const { data, error } = await this.supabase
        .from('erp_products')
        .select('*')
        .eq('company_id', companyId)
        .eq('barcode', barcode)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          return null
        }
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch product by barcode',
          { originalError: error }
        )
      }

      return data as Product
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching product by barcode',
        { originalError: error }
      )
    }
  }

  /**
   * Upload product images
   */
  async uploadProductImages(
    productId: string,
    files: File[]
  ): Promise<string[]> {
    try {
      const uploadedUrls: string[] = []

      for (const file of files) {
        const fileExt = file.name.split('.').pop()
        const fileName = `${productId}/${Date.now()}.${fileExt}`
        const filePath = `products/${fileName}`

        const { error: uploadError } = await this.supabase.storage
          .from('product-images')
          .upload(filePath, file)

        if (uploadError) {
          throw new ApiError(
            ErrorCode.INTERNAL_ERROR,
            'Failed to upload product image',
            { originalError: uploadError }
          )
        }

        const { data: { publicUrl } } = this.supabase.storage
          .from('product-images')
          .getPublicUrl(filePath)

        uploadedUrls.push(publicUrl)
      }

      // Update product with new images
      const product = await this.getById(productId)
      if (product) {
        const existingImages = product.images || []
        await this.updateProduct(productId, {
          images: [...existingImages, ...uploadedUrls],
        })
      }

      return uploadedUrls
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error uploading product images',
        { originalError: error }
      )
    }
  }

  /**
   * Bulk import products
   */
  async bulkImportProducts(
    companyId: string,
    products: Array<Omit<ProductInsert, 'id' | 'company_id' | 'created_at' | 'updated_at'>>
  ): Promise<{ success: Product[]; errors: Array<{ row: number; error: string }> }> {
    const success: Product[] = []
    const errors: Array<{ row: number; error: string }> = []

    for (let i = 0; i < products.length; i++) {
      try {
        const product = await this.createProduct({
          ...products[i],
          company_id: companyId,
        })
        success.push(product)
      } catch (error) {
        errors.push({
          row: i + 1,
          error: error instanceof ApiError ? error.message : 'Unknown error',
        })
      }
    }

    return { success, errors }
  }

  /**
   * Get product inventory across all warehouses
   */
  async getProductInventory(productId: string): Promise<Array<{
    warehouse_id: string
    warehouse_name: string
    quantity: number
    reserved_quantity: number
    available_quantity: number
  }>> {
    try {
      const { data, error } = await this.supabase
        .from('current_inventory')
        .select(`
          warehouse_id,
          quantity,
          reserved_quantity,
          available_quantity,
          warehouse:warehouses(name)
        `)
        .eq('product_id', productId)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch product inventory',
          { originalError: error }
        )
      }

      return (data || []).map((item: any) => ({
        warehouse_id: item.warehouse_id,
        warehouse_name: item.warehouse?.name || 'Unknown',
        quantity: item.quantity,
        reserved_quantity: item.reserved_quantity,
        available_quantity: item.available_quantity,
      }))
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching product inventory',
        { originalError: error }
      )
    }
  }
}
