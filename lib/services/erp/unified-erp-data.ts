// @ts-nocheck
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
/**
 * Unified ERP Data Service
 * 
 * This service provides ERP functionality using the existing working database tables:
 * - products (instead of erp_products)
 * - orders (instead of sales_orders)
 * - profiles (instead of customers)
 * - invoices (existing invoices table)
 * - delivery_orders (for logistics)
 * 
 * This eliminates the dual-table problem and ensures the ERP uses real data.
 */

import { createClient } from '@/lib/supabase'

const supabase = createClient()

export interface UnifiedDashboardStats {
    totalRevenue: number
    totalOrders: number
    totalProducts: number
    totalCustomers: number
    lowStockProducts: number
    pendingInvoices: number
    revenueGrowth: number
    ordersGrowth: number
    pendingDeliveries: number
    activeProducts: number
}

export interface UnifiedRecentActivity {
    id: string
    type: 'order' | 'invoice' | 'payment' | 'inventory' | 'delivery'
    title: string
    description: string
    timestamp: string
    status: 'success' | 'warning' | 'error' | 'info'
    amount?: number
    reference?: string
}

export interface UnifiedProduct {
    id: string
    name: string
    description?: string
    category?: string
    subcategory?: string
    brand?: string
    price: number
    unit: string
    stock_available: number
    min_quantity: number
    image_url?: string
    barcode?: string
    status: 'active' | 'inactive'
    created_at: string
    updated_at: string
    seller_id: string
}

export interface UnifiedOrder {
    id: string
    order_number: string
    retailer_id: string
    retailer_name?: string
    total_amount: number
    status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled'
    payment_status?: 'pending' | 'paid' | 'failed'
    items?: any[]
    created_at: string
    updated_at: string
}

export interface UnifiedCustomer {
    id: string
    phone_number: string
    email?: string
    business_name?: string
    owner_name?: string
    role: string
    status?: string
    address?: any
    created_at?: string
}

// Internal types for database rows (to fix TypeScript errors)
interface OrderRow {
    id: string
    order_number: string
    retailer_id: string
    seller_id: string
    total_amount: number
    status: string
    payment_status?: string
    items?: any[]
    created_at: string
    updated_at: string
}

interface ProductRow {
    id: string
    name: string
    description?: string
    category?: string
    subcategory?: string
    brand?: string
    price: number
    unit: string
    stock_available: number
    min_quantity: number
    image_url?: string
    barcode?: string
    status: string
    created_at: string
    updated_at: string
    seller_id: string
}

interface ProfileRow {
    id: string
    phone_number: string
    email?: string
    business_name?: string
    business_details?: any
    role: string
    status?: string
    location_address?: string
    created_at?: string
}

interface InvoiceRow {
    id: string
    total_amount: number
    status: string
    created_at: string
}

interface DeliveryRow {
    id: string
    delivery_status: string
    amount_to_collect?: number
    created_at: string
}

interface SellerDetailsRow {
    business_name: string
    owner_name: string
    gst_number?: string
}

export class UnifiedERPDataService {

    /**
     * Get dashboard statistics using real data from existing tables
     */
    static async getDashboardStats(sellerId: string): Promise<UnifiedDashboardStats> {
        try {
            // Fetch core data - these tables should always exist
            const [ordersResult, productsResult, customersResult] = await Promise.all([
                // Orders - use the 'orders' table with seller_id
                supabase
                    .from('orders')
                    .select('id, total_amount, status, payment_status, created_at')
                    .eq('seller_id', sellerId),

                // Products - use the 'products' table with seller_id
                supabase
                    .from('products')
                    .select('id, stock_available, min_quantity, status')
                    .eq('seller_id', sellerId),

                // Customers - count profiles that have placed orders with this seller
                supabase
                    .from('orders')
                    .select('retailer_id')
                    .eq('seller_id', sellerId),
            ])

            // Fetch optional tables - these might not exist, so handle errors gracefully
            let invoices: InvoiceRow[] = []
            let deliveries: DeliveryRow[] = []

            try {
                const invoicesResult = await supabase
                    .from('invoices')
                    .select('id, total_amount, status, created_at')
                    .eq('seller_id', sellerId)
                invoices = (invoicesResult.data || []) as unknown as InvoiceRow[]
            } catch (e) {
                console.log('Invoices table query failed (optional):', e)
            }

            try {
                const deliveriesResult = await supabase
                    .from('delivery_orders')
                    .select('id, delivery_status, amount_to_collect, created_at')
                    .eq('seller_id', sellerId)
                deliveries = (deliveriesResult.data || []) as unknown as DeliveryRow[]
            } catch (e) {
                console.log('Delivery orders table query failed (optional):', e)
            }

            // Cast results to proper types
            const orders = (ordersResult.data || []) as unknown as OrderRow[]
            const products = (productsResult.data || []) as unknown as ProductRow[]
            const customerOrders = (customersResult.data || []) as unknown as { retailer_id: string }[]

            // Calculate unique customers
            const uniqueCustomers = new Set(customerOrders.map(o => o.retailer_id))

            // Calculate total revenue from orders
            const totalRevenue = orders.reduce((sum, order) => sum + (order.total_amount || 0), 0)

            // Calculate active products
            const activeProducts = products.filter(p => p.status === 'active' || p.status === 'available').length

            // Calculate low stock products
            const lowStockProducts = products.filter(p => {
                const minStock = p.min_quantity || 10
                return (p.stock_available || 0) <= minStock
            }).length

            // Calculate pending invoices
            const pendingInvoices = invoices.filter(inv =>
                inv.status === 'pending' || inv.status === 'draft' || inv.status === 'sent'
            ).length

            // Calculate pending deliveries
            const pendingDeliveries = deliveries.filter(d =>
                d.delivery_status === 'pending' || d.delivery_status === 'in_transit'
            ).length

            // Calculate growth (comparing last 30 days vs previous 30 days)
            const thirtyDaysAgo = new Date()
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
            const sixtyDaysAgo = new Date()
            sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60)

            const recentOrders = orders.filter(o => new Date(o.created_at) > thirtyDaysAgo)
            const previousOrders = orders.filter(o =>
                new Date(o.created_at) > sixtyDaysAgo && new Date(o.created_at) <= thirtyDaysAgo
            )

            const recentRevenue = recentOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0)
            const previousRevenue = previousOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0)

            const revenueGrowth = previousRevenue > 0
                ? ((recentRevenue - previousRevenue) / previousRevenue) * 100
                : (recentRevenue > 0 ? 100 : 0)

            const ordersGrowth = previousOrders.length > 0
                ? ((recentOrders.length - previousOrders.length) / previousOrders.length) * 100
                : (recentOrders.length > 0 ? 100 : 0)

            return {
                totalRevenue,
                totalOrders: orders.length,
                totalProducts: products.length,
                totalCustomers: uniqueCustomers.size,
                lowStockProducts,
                pendingInvoices,
                revenueGrowth,
                ordersGrowth,
                pendingDeliveries,
                activeProducts
            }
        } catch (error) {
            console.error('Error fetching dashboard stats:', error)
            return {
                totalRevenue: 0,
                totalOrders: 0,
                totalProducts: 0,
                totalCustomers: 0,
                lowStockProducts: 0,
                pendingInvoices: 0,
                revenueGrowth: 0,
                ordersGrowth: 0,
                pendingDeliveries: 0,
                activeProducts: 0
            }
        }
    }

    /**
     * Get recent activities for the dashboard
     */
    static async getRecentActivities(sellerId: string, limit = 10): Promise<UnifiedRecentActivity[]> {
        try {
            const activities: UnifiedRecentActivity[] = []

            // Fetch recent orders
            const { data: ordersData } = await supabase
                .from('orders')
                .select('id, order_number, total_amount, status, created_at')
                .eq('seller_id', sellerId)
                .order('created_at', { ascending: false })
                .limit(5)

            const orders = (ordersData || []) as unknown as OrderRow[]
            orders.forEach(order => {
                activities.push({
                    id: order.id,
                    type: 'order',
                    title: `Order ${order.order_number}`,
                    description: `Order ${order.status}`,
                    timestamp: order.created_at,
                    status: order.status === 'delivered' ? 'success' :
                        order.status === 'cancelled' ? 'error' : 'info',
                    amount: order.total_amount,
                    reference: order.order_number
                })
            })

            // Fetch recent deliveries (optional)
            try {
                const { data: deliveriesData } = await supabase
                    .from('delivery_orders')
                    .select('id, delivery_status, amount_to_collect, created_at')
                    .eq('seller_id', sellerId)
                    .order('created_at', { ascending: false })
                    .limit(3)

                const deliveries = (deliveriesData || []) as unknown as DeliveryRow[]
                deliveries.forEach(delivery => {
                    activities.push({
                        id: delivery.id,
                        type: 'delivery',
                        title: 'Delivery Update',
                        description: `Delivery ${delivery.delivery_status}`,
                        timestamp: delivery.created_at,
                        status: delivery.delivery_status === 'delivered' ? 'success' :
                            delivery.delivery_status === 'cancelled' ? 'error' :
                                delivery.delivery_status === 'in_transit' ? 'warning' : 'info',
                        amount: delivery.amount_to_collect || undefined
                    })
                })
            } catch (e) {
                // Delivery orders table might not exist
            }

            // Sort by timestamp and limit
            return activities
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                .slice(0, limit)

        } catch (error) {
            console.error('Error fetching recent activities:', error)
            return []
        }
    }

    /**
     * Get products for ERP inventory
     */
    static async getProducts(
        sellerId: string,
        options?: {
            search?: string
            category?: string
            status?: string
            limit?: number
            offset?: number
        }
    ): Promise<{ products: UnifiedProduct[], total: number }> {
        try {
            let query = supabase
                .from('products')
                .select('*', { count: 'exact' })
                .eq('seller_id', sellerId)

            if (options?.search) {
                query = query.or(`name.ilike.%${sanitizePostgRestFilterValue(options.search)}%,category.ilike.%${sanitizePostgRestFilterValue(options.search)}%,brand.ilike.%${sanitizePostgRestFilterValue(options.search)}%`)
            }

            if (options?.category) {
                query = query.eq('category', options.category)
            }

            if (options?.status && options.status !== 'all') {
                query = query.eq('status', options.status)
            }

            const limit = options?.limit || 50
            const offset = options?.offset || 0

            const { data, error, count } = await query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1)

            if (error) throw error

            return {
                products: (data || []).map(p => ({
                    id: p.id,
                    name: p.name,
                    description: p.description || undefined,
                    category: p.category || undefined,
                    subcategory: p.subcategory || undefined,
                    brand: p.brand || undefined,
                    price: p.price,
                    unit: p.unit,
                    stock_available: p.stock_available || 0,
                    min_quantity: p.min_quantity || 0,
                    image_url: p.image_url || undefined,
                    barcode: p.barcode || undefined,
                    status: p.status || 'active',
                    created_at: p.created_at,
                    updated_at: p.updated_at,
                    seller_id: p.seller_id
                })),
                total: count || 0
            }
        } catch (error) {
            console.error('Error fetching products:', error)
            return { products: [], total: 0 }
        }
    }

    /**
     * Get orders for ERP sales
     */
    static async getOrders(
        sellerId: string,
        options?: {
            search?: string
            status?: string
            limit?: number
            offset?: number
        }
    ): Promise<{ orders: UnifiedOrder[], total: number }> {
        try {
            let query = supabase
                .from('orders')
                .select('*', { count: 'exact' })
                .eq('seller_id', sellerId)

            if (options?.search) {
                query = query.or(`order_number.ilike.%${sanitizePostgRestFilterValue(options.search)}%`)
            }

            if (options?.status && options.status !== 'all') {
                query = query.eq('status', options.status)
            }

            const limit = options?.limit || 50
            const offset = options?.offset || 0

            const { data, error, count } = await query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1)

            if (error) throw error

            return {
                orders: (data || []).map(o => ({
                    id: o.id,
                    order_number: o.order_number,
                    retailer_id: o.retailer_id,
                    total_amount: o.total_amount,
                    status: o.status,
                    payment_status: o.payment_status,
                    items: o.items,
                    created_at: o.created_at,
                    updated_at: o.updated_at
                })),
                total: count || 0
            }
        } catch (error) {
            console.error('Error fetching orders:', error)
            return { orders: [], total: 0 }
        }
    }

    /**
     * Get customers (retailers who ordered from this seller)
     */
    static async getCustomers(
        sellerId: string,
        options?: {
            search?: string
            limit?: number
            offset?: number
        }
    ): Promise<{ customers: UnifiedCustomer[], total: number }> {
        try {
            // First get unique retailer IDs from orders
            const { data: orderData } = await supabase
                .from('orders')
                .select('retailer_id')
                .eq('seller_id', sellerId)

            const uniqueRetailerIds = [...new Set(orderData?.map(o => o.retailer_id) || [])]

            if (uniqueRetailerIds.length === 0) {
                return { customers: [], total: 0 }
            }

            // Then fetch their profiles
            let query = supabase
                .from('profiles')
                .select('*', { count: 'exact' })
                .in('id', uniqueRetailerIds)

            if (options?.search) {
                query = query.or(`phone_number.ilike.%${sanitizePostgRestFilterValue(options.search)}%,business_name.ilike.%${sanitizePostgRestFilterValue(options.search)}%,email.ilike.%${sanitizePostgRestFilterValue(options.search)}%`)
            }

            const limit = options?.limit || 50
            const offset = options?.offset || 0

            const { data, error, count } = await query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1)

            if (error) throw error

            return {
                customers: (data || []).map(p => ({
                    id: p.id,
                    phone_number: p.phone_number,
                    email: p.email || undefined,
                    business_name: p.business_name || p.business_details?.shopName,
                    owner_name: p.business_details?.ownerName,
                    role: p.role,
                    status: p.status,
                    address: p.business_details?.address,
                    created_at: p.created_at
                })),
                total: count || 0
            }
        } catch (error) {
            console.error('Error fetching customers:', error)
            return { customers: [], total: 0 }
        }
    }

    /**
     * Get seller's business info for ERP header
     */
    static async getBusinessInfo(sellerId: string): Promise<{
        businessName: string
        ownerName?: string
        gstNumber?: string
        email?: string
        phone?: string
    } | null> {
        try {
            // First try seller_details table
            const { data: sellerDetails } = await supabase
                .from('seller_details')
                .select('business_name, owner_name, gst_number')
                .eq('user_id', sellerId)
                .single()

            if (sellerDetails) {
                return {
                    businessName: sellerDetails.business_name,
                    ownerName: sellerDetails.owner_name,
                    gstNumber: sellerDetails.gst_number || undefined
                }
            }

            // Fallback to profiles table
            const { data: profile } = await supabase
                .from('profiles')
                .select('business_name, business_details, phone_number, email')
                .eq('id', sellerId)
                .single()

            if (profile) {
                return {
                    businessName: profile.business_name || profile.business_details?.shopName || 'My Business',
                    ownerName: profile.business_details?.ownerName,
                    email: profile.email || undefined,
                    phone: profile.phone_number
                }
            }

            return null
        } catch (error) {
            console.error('Error fetching business info:', error)
            return null
        }
    }

    /**
     * Get inventory summary for quick view
     */
    static async getInventorySummary(sellerId: string): Promise<{
        totalProducts: number
        activeProducts: number
        lowStockProducts: number
        outOfStockProducts: number
        totalValue: number
    }> {
        try {
            const { data: products } = await supabase
                .from('products')
                .select('id, price, stock_available, min_quantity, status')
                .eq('seller_id', sellerId)

            if (!products) {
                return {
                    totalProducts: 0,
                    activeProducts: 0,
                    lowStockProducts: 0,
                    outOfStockProducts: 0,
                    totalValue: 0
                }
            }

            const activeProducts = products.filter(p =>
                p.status === 'active' || p.status === 'available'
            )

            const lowStockProducts = products.filter(p => {
                const minStock = p.min_quantity || 10
                return (p.stock_available || 0) > 0 && (p.stock_available || 0) <= minStock
            })

            const outOfStockProducts = products.filter(p =>
                (p.stock_available || 0) === 0
            )

            const totalValue = products.reduce((sum, p) =>
                sum + ((p.price || 0) * (p.stock_available || 0)), 0
            )

            return {
                totalProducts: products.length,
                activeProducts: activeProducts.length,
                lowStockProducts: lowStockProducts.length,
                outOfStockProducts: outOfStockProducts.length,
                totalValue
            }
        } catch (error) {
            console.error('Error fetching inventory summary:', error)
            return {
                totalProducts: 0,
                activeProducts: 0,
                lowStockProducts: 0,
                outOfStockProducts: 0,
                totalValue: 0
            }
        }
    }

    /**
     * Get sales summary for quick view
     */
    static async getSalesSummary(sellerId: string): Promise<{
        todayOrders: number
        todayRevenue: number
        weekOrders: number
        weekRevenue: number
        monthOrders: number
        monthRevenue: number
        pendingOrders: number
        confirmedOrders: number
        shippedOrders: number
        deliveredOrders: number
    }> {
        try {
            const { data: orders } = await supabase
                .from('orders')
                .select('id, total_amount, status, created_at')
                .eq('seller_id', sellerId)

            if (!orders) {
                return {
                    todayOrders: 0,
                    todayRevenue: 0,
                    weekOrders: 0,
                    weekRevenue: 0,
                    monthOrders: 0,
                    monthRevenue: 0,
                    pendingOrders: 0,
                    confirmedOrders: 0,
                    shippedOrders: 0,
                    deliveredOrders: 0
                }
            }

            const now = new Date()
            const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate())
            const startOfWeek = new Date(now)
            startOfWeek.setDate(now.getDate() - now.getDay())
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

            const todayOrders = orders.filter(o => new Date(o.created_at) >= startOfDay)
            const weekOrders = orders.filter(o => new Date(o.created_at) >= startOfWeek)
            const monthOrders = orders.filter(o => new Date(o.created_at) >= startOfMonth)

            return {
                todayOrders: todayOrders.length,
                todayRevenue: todayOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0),
                weekOrders: weekOrders.length,
                weekRevenue: weekOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0),
                monthOrders: monthOrders.length,
                monthRevenue: monthOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0),
                pendingOrders: orders.filter(o => o.status === 'pending').length,
                confirmedOrders: orders.filter(o => o.status === 'confirmed').length,
                shippedOrders: orders.filter(o => o.status === 'shipped').length,
                deliveredOrders: orders.filter(o => o.status === 'delivered').length
            }
        } catch (error) {
            console.error('Error fetching sales summary:', error)
            return {
                todayOrders: 0,
                todayRevenue: 0,
                weekOrders: 0,
                weekRevenue: 0,
                monthOrders: 0,
                monthRevenue: 0,
                pendingOrders: 0,
                confirmedOrders: 0,
                shippedOrders: 0,
                deliveredOrders: 0
            }
        }
    }
}

// Export singleton instance
export const unifiedERPData = UnifiedERPDataService
