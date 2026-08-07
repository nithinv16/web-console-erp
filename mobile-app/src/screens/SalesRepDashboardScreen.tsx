import React, { useState, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Dimensions,
} from 'react-native';
import {
  Text,
  Card,
  ActivityIndicator,
  Chip,
  Button,
  Divider,
} from 'react-native-paper';
import { database } from '../database/database';
import { syncService } from '../services/syncService';
import { LineChart, BarChart } from 'react-native-chart-kit';

const screenWidth = Dimensions.get('window').width;

interface DashboardStats {
  today: {
    visits: number;
    orders: number;
    totalAmount: number;
    conversionRate: number;
  };
  week: {
    visits: number;
    orders: number;
    totalAmount: number;
    conversionRate: number;
  };
  month: {
    visits: number;
    orders: number;
    totalAmount: number;
    conversionRate: number;
  };
}

interface DailyStats {
  date: string;
  visits: number;
  orders: number;
  amount: number;
}

export default function SalesRepDashboardScreen({ navigation }: any) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [dailyStats, setDailyStats] = useState<DailyStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<'today' | 'week' | 'month'>('today');

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      const db = await database.getDatabase();
      
      // Get today's date boundaries
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayEnd = new Date(today);
      todayEnd.setHours(23, 59, 59, 999);

      // Get week boundaries
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - 7);

      // Get month boundaries
      const monthStart = new Date(today);
      monthStart.setDate(today.getDate() - 30);

      // Load today's stats
      const todayVisits = await db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) as count FROM customer_visits 
         WHERE check_in_time >= ? AND check_in_time <= ?`,
        [today.toISOString(), todayEnd.toISOString()]
      );

      const todayOrders = await db.getFirstAsync<{ count: number; total: number }>(
        `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total 
         FROM orders 
         WHERE order_date >= ? AND order_date <= ?`,
        [today.toISOString(), todayEnd.toISOString()]
      );

      // Load week stats
      const weekVisits = await db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) as count FROM customer_visits 
         WHERE check_in_time >= ?`,
        [weekStart.toISOString()]
      );

      const weekOrders = await db.getFirstAsync<{ count: number; total: number }>(
        `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total 
         FROM orders 
         WHERE order_date >= ?`,
        [weekStart.toISOString()]
      );

      // Load month stats
      const monthVisits = await db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) as count FROM customer_visits 
         WHERE check_in_time >= ?`,
        [monthStart.toISOString()]
      );

      const monthOrders = await db.getFirstAsync<{ count: number; total: number }>(
        `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total 
         FROM orders 
         WHERE order_date >= ?`,
        [monthStart.toISOString()]
      );

      // Calculate conversion rates
      const todayConversion = todayVisits?.count ? (todayOrders?.count || 0) / todayVisits.count * 100 : 0;
      const weekConversion = weekVisits?.count ? (weekOrders?.count || 0) / weekVisits.count * 100 : 0;
      const monthConversion = monthVisits?.count ? (monthOrders?.count || 0) / monthVisits.count * 100 : 0;

      setStats({
        today: {
          visits: todayVisits?.count || 0,
          orders: todayOrders?.count || 0,
          totalAmount: todayOrders?.total || 0,
          conversionRate: todayConversion,
        },
        week: {
          visits: weekVisits?.count || 0,
          orders: weekOrders?.count || 0,
          totalAmount: weekOrders?.total || 0,
          conversionRate: weekConversion,
        },
        month: {
          visits: monthVisits?.count || 0,
          orders: monthOrders?.count || 0,
          totalAmount: monthOrders?.total || 0,
          conversionRate: monthConversion,
        },
      });

      // Load daily stats for last 7 days
      const dailyData = await db.getAllAsync<DailyStats>(
        `SELECT 
          DATE(check_in_time) as date,
          COUNT(DISTINCT cv.id) as visits,
          COUNT(DISTINCT o.id) as orders,
          COALESCE(SUM(o.total_amount), 0) as amount
        FROM customer_visits cv
        LEFT JOIN orders o ON DATE(o.order_date) = DATE(cv.check_in_time)
        WHERE cv.check_in_time >= ?
        GROUP BY DATE(check_in_time)
        ORDER BY date ASC`,
        [weekStart.toISOString()]
      );

      setDailyStats(dailyData);
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await syncService.syncAll();
    await loadDashboardData();
  };

  const currentStats = stats ? stats[selectedPeriod] : null;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Period Selector */}
      <View style={styles.periodSelector}>
        <Chip
          selected={selectedPeriod === 'today'}
          onPress={() => setSelectedPeriod('today')}
          style={styles.periodChip}
        >
          Today
        </Chip>
        <Chip
          selected={selectedPeriod === 'week'}
          onPress={() => setSelectedPeriod('week')}
          style={styles.periodChip}
        >
          Last 7 Days
        </Chip>
        <Chip
          selected={selectedPeriod === 'month'}
          onPress={() => setSelectedPeriod('month')}
          style={styles.periodChip}
        >
          Last 30 Days
        </Chip>
      </View>

      {/* Key Metrics */}
      {currentStats && (
        <View style={styles.metricsContainer}>
          <Card style={styles.metricCard}>
            <Card.Content>
              <Text style={styles.metricLabel}>Visits</Text>
              <Text style={styles.metricValue}>{currentStats.visits}</Text>
            </Card.Content>
          </Card>

          <Card style={styles.metricCard}>
            <Card.Content>
              <Text style={styles.metricLabel}>Orders</Text>
              <Text style={styles.metricValue}>{currentStats.orders}</Text>
            </Card.Content>
          </Card>

          <Card style={styles.metricCard}>
            <Card.Content>
              <Text style={styles.metricLabel}>Conversion</Text>
              <Text style={styles.metricValue}>
                {currentStats.conversionRate.toFixed(1)}%
              </Text>
            </Card.Content>
          </Card>

          <Card style={styles.metricCard}>
            <Card.Content>
              <Text style={styles.metricLabel}>Total Sales</Text>
              <Text style={styles.metricValue}>
                ₹{currentStats.totalAmount.toFixed(0)}
              </Text>
            </Card.Content>
          </Card>
        </View>
      )}

      {/* Performance Indicators */}
      {currentStats && (
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Performance Indicators</Text>
            <Divider style={styles.divider} />

            <View style={styles.indicatorRow}>
              <Text style={styles.indicatorLabel}>Orders per Visit:</Text>
              <Text style={styles.indicatorValue}>
                {currentStats.visits > 0
                  ? (currentStats.orders / currentStats.visits).toFixed(2)
                  : '0.00'}
              </Text>
            </View>

            <View style={styles.indicatorRow}>
              <Text style={styles.indicatorLabel}>Average Order Value:</Text>
              <Text style={styles.indicatorValue}>
                ₹{currentStats.orders > 0
                  ? (currentStats.totalAmount / currentStats.orders).toFixed(2)
                  : '0.00'}
              </Text>
            </View>

            <View style={styles.indicatorRow}>
              <Text style={styles.indicatorLabel}>Revenue per Visit:</Text>
              <Text style={styles.indicatorValue}>
                ₹{currentStats.visits > 0
                  ? (currentStats.totalAmount / currentStats.visits).toFixed(2)
                  : '0.00'}
              </Text>
            </View>
          </Card.Content>
        </Card>
      )}

      {/* Daily Trend Chart */}
      {dailyStats.length > 0 && (
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Daily Visits & Orders</Text>
            <Divider style={styles.divider} />

            <BarChart
              data={{
                labels: dailyStats.map(d => {
                  const date = new Date(d.date);
                  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
                }),
                datasets: [
                  {
                    data: dailyStats.map(d => d.visits),
                    color: () => '#2196F3',
                  },
                  {
                    data: dailyStats.map(d => d.orders),
                    color: () => '#4CAF50',
                  },
                ],
                legend: ['Visits', 'Orders'],
              }}
              width={screenWidth - 64}
              height={220}
              yAxisLabel=""
              yAxisSuffix=""
              chartConfig={{
                backgroundColor: '#ffffff',
                backgroundGradientFrom: '#ffffff',
                backgroundGradientTo: '#ffffff',
                decimalPlaces: 0,
                color: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
                labelColor: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
                style: {
                  borderRadius: 16,
                },
                propsForLabels: {
                  fontSize: 10,
                },
              }}
              style={styles.chart}
            />
          </Card.Content>
        </Card>
      )}

      {/* Revenue Trend Chart */}
      {dailyStats.length > 0 && (
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Daily Revenue</Text>
            <Divider style={styles.divider} />

            <LineChart
              data={{
                labels: dailyStats.map(d => {
                  const date = new Date(d.date);
                  return date.toLocaleDateString('en-IN', { day: '2-digit' });
                }),
                datasets: [
                  {
                    data: dailyStats.map(d => d.amount),
                  },
                ],
              }}
              width={screenWidth - 64}
              height={220}
              yAxisLabel="₹"
              yAxisSuffix=""
              chartConfig={{
                backgroundColor: '#ffffff',
                backgroundGradientFrom: '#ffffff',
                backgroundGradientTo: '#ffffff',
                decimalPlaces: 0,
                color: (opacity = 1) => `rgba(76, 175, 80, ${opacity})`,
                labelColor: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
                style: {
                  borderRadius: 16,
                },
                propsForLabels: {
                  fontSize: 10,
                },
              }}
              bezier
              style={styles.chart}
            />
          </Card.Content>
        </Card>
      )}

      {/* Quick Actions */}
      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.cardTitle}>Quick Actions</Text>
          <Divider style={styles.divider} />

          <Button
            mode="contained"
            icon="map-marker-check"
            onPress={() => navigation.navigate('VisitCheckIn')}
            style={styles.actionButton}
          >
            Check In to Customer
          </Button>

          <Button
            mode="contained"
            icon="cart-plus"
            onPress={() => navigation.navigate('CustomerSelect')}
            style={styles.actionButton}
          >
            Create New Order
          </Button>

          <Button
            mode="outlined"
            icon="history"
            onPress={() => navigation.navigate('VisitHistory')}
            style={styles.actionButton}
          >
            View Visit History
          </Button>

          <Button
            mode="outlined"
            icon="format-list-bulleted"
            onPress={() => navigation.navigate('OrderList')}
            style={styles.actionButton}
          >
            View All Orders
          </Button>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  periodSelector: {
    flexDirection: 'row',
    padding: 16,
    gap: 8,
  },
  periodChip: {
    flex: 1,
  },
  metricsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 8,
    gap: 8,
  },
  metricCard: {
    width: (screenWidth - 40) / 2,
    elevation: 2,
  },
  metricLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
  },
  card: {
    margin: 16,
    marginTop: 8,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  divider: {
    marginBottom: 16,
  },
  indicatorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  indicatorLabel: {
    fontSize: 14,
    color: '#666',
  },
  indicatorValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  chart: {
    marginVertical: 8,
    borderRadius: 16,
  },
  actionButton: {
    marginTop: 12,
  },
});
