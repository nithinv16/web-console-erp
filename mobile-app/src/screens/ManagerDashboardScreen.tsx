import React, { useState, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Dimensions,
  TouchableOpacity,
} from 'react-native';
import {
  Text,
  Card,
  ActivityIndicator,
  Chip,
  Button,
  Divider,
  DataTable,
  Badge,
  IconButton,
} from 'react-native-paper';
import { managerAnalyticsService, ManagerDashboardData } from '../services/managerAnalyticsService';
import { syncService } from '../services/syncService';
import { BarChart, PieChart } from 'react-native-chart-kit';

const screenWidth = Dimensions.get('window').width;

export default function ManagerDashboardScreen({ navigation }: any) {
  const [dashboardData, setDashboardData] = useState<ManagerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<'today' | 'week' | 'month'>('today');
  const [expandedSections, setExpandedSections] = useState({
    teamPerformance: true,
    pendingOrders: true,
    collections: true,
  });

  useEffect(() => {
    loadDashboardData();
  }, [selectedPeriod]);

  const loadDashboardData = async () => {
    try {
      let data: ManagerDashboardData;
      
      switch (selectedPeriod) {
        case 'today':
          data = await managerAnalyticsService.getTodayDashboard();
          break;
        case 'week':
          data = await managerAnalyticsService.getWeekDashboard();
          break;
        case 'month':
          data = await managerAnalyticsService.getMonthDashboard();
          break;
      }

      setDashboardData(data);
    } catch (error) {
      console.error('Error loading manager dashboard:', error);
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

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const formatCurrency = (amount: number) => {
    return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  };

  const formatPercentage = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </View>
    );
  }

  if (!dashboardData) {
    return (
      <View style={styles.loadingContainer}>
        <Text>No data available</Text>
      </View>
    );
  }

  const { teamStats, teamPerformance, pendingOrders, collectionStatus, topPerformers } = dashboardData;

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

      {/* Team Overview Metrics */}
      <View style={styles.metricsContainer}>
        <Card style={styles.metricCard}>
          <Card.Content>
            <Text style={styles.metricLabel}>Total Visits</Text>
            <Text style={styles.metricValue}>{teamStats.totalVisits}</Text>
            <Text style={styles.metricSubtext}>
              {teamStats.activeReps} active reps
            </Text>
          </Card.Content>
        </Card>

        <Card style={styles.metricCard}>
          <Card.Content>
            <Text style={styles.metricLabel}>Total Orders</Text>
            <Text style={styles.metricValue}>{teamStats.totalOrders}</Text>
            <Text style={styles.metricSubtext}>
              {formatPercentage(teamStats.averageConversionRate)} conversion
            </Text>
          </Card.Content>
        </Card>

        <Card style={[styles.metricCard, styles.fullWidthCard]}>
          <Card.Content>
            <Text style={styles.metricLabel}>Total Revenue</Text>
            <Text style={styles.metricValue}>
              {formatCurrency(teamStats.totalRevenue)}
            </Text>
            <Text style={styles.metricSubtext}>
              Avg: {formatCurrency(teamStats.totalOrders > 0 ? teamStats.totalRevenue / teamStats.totalOrders : 0)} per order
            </Text>
          </Card.Content>
        </Card>
      </View>

      {/* Collection Status */}
      <Card style={styles.card}>
        <Card.Title
          title="Collection Status"
          right={(props) => (
            <IconButton
              {...props}
              icon={expandedSections.collections ? 'chevron-up' : 'chevron-down'}
              onPress={() => toggleSection('collections')}
            />
          )}
        />
        {expandedSections.collections && (
          <Card.Content>
            <View style={styles.collectionRow}>
              <View style={styles.collectionItem}>
                <Text style={styles.collectionLabel}>Outstanding</Text>
                <Text style={[styles.collectionValue, styles.warningText]}>
                  {formatCurrency(collectionStatus.totalOutstanding)}
                </Text>
              </View>
              <View style={styles.collectionItem}>
                <Text style={styles.collectionLabel}>Overdue</Text>
                <Text style={[styles.collectionValue, styles.dangerText]}>
                  {formatCurrency(collectionStatus.overdueAmount)}
                </Text>
              </View>
            </View>

            <Divider style={styles.divider} />

            <View style={styles.collectionRow}>
              <View style={styles.collectionItem}>
                <Text style={styles.collectionLabel}>Due Today</Text>
                <Text style={styles.collectionValue}>
                  {formatCurrency(collectionStatus.dueToday)}
                </Text>
              </View>
              <View style={styles.collectionItem}>
                <Text style={styles.collectionLabel}>Due This Week</Text>
                <Text style={styles.collectionValue}>
                  {formatCurrency(collectionStatus.dueThisWeek)}
                </Text>
              </View>
            </View>

            <Divider style={styles.divider} />

            <View style={styles.collectionRow}>
              <View style={styles.collectionItem}>
                <Text style={styles.collectionLabel}>Collected Today</Text>
                <Text style={[styles.collectionValue, styles.successText]}>
                  {formatCurrency(collectionStatus.collectedToday)}
                </Text>
              </View>
              <View style={styles.collectionItem}>
                <Text style={styles.collectionLabel}>Collection Rate</Text>
                <Text style={[styles.collectionValue, styles.successText]}>
                  {formatPercentage(collectionStatus.collectionRate)}
                </Text>
              </View>
            </View>
          </Card.Content>
        )}
      </Card>

      {/* Top Performers */}
      {topPerformers.length > 0 && (
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Top Performers</Text>
            <Divider style={styles.divider} />

            <BarChart
              data={{
                labels: topPerformers.slice(0, 5).map(p => p.salesRepName.split(' ')[0]),
                datasets: [
                  {
                    data: topPerformers.slice(0, 5).map(p => p.revenue),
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
              style={styles.chart}
            />
          </Card.Content>
        </Card>
      )}

      {/* Team Performance Table */}
      <Card style={styles.card}>
        <Card.Title
          title="Team Performance"
          right={(props) => (
            <IconButton
              {...props}
              icon={expandedSections.teamPerformance ? 'chevron-up' : 'chevron-down'}
              onPress={() => toggleSection('teamPerformance')}
            />
          )}
        />
        {expandedSections.teamPerformance && (
          <Card.Content>
            <DataTable>
              <DataTable.Header>
                <DataTable.Title>Rep</DataTable.Title>
                <DataTable.Title numeric>Visits</DataTable.Title>
                <DataTable.Title numeric>Orders</DataTable.Title>
                <DataTable.Title numeric>Revenue</DataTable.Title>
              </DataTable.Header>

              {teamPerformance.slice(0, 10).map((member) => (
                <DataTable.Row key={member.salesRepId}>
                  <DataTable.Cell>
                    <View>
                      <Text style={styles.repName}>{member.salesRepName}</Text>
                      <Text style={styles.repSubtext}>
                        {formatPercentage(member.conversionRate)} conv.
                      </Text>
                    </View>
                  </DataTable.Cell>
                  <DataTable.Cell numeric>{member.visits}</DataTable.Cell>
                  <DataTable.Cell numeric>{member.orders}</DataTable.Cell>
                  <DataTable.Cell numeric>
                    {formatCurrency(member.revenue)}
                  </DataTable.Cell>
                </DataTable.Row>
              ))}
            </DataTable>

            {teamPerformance.length > 10 && (
              <Button
                mode="text"
                onPress={() => {/* Navigate to full team report */}}
                style={styles.viewAllButton}
              >
                View All ({teamPerformance.length} reps)
              </Button>
            )}
          </Card.Content>
        )}
      </Card>

      {/* Pending Orders */}
      <Card style={styles.card}>
        <Card.Title
          title={`Pending Orders (${pendingOrders.length})`}
          right={(props) => (
            <IconButton
              {...props}
              icon={expandedSections.pendingOrders ? 'chevron-up' : 'chevron-down'}
              onPress={() => toggleSection('pendingOrders')}
            />
          )}
        />
        {expandedSections.pendingOrders && (
          <Card.Content>
            {pendingOrders.length === 0 ? (
              <Text style={styles.emptyText}>No pending orders</Text>
            ) : (
              <>
                {pendingOrders.slice(0, 10).map((order) => (
                  <TouchableOpacity
                    key={order.orderId}
                    style={styles.orderItem}
                    onPress={() => {/* Navigate to order details */}}
                  >
                    <View style={styles.orderHeader}>
                      <Text style={styles.orderNumber}>{order.orderNumber}</Text>
                      <Badge
                        style={[
                          styles.statusBadge,
                          order.daysOld > 3 && styles.urgentBadge,
                        ]}
                      >
                        {order.daysOld}d old
                      </Badge>
                    </View>
                    <Text style={styles.orderCustomer}>{order.customerName}</Text>
                    <View style={styles.orderFooter}>
                      <Text style={styles.orderRep}>{order.salesRepName}</Text>
                      <Text style={styles.orderAmount}>
                        {formatCurrency(order.totalAmount)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}

                {pendingOrders.length > 10 && (
                  <Button
                    mode="text"
                    onPress={() => {/* Navigate to full orders list */}}
                    style={styles.viewAllButton}
                  >
                    View All ({pendingOrders.length} orders)
                  </Button>
                )}
              </>
            )}
          </Card.Content>
        )}
      </Card>

      {/* Quick Actions */}
      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.cardTitle}>Quick Actions</Text>
          <Divider style={styles.divider} />

          <Button
            mode="contained"
            icon="account-group"
            onPress={() => {/* Navigate to team management */}}
            style={styles.actionButton}
          >
            Manage Team
          </Button>

          <Button
            mode="contained"
            icon="chart-line"
            onPress={() => {/* Navigate to detailed reports */}}
            style={styles.actionButton}
          >
            View Detailed Reports
          </Button>

          <Button
            mode="outlined"
            icon="cash-multiple"
            onPress={() => {/* Navigate to collections */}}
            style={styles.actionButton}
          >
            Manage Collections
          </Button>

          <Button
            mode="outlined"
            icon="clipboard-list"
            onPress={() => {/* Navigate to all orders */}}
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
  fullWidthCard: {
    width: screenWidth - 32,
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
  metricSubtext: {
    fontSize: 11,
    color: '#999',
    marginTop: 4,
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
    marginVertical: 12,
  },
  collectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 8,
  },
  collectionItem: {
    flex: 1,
  },
  collectionLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  collectionValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
  },
  warningText: {
    color: '#FF9800',
  },
  dangerText: {
    color: '#F44336',
  },
  successText: {
    color: '#4CAF50',
  },
  chart: {
    marginVertical: 8,
    borderRadius: 16,
  },
  repName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  repSubtext: {
    fontSize: 11,
    color: '#666',
  },
  viewAllButton: {
    marginTop: 12,
  },
  orderItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  orderNumber: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  statusBadge: {
    backgroundColor: '#2196F3',
  },
  urgentBadge: {
    backgroundColor: '#F44336',
  },
  orderCustomer: {
    fontSize: 13,
    color: '#666',
    marginBottom: 8,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderRep: {
    fontSize: 12,
    color: '#999',
  },
  orderAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4CAF50',
  },
  emptyText: {
    textAlign: 'center',
    color: '#999',
    padding: 16,
  },
  actionButton: {
    marginTop: 12,
  },
});
