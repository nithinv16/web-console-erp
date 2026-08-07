/**
 * Sales Representative Analytics Service
 * Provides analytics and performance metrics for sales representatives
 */

import { database } from '../database/database';

export interface VisitStats {
  totalVisits: number;
  successfulVisits: number;
  averageVisitDuration: number;
  visitsByDay: { date: string; count: number }[];
}

export interface OrderStats {
  totalOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  ordersByDay: { date: string; count: number; amount: number }[];
}

export interface ConversionMetrics {
  conversionRate: number;
  ordersPerVisit: number;
  revenuePerVisit: number;
  topCustomers: { customerId: string; customerName: string; orderCount: number; totalAmount: number }[];
}

export interface PerformanceMetrics {
  visits: VisitStats;
  orders: OrderStats;
  conversion: ConversionMetrics;
}

class SalesRepAnalyticsService {
  /**
   * Get performance metrics for a date range
   */
  async getPerformanceMetrics(
    startDate: Date,
    endDate: Date
  ): Promise<PerformanceMetrics> {
    const db = await database.getDatabase();

    // Get visit stats
    const visitStats = await this.getVisitStats(db, startDate, endDate);
    
    // Get order stats
    const orderStats = await this.getOrderStats(db, startDate, endDate);
    
    // Calculate conversion metrics
    const conversionMetrics = await this.getConversionMetrics(
      db,
      startDate,
      endDate,
      visitStats.totalVisits,
      orderStats.totalOrders,
      orderStats.totalRevenue
    );

    return {
      visits: visitStats,
      orders: orderStats,
      conversion: conversionMetrics,
    };
  }

  /**
   * Get visit statistics
   */
  private async getVisitStats(
    db: any,
    startDate: Date,
    endDate: Date
  ): Promise<VisitStats> {
    // Total visits
    const totalVisitsResult = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM customer_visits 
       WHERE check_in_time >= ? AND check_in_time <= ?`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    // Successful visits (with orders)
    const successfulVisitsResult = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(DISTINCT cv.id) as count 
       FROM customer_visits cv
       INNER JOIN orders o ON o.customer_id = cv.customer_id 
         AND DATE(o.order_date) = DATE(cv.check_in_time)
       WHERE cv.check_in_time >= ? AND cv.check_in_time <= ?`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    // Average visit duration
    const avgDurationResult = await db.getFirstAsync<{ avg_duration: number }>(
      `SELECT AVG(
         CASE 
           WHEN check_out_time IS NOT NULL 
           THEN (julianday(check_out_time) - julianday(check_in_time)) * 24 * 60
           ELSE NULL
         END
       ) as avg_duration
       FROM customer_visits 
       WHERE check_in_time >= ? AND check_in_time <= ?`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    // Visits by day
    const visitsByDay = await db.getAllAsync<{ date: string; count: number }>(
      `SELECT DATE(check_in_time) as date, COUNT(*) as count
       FROM customer_visits
       WHERE check_in_time >= ? AND check_in_time <= ?
       GROUP BY DATE(check_in_time)
       ORDER BY date ASC`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    return {
      totalVisits: totalVisitsResult?.count || 0,
      successfulVisits: successfulVisitsResult?.count || 0,
      averageVisitDuration: avgDurationResult?.avg_duration || 0,
      visitsByDay,
    };
  }

  /**
   * Get order statistics
   */
  private async getOrderStats(
    db: any,
    startDate: Date,
    endDate: Date
  ): Promise<OrderStats> {
    // Total orders and revenue
    const orderSummary = await db.getFirstAsync<{ count: number; total: number }>(
      `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
       FROM orders
       WHERE order_date >= ? AND order_date <= ?`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    // Orders by day
    const ordersByDay = await db.getAllAsync<{ date: string; count: number; amount: number }>(
      `SELECT 
         DATE(order_date) as date,
         COUNT(*) as count,
         COALESCE(SUM(total_amount), 0) as amount
       FROM orders
       WHERE order_date >= ? AND order_date <= ?
       GROUP BY DATE(order_date)
       ORDER BY date ASC`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    const totalOrders = orderSummary?.count || 0;
    const totalRevenue = orderSummary?.total || 0;

    return {
      totalOrders,
      totalRevenue,
      averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0,
      ordersByDay,
    };
  }

  /**
   * Get conversion metrics
   */
  private async getConversionMetrics(
    db: any,
    startDate: Date,
    endDate: Date,
    totalVisits: number,
    totalOrders: number,
    totalRevenue: number
  ): Promise<ConversionMetrics> {
    // Top customers
    const topCustomers = await db.getAllAsync<{
      customerId: string;
      customerName: string;
      orderCount: number;
      totalAmount: number;
    }>(
      `SELECT 
         c.id as customerId,
         c.name as customerName,
         COUNT(o.id) as orderCount,
         COALESCE(SUM(o.total_amount), 0) as totalAmount
       FROM customers c
       INNER JOIN orders o ON o.customer_id = c.id
       WHERE o.order_date >= ? AND o.order_date <= ?
       GROUP BY c.id
       ORDER BY totalAmount DESC
       LIMIT 10`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    return {
      conversionRate: totalVisits > 0 ? (totalOrders / totalVisits) * 100 : 0,
      ordersPerVisit: totalVisits > 0 ? totalOrders / totalVisits : 0,
      revenuePerVisit: totalVisits > 0 ? totalRevenue / totalVisits : 0,
      topCustomers,
    };
  }

  /**
   * Get today's performance summary
   */
  async getTodayPerformance(): Promise<{
    visits: number;
    orders: number;
    revenue: number;
    conversionRate: number;
  }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayEnd = new Date(today);
    todayEnd.setHours(23, 59, 59, 999);

    const metrics = await this.getPerformanceMetrics(today, todayEnd);

    return {
      visits: metrics.visits.totalVisits,
      orders: metrics.orders.totalOrders,
      revenue: metrics.orders.totalRevenue,
      conversionRate: metrics.conversion.conversionRate,
    };
  }

  /**
   * Get week performance summary
   */
  async getWeekPerformance(): Promise<{
    visits: number;
    orders: number;
    revenue: number;
    conversionRate: number;
  }> {
    const today = new Date();
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - 7);
    weekStart.setHours(0, 0, 0, 0);

    const metrics = await this.getPerformanceMetrics(weekStart, today);

    return {
      visits: metrics.visits.totalVisits,
      orders: metrics.orders.totalOrders,
      revenue: metrics.orders.totalRevenue,
      conversionRate: metrics.conversion.conversionRate,
    };
  }

  /**
   * Get month performance summary
   */
  async getMonthPerformance(): Promise<{
    visits: number;
    orders: number;
    revenue: number;
    conversionRate: number;
  }> {
    const today = new Date();
    const monthStart = new Date(today);
    monthStart.setDate(today.getDate() - 30);
    monthStart.setHours(0, 0, 0, 0);

    const metrics = await this.getPerformanceMetrics(monthStart, today);

    return {
      visits: metrics.visits.totalVisits,
      orders: metrics.orders.totalOrders,
      revenue: metrics.orders.totalRevenue,
      conversionRate: metrics.conversion.conversionRate,
    };
  }

  /**
   * Get performance comparison (current vs previous period)
   */
  async getPerformanceComparison(
    currentStart: Date,
    currentEnd: Date
  ): Promise<{
    current: PerformanceMetrics;
    previous: PerformanceMetrics;
    changes: {
      visitsChange: number;
      ordersChange: number;
      revenueChange: number;
      conversionChange: number;
    };
  }> {
    const periodDays = Math.ceil(
      (currentEnd.getTime() - currentStart.getTime()) / (1000 * 60 * 60 * 24)
    );

    const previousStart = new Date(currentStart);
    previousStart.setDate(previousStart.getDate() - periodDays);
    const previousEnd = new Date(currentStart);

    const current = await this.getPerformanceMetrics(currentStart, currentEnd);
    const previous = await this.getPerformanceMetrics(previousStart, previousEnd);

    const calculateChange = (current: number, previous: number): number => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous) * 100;
    };

    return {
      current,
      previous,
      changes: {
        visitsChange: calculateChange(
          current.visits.totalVisits,
          previous.visits.totalVisits
        ),
        ordersChange: calculateChange(
          current.orders.totalOrders,
          previous.orders.totalOrders
        ),
        revenueChange: calculateChange(
          current.orders.totalRevenue,
          previous.orders.totalRevenue
        ),
        conversionChange: calculateChange(
          current.conversion.conversionRate,
          previous.conversion.conversionRate
        ),
      },
    };
  }
}

export const salesRepAnalyticsService = new SalesRepAnalyticsService();
