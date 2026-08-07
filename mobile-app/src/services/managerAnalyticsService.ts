/**
 * Manager Analytics Service
 * Provides team-wide analytics and performance metrics for managers
 */

import { database } from '../database/database';

export interface TeamMemberPerformance {
  salesRepId: string;
  salesRepName: string;
  visits: number;
  orders: number;
  revenue: number;
  conversionRate: number;
  averageOrderValue: number;
}

export interface TeamStats {
  totalVisits: number;
  totalOrders: number;
  totalRevenue: number;
  averageConversionRate: number;
  activeReps: number;
}

export interface PendingOrder {
  orderId: string;
  orderNumber: string;
  customerName: string;
  salesRepName: string;
  totalAmount: number;
  orderDate: string;
  status: string;
  daysOld: number;
}

export interface CollectionStatus {
  totalOutstanding: number;
  overdueAmount: number;
  dueToday: number;
  dueThisWeek: number;
  collectedToday: number;
  collectedThisWeek: number;
  collectionRate: number;
}

export interface ManagerDashboardData {
  teamStats: TeamStats;
  teamPerformance: TeamMemberPerformance[];
  pendingOrders: PendingOrder[];
  collectionStatus: CollectionStatus;
  topPerformers: TeamMemberPerformance[];
  lowPerformers: TeamMemberPerformance[];
}

class ManagerAnalyticsService {
  /**
   * Get complete manager dashboard data
   */
  async getDashboardData(
    startDate: Date,
    endDate: Date
  ): Promise<ManagerDashboardData> {
    const db = await database.getDatabase();

    const [
      teamStats,
      teamPerformance,
      pendingOrders,
      collectionStatus,
    ] = await Promise.all([
      this.getTeamStats(db, startDate, endDate),
      this.getTeamPerformance(db, startDate, endDate),
      this.getPendingOrders(db),
      this.getCollectionStatus(db),
    ]);

    // Sort team performance by revenue
    const sortedPerformance = [...teamPerformance].sort(
      (a, b) => b.revenue - a.revenue
    );

    return {
      teamStats,
      teamPerformance,
      pendingOrders,
      collectionStatus,
      topPerformers: sortedPerformance.slice(0, 5),
      lowPerformers: sortedPerformance.slice(-5).reverse(),
    };
  }

  /**
   * Get team-wide statistics
   */
  private async getTeamStats(
    db: any,
    startDate: Date,
    endDate: Date
  ): Promise<TeamStats> {
    // Total visits
    const visitsResult = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM customer_visits 
       WHERE check_in_time >= ? AND check_in_time <= ?`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    // Total orders and revenue
    const ordersResult = await db.getFirstAsync<{ count: number; total: number }>(
      `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
       FROM orders
       WHERE order_date >= ? AND order_date <= ?`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    // Active sales reps (those who made at least one visit)
    const activeRepsResult = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(DISTINCT sales_rep_id) as count
       FROM customer_visits
       WHERE check_in_time >= ? AND check_in_time <= ?`,
      [startDate.toISOString(), endDate.toISOString()]
    );

    const totalVisits = visitsResult?.count || 0;
    const totalOrders = ordersResult?.count || 0;

    return {
      totalVisits,
      totalOrders,
      totalRevenue: ordersResult?.total || 0,
      averageConversionRate: totalVisits > 0 ? (totalOrders / totalVisits) * 100 : 0,
      activeReps: activeRepsResult?.count || 0,
    };
  }

  /**
   * Get individual team member performance
   */
  private async getTeamPerformance(
    db: any,
    startDate: Date,
    endDate: Date
  ): Promise<TeamMemberPerformance[]> {
    const performance = await db.getAllAsync<TeamMemberPerformance>(
      `SELECT 
         sr.id as salesRepId,
         sr.name as salesRepName,
         COUNT(DISTINCT cv.id) as visits,
         COUNT(DISTINCT o.id) as orders,
         COALESCE(SUM(o.total_amount), 0) as revenue,
         CASE 
           WHEN COUNT(DISTINCT cv.id) > 0 
           THEN (CAST(COUNT(DISTINCT o.id) AS REAL) / COUNT(DISTINCT cv.id)) * 100
           ELSE 0
         END as conversionRate,
         CASE 
           WHEN COUNT(DISTINCT o.id) > 0 
           THEN COALESCE(SUM(o.total_amount), 0) / COUNT(DISTINCT o.id)
           ELSE 0
         END as averageOrderValue
       FROM sales_reps sr
       LEFT JOIN customer_visits cv ON cv.sales_rep_id = sr.id 
         AND cv.check_in_time >= ? AND cv.check_in_time <= ?
       LEFT JOIN orders o ON o.sales_rep_id = sr.id 
         AND o.order_date >= ? AND o.order_date <= ?
       GROUP BY sr.id
       HAVING visits > 0
       ORDER BY revenue DESC`,
      [
        startDate.toISOString(),
        endDate.toISOString(),
        startDate.toISOString(),
        endDate.toISOString(),
      ]
    );

    return performance;
  }

  /**
   * Get pending orders
   */
  private async getPendingOrders(db: any): Promise<PendingOrder[]> {
    const orders = await db.getAllAsync<PendingOrder>(
      `SELECT 
         o.id as orderId,
         o.order_number as orderNumber,
         c.name as customerName,
         sr.name as salesRepName,
         o.total_amount as totalAmount,
         o.order_date as orderDate,
         o.status,
         CAST((julianday('now') - julianday(o.order_date)) AS INTEGER) as daysOld
       FROM orders o
       INNER JOIN customers c ON c.id = o.customer_id
       LEFT JOIN sales_reps sr ON sr.id = o.sales_rep_id
       WHERE o.status IN ('pending', 'confirmed', 'processing')
       ORDER BY o.order_date ASC
       LIMIT 50`
    );

    return orders;
  }

  /**
   * Get collection status
   */
  private async getCollectionStatus(db: any): Promise<CollectionStatus> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayEnd = new Date(today);
    todayEnd.setHours(23, 59, 59, 999);

    const weekEnd = new Date(today);
    weekEnd.setDate(today.getDate() + 7);

    // Total outstanding
    const outstandingResult = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(outstanding_amount), 0) as total
       FROM customer_ledgers
       WHERE outstanding_amount > 0`
    );

    // Overdue amount
    const overdueResult = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(outstanding_amount), 0) as total
       FROM customer_ledgers
       WHERE outstanding_amount > 0 AND due_date < ?`,
      [today.toISOString()]
    );

    // Due today
    const dueTodayResult = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(outstanding_amount), 0) as total
       FROM customer_ledgers
       WHERE outstanding_amount > 0 
         AND due_date >= ? AND due_date <= ?`,
      [today.toISOString(), todayEnd.toISOString()]
    );

    // Due this week
    const dueWeekResult = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(outstanding_amount), 0) as total
       FROM customer_ledgers
       WHERE outstanding_amount > 0 
         AND due_date >= ? AND due_date <= ?`,
      [today.toISOString(), weekEnd.toISOString()]
    );

    // Collected today
    const collectedTodayResult = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM payments
       WHERE payment_date >= ? AND payment_date <= ?`,
      [today.toISOString(), todayEnd.toISOString()]
    );

    // Collected this week
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - 7);
    const collectedWeekResult = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM payments
       WHERE payment_date >= ?`,
      [weekStart.toISOString()]
    );

    // Expected collections this week
    const expectedWeek = dueWeekResult?.total || 0;
    const collectedWeek = collectedWeekResult?.total || 0;

    return {
      totalOutstanding: outstandingResult?.total || 0,
      overdueAmount: overdueResult?.total || 0,
      dueToday: dueTodayResult?.total || 0,
      dueThisWeek: dueWeekResult?.total || 0,
      collectedToday: collectedTodayResult?.total || 0,
      collectedThisWeek: collectedWeek,
      collectionRate: expectedWeek > 0 ? (collectedWeek / expectedWeek) * 100 : 0,
    };
  }

  /**
   * Get today's dashboard data
   */
  async getTodayDashboard(): Promise<ManagerDashboardData> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayEnd = new Date(today);
    todayEnd.setHours(23, 59, 59, 999);

    return this.getDashboardData(today, todayEnd);
  }

  /**
   * Get week dashboard data
   */
  async getWeekDashboard(): Promise<ManagerDashboardData> {
    const today = new Date();
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - 7);
    weekStart.setHours(0, 0, 0, 0);

    return this.getDashboardData(weekStart, today);
  }

  /**
   * Get month dashboard data
   */
  async getMonthDashboard(): Promise<ManagerDashboardData> {
    const today = new Date();
    const monthStart = new Date(today);
    monthStart.setDate(today.getDate() - 30);
    monthStart.setHours(0, 0, 0, 0);

    return this.getDashboardData(monthStart, today);
  }

  /**
   * Get team performance comparison
   */
  async getTeamComparison(
    currentStart: Date,
    currentEnd: Date
  ): Promise<{
    current: TeamStats;
    previous: TeamStats;
    changes: {
      visitsChange: number;
      ordersChange: number;
      revenueChange: number;
      conversionChange: number;
    };
  }> {
    const db = await database.getDatabase();

    const periodDays = Math.ceil(
      (currentEnd.getTime() - currentStart.getTime()) / (1000 * 60 * 60 * 24)
    );

    const previousStart = new Date(currentStart);
    previousStart.setDate(previousStart.getDate() - periodDays);
    const previousEnd = new Date(currentStart);

    const current = await this.getTeamStats(db, currentStart, currentEnd);
    const previous = await this.getTeamStats(db, previousStart, previousEnd);

    const calculateChange = (current: number, previous: number): number => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous) * 100;
    };

    return {
      current,
      previous,
      changes: {
        visitsChange: calculateChange(current.totalVisits, previous.totalVisits),
        ordersChange: calculateChange(current.totalOrders, previous.totalOrders),
        revenueChange: calculateChange(current.totalRevenue, previous.totalRevenue),
        conversionChange: calculateChange(
          current.averageConversionRate,
          previous.averageConversionRate
        ),
      },
    };
  }
}

export const managerAnalyticsService = new ManagerAnalyticsService();
