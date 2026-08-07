import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import {
  Text,
  Card,
  Chip,
  FAB,
  ActivityIndicator,
  Badge,
  Searchbar,
} from 'react-native-paper';
import { database } from '../database/database';
import { syncService } from '../services/syncService';
import { useFocusEffect } from '@react-navigation/native';

interface Order {
  id: string;
  customer_id: string;
  customer_name: string;
  order_date: string;
  total_amount: number;
  status: string;
  sync_status: string;
  item_count: number;
}

export const OrderListScreen = ({ navigation }: any) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filteredOrders, setFilteredOrders] = useState<Order[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [])
  );

  useEffect(() => {
    filterOrders();
  }, [searchQuery, selectedStatus, orders]);

  const loadOrders = async () => {
    try {
      const db = await database.getDatabase();
      const result = await db.getAllAsync<Order>(
        `SELECT 
          o.*,
          c.name as customer_name,
          COUNT(oi.id) as item_count
        FROM orders o
        INNER JOIN customers c ON c.id = o.customer_id
        LEFT JOIN order_items oi ON oi.order_id = o.id
        GROUP BY o.id
        ORDER BY o.order_date DESC`
      );
      setOrders(result);
    } catch (error) {
      console.error('Error loading orders:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const filterOrders = () => {
    let filtered = orders;

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        o =>
          o.id.toLowerCase().includes(query) ||
          o.customer_name.toLowerCase().includes(query)
      );
    }

    // Filter by status
    if (selectedStatus) {
      filtered = filtered.filter(o => o.status === selectedStatus);
    }

    setFilteredOrders(filtered);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    // Try to sync orders
    await syncService.syncAll();
    await loadOrders();
  };

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'pending':
        return '#ff9800';
      case 'confirmed':
        return '#2196f3';
      case 'delivered':
        return '#4caf50';
      case 'cancelled':
        return '#f44336';
      default:
        return '#9e9e9e';
    }
  };

  const getSyncStatusIcon = (syncStatus: string): string => {
    switch (syncStatus) {
      case 'synced':
        return 'cloud-check';
      case 'pending':
        return 'cloud-upload';
      case 'failed':
        return 'cloud-alert';
      default:
        return 'cloud-off';
    }
  };

  const renderOrder = ({ item }: { item: Order }) => {
    const orderDate = new Date(item.order_date);
    const formattedDate = orderDate.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    return (
      <Card
        style={styles.orderCard}
        onPress={() => navigation.navigate('OrderDetail', { orderId: item.id })}
      >
        <Card.Content>
          <View style={styles.orderHeader}>
            <View style={styles.orderInfo}>
              <Text variant="titleMedium" style={styles.orderId}>
                {item.id}
              </Text>
              <Text variant="bodyMedium">{item.customer_name}</Text>
              <Text variant="bodySmall" style={styles.orderDate}>
                {formattedDate}
              </Text>
            </View>
            <View style={styles.orderStatus}>
              <Badge
                style={[
                  styles.statusBadge,
                  { backgroundColor: getStatusColor(item.status) },
                ]}
              >
                {item.status.toUpperCase()}
              </Badge>
            </View>
          </View>

          <View style={styles.orderFooter}>
            <View style={styles.orderAmount}>
              <Text variant="bodySmall" style={styles.amountLabel}>
                Total Amount
              </Text>
              <Text variant="titleLarge" style={styles.amount}>
                ₹{item.total_amount.toFixed(2)}
              </Text>
            </View>

            <View style={styles.orderMeta}>
              <Chip
                icon={getSyncStatusIcon(item.sync_status)}
                compact
                style={styles.syncChip}
              >
                {item.sync_status}
              </Chip>
              <Text variant="bodySmall" style={styles.itemCount}>
                {item.item_count} item(s)
              </Text>
            </View>
          </View>
        </Card.Content>
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text>Loading orders...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder="Search orders..."
        onChangeText={setSearchQuery}
        value={searchQuery}
        style={styles.searchBar}
      />

      <View style={styles.filterContainer}>
        <Chip
          selected={selectedStatus === null}
          onPress={() => setSelectedStatus(null)}
          style={styles.filterChip}
        >
          All
        </Chip>
        <Chip
          selected={selectedStatus === 'pending'}
          onPress={() => setSelectedStatus('pending')}
          style={styles.filterChip}
        >
          Pending
        </Chip>
        <Chip
          selected={selectedStatus === 'confirmed'}
          onPress={() => setSelectedStatus('confirmed')}
          style={styles.filterChip}
        >
          Confirmed
        </Chip>
        <Chip
          selected={selectedStatus === 'delivered'}
          onPress={() => setSelectedStatus('delivered')}
          style={styles.filterChip}
        >
          Delivered
        </Chip>
      </View>

      <FlatList
        data={filteredOrders}
        keyExtractor={item => item.id}
        renderItem={renderOrder}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text variant="titleLarge">No orders found</Text>
            <Text variant="bodyMedium" style={styles.emptyText}>
              Create your first order to get started
            </Text>
          </View>
        }
      />

      <FAB
        icon="plus"
        style={styles.fab}
        onPress={() => navigation.navigate('CustomerSelect')}
        label="New Order"
      />
    </View>
  );
};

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
  searchBar: {
    margin: 16,
    elevation: 2,
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  filterChip: {
    marginRight: 8,
  },
  listContent: {
    padding: 16,
  },
  orderCard: {
    marginBottom: 12,
    elevation: 2,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  orderInfo: {
    flex: 1,
  },
  orderId: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  orderDate: {
    color: '#666',
    marginTop: 4,
  },
  orderStatus: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: 8,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  orderAmount: {
    flex: 1,
  },
  amountLabel: {
    color: '#666',
    marginBottom: 4,
  },
  amount: {
    color: '#2e7d32',
    fontWeight: 'bold',
  },
  orderMeta: {
    alignItems: 'flex-end',
  },
  syncChip: {
    marginBottom: 4,
  },
  itemCount: {
    color: '#666',
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 8,
    color: '#666',
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
  },
});
