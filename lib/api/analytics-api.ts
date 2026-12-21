/**
 * Analytics API.
 *
 * This module previously returned hard-coded demo rows and "saved" records
 * without persisting them. There are no backing tables for it yet, so reads
 * return empty results (with a console warning) and writes throw
 * NotImplementedError instead of pretending to succeed.
 */
import { NotImplementedError } from '@/lib/utils/errors'
import { createClient } from '@/lib/supabase'


export interface AnalyticsFilters {
  dateRange?: string
  limit?: number
  offset?: number
  status?: string
  type?: string
}

export interface DashboardData {
  totalRevenue: number
  revenueGrowth: number
  activeUsers: number
  userGrowth: number
  dataProcessed: number
  processingSpeed: number
  activeReports: number
  scheduledReports: number
}

export interface Report {
  id: string
  name: string
  description: string
  type: string
  category: string
  status: string
  lastRun?: string
  createdAt: string
  updatedAt: string
}

export interface Dashboard {
  id: string
  name: string
  description: string
  widgetCount: number
  status: string
  createdAt: string
  updatedAt: string
}

export interface KPI {
  id: string
  name: string
  value: string
  target: string
  trend: string
  change: number
  unit: string
  createdAt: string
  updatedAt: string
}

export interface Alert {
  id: string
  title: string
  description: string
  message: string
  type: string
  severity: string
  condition: string
  status: string
  lastTriggered?: string
  createdAt: string
  updatedAt: string
}

export interface Schedule {
  id: string
  name: string
  description: string
  reportName: string
  frequency: string
  recipientCount: number
  status: string
  nextRun?: string
  createdAt: string
  updatedAt: string
}

const warnedNotImplemented = new Set<string>()
function warnNotImplemented(module: string, method: string): void {
  const key = `${module}.${method}`
  if (warnedNotImplemented.has(key)) return
  warnedNotImplemented.add(key)
  console.warn(`${module}: ${method} has no data source yet; returning no rows`)
}

export class AnalyticsApi {
  /**
   * Summary figures for the signed-in seller over the last `dateRange` days, from the
   * same data as the rest of the console: ERP sales invoices (credit notes carry
   * negative totals, so they net off) plus delivered DukaaOn app orders that were not
   * invoiced in the ERP. Works the same for sellers with no app orders.
   *
   * Field mapping (the type predates this data source): activeUsers = customers with a
   * bill or order in the period, dataProcessed = number of bills and orders,
   * processingSpeed = average value per bill.
   */
  static async getDashboardData(filters: AnalyticsFilters = {}): Promise<DashboardData> {
    const supabase = createClient()
    const { data: auth } = await supabase.auth.getUser()
    const sellerId = auth.user?.id
    if (!sellerId) throw new Error('Sign in to view analytics')

    const days = Math.max(1, Number(filters.dateRange) || 30)
    const now = Date.now()
    const from = new Date(now - days * 86400000)
    const prevFrom = new Date(now - 2 * days * 86400000)

    const [{ data: invoices, error: invError }, { data: orders, error: ordError }] = await Promise.all([
      supabase
        .from('invoices')
        .select('invoice_date, total_amount, customer_id, source_order_id, reverses_invoice_id')
        .eq('seller_id', sellerId)
        .eq('invoice_type', 'sales')
        .not('status', 'in', '(draft,cancelled)')
        .gte('invoice_date', prevFrom.toISOString().slice(0, 10)),
      supabase
        .from('orders')
        .select('id, status, total_amount, created_at, actual_delivery_date, updated_at, user_id, retailer_id')
        .eq('seller_id', sellerId)
        .gte('created_at', prevFrom.toISOString()),
    ])
    if (invError) throw invError
    if (ordError) throw ordError

    const invoiced = new Set((invoices || []).map((i: any) => i.source_order_id).filter(Boolean))
    type Sale = { at: Date; amount: number; customer: string | null; isBill: boolean }
    const sales: Sale[] = [
      ...(invoices || []).map((i: any) => ({
        at: new Date(i.invoice_date),
        amount: Number(i.total_amount) || 0,
        customer: i.customer_id || null,
        isBill: !i.reverses_invoice_id,
      })),
      ...(orders || [])
        .filter((o: any) => o.status === 'delivered' && !invoiced.has(o.id))
        .map((o: any) => ({
          at: new Date(o.actual_delivery_date || o.updated_at || o.created_at),
          amount: Number(o.total_amount) || 0,
          customer: o.user_id || o.retailer_id || null,
          isBill: true,
        })),
    ]
    const inRange = (s: Sale, a: Date, b?: Date) => s.at >= a && (!b || s.at < b)
    const current = sales.filter((x) => inRange(x, from))
    const previous = sales.filter((x) => inRange(x, prevFrom, from))
    const revenue = (list: Sale[]) => list.reduce((sum, x) => sum + x.amount, 0)
    const customers = (list: Sale[]) => new Set(list.map((x) => x.customer).filter(Boolean)).size
    const growth = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : 0)
    const bills = current.filter((x) => x.isBill).length
    const totalRevenue = revenue(current)

    return {
      totalRevenue,
      revenueGrowth: growth(totalRevenue, revenue(previous)),
      activeUsers: customers(current),
      userGrowth: growth(customers(current), customers(previous)),
      dataProcessed: bills,
      processingSpeed: bills > 0 ? Math.round(totalRevenue / bills) : 0,
      activeReports: 0,
      scheduledReports: 0,
    }
  }

  static async getReports(filters: AnalyticsFilters = {}): Promise<{ data: Report[], count: number }> {
    void filters
    warnNotImplemented('Analytics', 'getReports')
    return { data: [], count: 0 }
  }

  static async getDashboards(filters: AnalyticsFilters = {}): Promise<{ data: Dashboard[], count: number }> {
    void filters
    warnNotImplemented('Analytics', 'getDashboards')
    return { data: [], count: 0 }
  }

  static async getKPIs(filters: AnalyticsFilters = {}): Promise<{ data: KPI[], count: number }> {
    void filters
    warnNotImplemented('Analytics', 'getKPIs')
    return { data: [], count: 0 }
  }

  static async getAlerts(filters: AnalyticsFilters = {}): Promise<{ data: Alert[], count: number }> {
    void filters
    warnNotImplemented('Analytics', 'getAlerts')
    return { data: [], count: 0 }
  }

  static async getSchedules(filters: AnalyticsFilters = {}): Promise<{ data: Schedule[], count: number }> {
    void filters
    warnNotImplemented('Analytics', 'getSchedules')
    return { data: [], count: 0 }
  }

  static async createReport(reportData: Partial<Report>): Promise<Report> {
    void reportData
    throw new NotImplementedError('Analytics: createReport is not implemented (nothing is saved)')
  }

  static async createDashboard(dashboardData: Partial<Dashboard>): Promise<Dashboard> {
    void dashboardData
    throw new NotImplementedError('Analytics: createDashboard is not implemented (nothing is saved)')
  }

  static async createKPI(kpiData: Partial<KPI>): Promise<KPI> {
    void kpiData
    throw new NotImplementedError('Analytics: createKPI is not implemented (nothing is saved)')
  }

  static async createAlert(alertData: Partial<Alert>): Promise<Alert> {
    void alertData
    throw new NotImplementedError('Analytics: createAlert is not implemented (nothing is saved)')
  }
}