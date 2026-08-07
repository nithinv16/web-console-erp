// @ts-nocheck
/**
 * Integration Services Index
 * 
 * Unified access to all integration services that connect
 * ERP components with regular seller components
 */

export { ProductIntegrationService, type UnifiedProduct, type ProductSyncOptions } from './product-integration'
export { OrderIntegrationService, type UnifiedOrder } from './order-integration'
export { CustomerIntegrationService, type UnifiedCustomer } from './customer-integration'

import { createClient } from '@/lib/supabase'
import { Database } from '@/types/database'
import { ProductIntegrationService } from './product-integration'
import { OrderIntegrationService } from './order-integration'
import { CustomerIntegrationService } from './customer-integration'

/**
 * Unified Integration Service
 * Provides access to all integration services
 */
export class IntegrationService {
  private supabase = createClient()
  
  products = new ProductIntegrationService(this.supabase)
  orders = new OrderIntegrationService(this.supabase)
  customers = new CustomerIntegrationService(this.supabase)

  /**
   * Get company ID from seller ID
   */
  async getCompanyIdFromSeller(sellerId: string): Promise<string | null> {
    return this.products.getCompanyIdFromSeller(sellerId)
  }

  /**
   * Get seller ID from company ID
   */
  async getSellerIdFromCompany(companyId: string): Promise<string | null> {
    return this.products.getSellerIdFromCompany(companyId)
  }

  /**
   * Sync all data between ERP and seller for a given seller
   */
  async syncAllForSeller(sellerId: string, companyId: string): Promise<{
    products: number
    orders: number
    customers: number
  }> {
    const results = {
      products: 0,
      orders: 0,
      customers: 0
    }

    try {
      // Sync products
      const { products } = await this.products.getUnifiedProducts({ sellerId, companyId })
      for (const product of products) {
        if (product.source === 'erp' && !product.seller_product_id) {
          await this.products.syncERPToSeller(product.erp_product_id!, sellerId)
          results.products++
        } else if (product.source === 'seller' && !product.erp_product_id) {
          await this.products.syncSellerToERP(product.seller_product_id!, companyId)
          results.products++
        }
      }

      // Sync customers
      const { customers } = await this.customers.getUnifiedCustomers({ sellerId, companyId })
      for (const customer of customers) {
        if (customer.source === 'seller' && !customer.erp_customer_id) {
          await this.customers.syncSellerToERP(customer.profile_id!, companyId)
          results.customers++
        }
      }
    } catch (error) {
      console.error('Error syncing data:', error)
    }

    return results
  }
}

// Export singleton instance
export const integrationService = new IntegrationService()

