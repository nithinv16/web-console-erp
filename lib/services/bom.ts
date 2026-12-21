import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'
import { escapeOrValue } from '@/lib/utils/postgrest'

type BOMRow = Database['public']['Tables']['bill_of_materials']['Row']
type BOMInsert = Database['public']['Tables']['bill_of_materials']['Insert']
type BOMUpdate = Database['public']['Tables']['bill_of_materials']['Update']

export interface BOMItem {
  id: string
  company_id: string
  product_id: string
  component_product_id: string
  quantity_required: number
  unit_cost?: number
  waste_percentage: number
  is_optional: boolean
  notes?: string
  effective_date: string
  expiry_date?: string
  created_at: string
  updated_at: string
  // Joined data
  component?: {
    id: string
    sku: string
    name: string
    unit_of_measure: string
    cost_price: number
  }
  substitutes?: BOMSubstitute[]
}

export interface BOMSubstitute {
  id: string
  bom_item_id: string
  substitute_product_id: string
  priority: number
  notes?: string
  substitute_product?: {
    id: string
    sku: string
    name: string
    unit_of_measure: string
    cost_price: number
  }
}

export interface BOMVersion {
  version: number
  effective_date: string
  expiry_date?: string
  items: BOMItem[]
  total_cost: number
  is_active: boolean
}

export interface BOMWithDetails {
  product_id: string
  product: {
    id: string
    sku: string
    name: string
    unit_of_measure: string
    selling_price: number
  }
  items: BOMItem[]
  total_material_cost: number
  total_cost_with_waste: number
  versions: BOMVersion[]
  current_version?: BOMVersion
}

export interface BOMCostBreakdown {
  material_cost: number
  waste_cost: number
  total_cost: number
  items: Array<{
    component_id: string
    component_name: string
    quantity_required: number
    unit_cost: number
    waste_percentage: number
    line_cost: number
    waste_cost: number
    total_cost: number
  }>
}

export interface BOMFilters {
  company_id: string
  product_id?: string
  component_product_id?: string
  is_active?: boolean
  effective_date?: string
}

export interface MultiLevelBOM {
  product_id: string
  product_name: string
  level: number
  quantity_required: number
  unit_cost?: number
  total_cost: number
  children: MultiLevelBOM[]
}

/**
 * Service for managing Bill of Materials (BOM)
 * Handles BOM creation, versioning, costing, and multi-level BOM support
 */
export class BOMService extends BaseService<BOMRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'bill_of_materials')
  }

  /**
   * Get BOM items with filters
   */
  async getBOMItems(filters: BOMFilters): Promise<BOMItem[]> {
    try {
      let query = this.supabase
        .from('bill_of_materials')
        .select(`
          *,
          component:erp_products!bill_of_materials_component_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure,
            cost_price
          )
        `)
        .eq('company_id', filters.company_id)

      if (filters.product_id) {
        query = query.eq('product_id', filters.product_id)
      }

      if (filters.component_product_id) {
        query = query.eq('component_product_id', filters.component_product_id)
      }

      if (filters.effective_date) {
        query = query
          .lte('effective_date', filters.effective_date)
          .or(`expiry_date.is.null,expiry_date.gte.${escapeOrValue(filters.effective_date)}`)
      }

      query = query.order('effective_date', { ascending: false })

      const { data, error } = await query

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch BOM items', error as Record<string, any>)
      }

      return data as BOMItem[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get BOM items', error as Record<string, any>)
    }
  }

  /**
   * Get complete BOM for a product with all details
   */
  async getBOMByProduct(
    company_id: string,
    product_id: string,
    effective_date?: string
  ): Promise<BOMWithDetails | null> {
    try {
      // Get product details
      const { data: product, error: productError } = await this.supabase
        .from('erp_products')
        .select('id, sku, name, unit_of_measure, selling_price')
        .eq('id', product_id)
        .eq('company_id', company_id)
        .single()

      if (productError || !product) {
        return null
      }

      // Get BOM items
      const items = await this.getBOMItems({
        company_id,
        product_id,
        effective_date: effective_date || new Date().toISOString().split('T')[0],
      })

      if (items.length === 0) {
        return null
      }

      // Calculate costs
      const costBreakdown = this.calculateBOMCost(items)

      // Get versions
      const versions = await this.getBOMVersions(company_id, product_id)

      return {
        product_id,
        product,
        items,
        total_material_cost: costBreakdown.material_cost,
        total_cost_with_waste: costBreakdown.total_cost,
        versions,
        current_version: versions.find((v) => v.is_active),
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get BOM', error as Record<string, any>)
    }
  }

  /**
   * Create BOM items for a product
   */
  async createBOM(
    company_id: string,
    product_id: string,
    items: Array<{
      component_product_id: string
      quantity_required: number
      unit_cost?: number
      waste_percentage?: number
      is_optional?: boolean
      notes?: string
    }>,
    effective_date?: string
  ): Promise<BOMItem[]> {
    try {
      // Validate product exists
      const { data: product, error: productError } = await this.supabase
        .from('erp_products')
        .select('id')
        .eq('id', product_id)
        .eq('company_id', company_id)
        .single()

      if (productError || !product) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Product not found')
      }

      // Validate components exist
      const componentIds = items.map((item) => item.component_product_id)
      const { data: components, error: componentsError } = await this.supabase
        .from('erp_products')
        .select('id')
        .in('id', componentIds)
        .eq('company_id', company_id)

      if (componentsError || !components || components.length !== componentIds.length) {
        throw new ApiError(ErrorCode.VALIDATION_ERROR, 'One or more components not found', componentsError as Record<string, any>)
      }

      // Check for circular dependencies
      for (const item of items) {
        if (item.component_product_id === product_id) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Cannot add product as its own component (circular dependency)'
          )
        }
      }

      const effectiveDate = effective_date || new Date().toISOString().split('T')[0]

      // Expire existing BOM items for this product
      await this.expireBOMVersion(company_id, product_id, effectiveDate)

      // Create new BOM items
      const bomItems: BOMInsert[] = items.map((item) => ({
        company_id,
        product_id,
        component_product_id: item.component_product_id,
        quantity_required: item.quantity_required,
        unit_cost: item.unit_cost,
        waste_percentage: item.waste_percentage || 0,
        is_optional: item.is_optional || false,
        notes: item.notes,
        effective_date: effectiveDate,
      }))

      const { data, error } = await this.supabase
        .from('bill_of_materials')
        .insert(bomItems)
        .select(`
          *,
          component:erp_products!bill_of_materials_component_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure,
            cost_price
          )
        `)

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create BOM', error as Record<string, any>)
      }

      return data as BOMItem[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to create BOM', error as Record<string, any>)
    }
  }

  /**
   * Update a BOM item
   */
  async updateBOMItem(
    id: string,
    company_id: string,
    updates: {
      quantity_required?: number
      unit_cost?: number
      waste_percentage?: number
      is_optional?: boolean
      notes?: string
    }
  ): Promise<BOMItem> {
    try {
      const { data, error } = await this.supabase
        .from('bill_of_materials')
        .update(updates)
        .eq('id', id)
        .eq('company_id', company_id)
        .select(`
          *,
          component:erp_products!bill_of_materials_component_product_id_fkey(
            id,
            sku,
            name,
            unit_of_measure,
            cost_price
          )
        `)
        .single()

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update BOM item', error as Record<string, any>)
      }

      if (!data) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'BOM item not found')
      }

      return data as BOMItem
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to update BOM item', error as Record<string, any>)
    }
  }

  /**
   * Delete a BOM item
   */
  async deleteBOMItem(id: string, company_id: string): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('bill_of_materials')
        .delete()
        .eq('id', id)
        .eq('company_id', company_id)

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to delete BOM item', error as Record<string, any>)
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to delete BOM item', error as Record<string, any>)
    }
  }

  /**
   * Calculate BOM cost with waste
   */
  calculateBOMCost(items: BOMItem[]): BOMCostBreakdown {
    let material_cost = 0
    let waste_cost = 0
    const itemCosts: BOMCostBreakdown['items'] = []

    for (const item of items) {
      const unit_cost = item.unit_cost || item.component?.cost_price || 0
      const line_cost = item.quantity_required * unit_cost
      const item_waste_cost = line_cost * (item.waste_percentage / 100)
      const total_item_cost = line_cost + item_waste_cost

      material_cost += line_cost
      waste_cost += item_waste_cost

      itemCosts.push({
        component_id: item.component_product_id,
        component_name: item.component?.name || 'Unknown',
        quantity_required: item.quantity_required,
        unit_cost,
        waste_percentage: item.waste_percentage,
        line_cost,
        waste_cost: item_waste_cost,
        total_cost: total_item_cost,
      })
    }

    return {
      material_cost,
      waste_cost,
      total_cost: material_cost + waste_cost,
      items: itemCosts,
    }
  }

  /**
   * Get BOM versions for a product
   */
  async getBOMVersions(company_id: string, product_id: string): Promise<BOMVersion[]> {
    try {
      const { data, error } = await this.supabase
        .from('bill_of_materials')
        .select('*')
        .eq('company_id', company_id)
        .eq('product_id', product_id)
        .order('effective_date', { ascending: false })

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch BOM versions', error as Record<string, any>)
      }

      // Group by effective_date to create versions
      const versionMap = new Map<string, BOMItem[]>()
      
      for (const item of data as BOMItem[]) {
        const key = item.effective_date
        if (!versionMap.has(key)) {
          versionMap.set(key, [])
        }
        versionMap.get(key)!.push(item)
      }

      const versions: BOMVersion[] = []
      let versionNumber = versionMap.size

      for (const [effective_date, items] of Array.from(versionMap.entries())) {
        const costBreakdown = this.calculateBOMCost(items)
        const expiry_date = items[0]?.expiry_date
        const is_active = !expiry_date || new Date(expiry_date) > new Date()

        versions.push({
          version: versionNumber--,
          effective_date,
          expiry_date,
          items,
          total_cost: costBreakdown.total_cost,
          is_active,
        })
      }

      return versions
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get BOM versions', error as Record<string, any>)
    }
  }

  /**
   * Expire a BOM version
   */
  async expireBOMVersion(
    company_id: string,
    product_id: string,
    expiry_date: string
  ): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('bill_of_materials')
        .update({ expiry_date })
        .eq('company_id', company_id)
        .eq('product_id', product_id)
        .is('expiry_date', null)

      if (error) {
        throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to expire BOM version', error as Record<string, any>)
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to expire BOM version', error as Record<string, any>)
    }
  }

  /**
   * Get multi-level BOM (exploded BOM)
   * Recursively expands all components to show complete material requirements
   */
  async getMultiLevelBOM(
    company_id: string,
    product_id: string,
    quantity: number = 1,
    level: number = 0,
    visited: Set<string> = new Set()
  ): Promise<MultiLevelBOM> {
    try {
      // Prevent infinite loops from circular dependencies
      if (visited.has(product_id)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Circular dependency detected in BOM'
        )
      }

      visited.add(product_id)

      // Get product details
      const { data: product, error: productError } = await this.supabase
        .from('erp_products')
        .select('id, name, cost_price')
        .eq('id', product_id)
        .eq('company_id', company_id)
        .single()

      if (productError || !product) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Product not found', productError as Record<string, any>)
      }

      // Get BOM items for this product
      const items = await this.getBOMItems({
        company_id,
        product_id,
        effective_date: new Date().toISOString().split('T')[0],
      })

      const children: MultiLevelBOM[] = []

      // Recursively get BOM for each component
      for (const item of items) {
        const componentQuantity = item.quantity_required * quantity
        const componentCost = (item.unit_cost || item.component?.cost_price || 0) * componentQuantity

        // Check if this component has its own BOM
        const componentBOM = await this.getBOMItems({
          company_id,
          product_id: item.component_product_id,
          effective_date: new Date().toISOString().split('T')[0],
        })

        if (componentBOM.length > 0) {
          // Component has sub-components, recurse
          const childBOM = await this.getMultiLevelBOM(
            company_id,
            item.component_product_id,
            componentQuantity,
            level + 1,
            new Set(visited)
          )
          children.push(childBOM)
        } else {
          // Leaf node (raw material)
          children.push({
            product_id: item.component_product_id,
            product_name: item.component?.name || 'Unknown',
            level: level + 1,
            quantity_required: componentQuantity,
            unit_cost: item.unit_cost || item.component?.cost_price,
            total_cost: componentCost,
            children: [],
          })
        }
      }

      const total_cost = children.reduce((sum, child) => sum + child.total_cost, 0)

      return {
        product_id,
        product_name: product.name,
        level,
        quantity_required: quantity,
        unit_cost: product.cost_price,
        total_cost,
        children,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get multi-level BOM', error as Record<string, any>)
    }
  }

  /**
   * Get flattened BOM (all materials required at all levels)
   */
  async getFlattenedBOM(
    company_id: string,
    product_id: string,
    quantity: number = 1
  ): Promise<Array<{
    product_id: string
    product_name: string
    total_quantity: number
    unit_cost: number
    total_cost: number
  }>> {
    try {
      const multiLevelBOM = await this.getMultiLevelBOM(company_id, product_id, quantity)

      // Flatten the tree and aggregate quantities
      const materialMap = new Map<string, {
        product_name: string
        total_quantity: number
        unit_cost: number
      }>()

      const flatten = (node: MultiLevelBOM) => {
        if (node.children.length === 0) {
          // Leaf node - this is a raw material
          const existing = materialMap.get(node.product_id)
          if (existing) {
            existing.total_quantity += node.quantity_required
          } else {
            materialMap.set(node.product_id, {
              product_name: node.product_name,
              total_quantity: node.quantity_required,
              unit_cost: node.unit_cost || 0,
            })
          }
        } else {
          // Intermediate node - recurse to children
          for (const child of node.children) {
            flatten(child)
          }
        }
      }

      flatten(multiLevelBOM)

      // Convert map to array
      return Array.from(materialMap.entries()).map(([product_id, data]) => ({
        product_id,
        product_name: data.product_name,
        total_quantity: data.total_quantity,
        unit_cost: data.unit_cost,
        total_cost: data.total_quantity * data.unit_cost,
      }))
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to get flattened BOM', error as Record<string, any>)
    }
  }

  /**
   * Copy BOM from one product to another
   */
  async copyBOM(
    company_id: string,
    source_product_id: string,
    target_product_id: string,
    effective_date?: string
  ): Promise<BOMItem[]> {
    try {
      // Get source BOM
      const sourceBOM = await this.getBOMItems({
        company_id,
        product_id: source_product_id,
        effective_date: effective_date || new Date().toISOString().split('T')[0],
      })

      if (sourceBOM.length === 0) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Source BOM not found')
      }

      // Create new BOM for target product
      const items = sourceBOM.map((item) => ({
        component_product_id: item.component_product_id,
        quantity_required: item.quantity_required,
        unit_cost: item.unit_cost,
        waste_percentage: item.waste_percentage,
        is_optional: item.is_optional,
        notes: item.notes,
      }))

      return await this.createBOM(company_id, target_product_id, items, effective_date)
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to copy BOM', error as Record<string, any>)
    }
  }

  /**
   * Validate BOM for production
   * Checks if all required materials are available
   */
  async validateBOMForProduction(
    company_id: string,
    product_id: string,
    quantity: number,
    warehouse_id: string
  ): Promise<{
    is_valid: boolean
    missing_materials: Array<{
      product_id: string
      product_name: string
      required_quantity: number
      available_quantity: number
      shortage: number
    }>
  }> {
    try {
      // Get flattened BOM
      const materials = await this.getFlattenedBOM(company_id, product_id, quantity)

      // Check inventory for each material
      const missing_materials: Array<{
        product_id: string
        product_name: string
        required_quantity: number
        available_quantity: number
        shortage: number
      }> = []

      for (const material of materials) {
        const { data: inventory } = await this.supabase
          .from('current_inventory')
          .select('available_quantity')
          .eq('company_id', company_id)
          .eq('product_id', material.product_id)
          .eq('warehouse_id', warehouse_id)
          .single()

        const available = inventory?.available_quantity || 0

        if (available < material.total_quantity) {
          missing_materials.push({
            product_id: material.product_id,
            product_name: material.product_name,
            required_quantity: material.total_quantity,
            available_quantity: available,
            shortage: material.total_quantity - available,
          })
        }
      }

      return {
        is_valid: missing_materials.length === 0,
        missing_materials,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to validate BOM', error as Record<string, any>)
    }
  }
}
