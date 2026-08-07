import React, { useState, useEffect } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import {
  Text,
  Card,
  Chip,
  Button,
  Searchbar,
  FAB,
  Portal,
  Modal,
  RadioButton,
} from 'react-native-paper';
import { database } from '../database/database';
import { syncService } from '../services/syncService';

interface Delivery {
  id: number;
  order_id: number;
  customer_name: string;
  customer_address: string;
  customer_phone: string;
  customer_lat: number | null;
  customer_lng: number | null;
  delivery_date: string;
  status: 'pending' | 'in_transit' | 'delivered' | 'failed';
  priority: number;
  items_count: number;
  total_amount: number;
}

export default function DeliveryListScreen({ navigation }: any) {
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [filteredDeliveries, setFilteredDeliveries] = useState<Delivery[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    loadDeliveries();
  }, []);

  useEffect(() => {
    filterDeliveries();
  }, [deliveries, searchQuery, statusFilter]);

  const loadDeliveries = async () => {
    try {
      const db = await database.getDatabase();
      
      // Get all pending and in-transit deliveries
      const result = await db.getAllAsync<Delivery>(`
        SELECT 
          o.id,
          o.id as order_id,
          c.name as customer_name,
          c.address as customer_address,
          c.phone as customer_phone,
          c.latitude as customer_lat,
          c.longitude as customer_lng,
          o.order_date as delivery_date,
          o.status,
          1 as priority,
          COUNT(oi.id) as items_count,
          SUM(oi.quantity * oi.unit_price) as total_amount
        FROM orders o
        JOIN customers c ON o.customer_id = c.id
        LEFT JOIN order_items oi ON o.id = oi.order_id
        WHERE o.status IN ('pending', 'in_transit', 'delivered', 'failed')
        GROUP BY o.id
        ORDER BY o.order_date ASC
      `);

      setDeliveries(result);
    } catch (error) {
      console.error('Error loading deliveries:', error);
    }
  };

  const filterDeliveries = () => {
    let filtered = deliveries;

    // Apply status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(d => d.status === statusFilter);
    }

    // Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        d =>
          d.customer_name.toLowerCase().includes(query) ||
          d.customer_address.toLowerCase().includes(query) ||
          d.order_id.toString().includes(query)
      );
    }

    setFilteredDeliveries(filtered);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await syncService.syncAll();
    await loadDeliveries();
    setRefreshing(false);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return '#FFA500';
      case 'in_transit':
        return '#2196F3';
      case 'delivered':
        return '#4CAF50';
      case 'failed':
        return '#F44336';
      default:
        return '#757575';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending':
        return 'Pending';
      case 'in_transit':
        return 'In Transit';
      case 'delivered':
        return 'Delivered';
      case 'failed':
        return 'Failed';
      default:
        return status;
    }
  };

  const startDelivery = async (delivery: Delivery) => {
    try {
      const db = await database.getDatabase();
      await db.runAsync(
        'UPDATE orders SET status = ? WHERE id = ?',
        ['in_transit', delivery.order_id]
      );
      
      await syncService.addToSyncQueue(
        'order',
        delivery.order_id,
        'update',
        { status: 'in_transit' }
      );

      navigation.navigate('DeliveryRoute', { deliveryId: delivery.id });
    } catch (error) {
      console.error('Error starting delivery:', error);
    }
  };

  const renderDeliveryItem = ({ item }: { item: Delivery }) => (
    <Card style={styles.card} onPress={() => navigation.navigate('DeliveryDetail', { deliveryId: item.id })}>
      <Card.Content>
        <View style={styles.cardHeader}>
          <Text style={styles.orderNumber}>Order #{item.order_id}</Text>
          <Chip
            mode="flat"
            style={{ backgroundColor: getStatusColor(item.status) }}
            textStyle={{ color: '#fff' }}
          >
            {getStatusLabel(item.status)}
          </Chip>
        </View>

        <Text style={styles.customerName}>{item.customer_name}</Text>
        <Text style={styles.address} numberOfLines={2}>
          {item.customer_address}
        </Text>

        <View style={styles.cardFooter}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Items:</Text>
            <Text style={styles.infoValue}>{item.items_count}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Amount:</Text>
            <Text style={styles.infoValue}>₹{item.total_amount.toFixed(2)}</Text>
          </View>
        </View>

        {item.status === 'pending' && (
          <Button
            mode="contained"
            onPress={() => startDelivery(item)}
            style={styles.startButton}
          >
            Start Delivery
          </Button>
        )}
      </Card.Content>
    </Card>
  );

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder="Search deliveries..."
        onChangeText={setSearchQuery}
        value={searchQuery}
        style={styles.searchBar}
      />

      <View style={styles.filterRow}>
        <Button
          mode={statusFilter === 'all' ? 'contained' : 'outlined'}
          onPress={() => setStatusFilter('all')}
          style={styles.filterButton}
          compact
        >
          All ({deliveries.length})
        </Button>
        <Button
          mode={statusFilter === 'pending' ? 'contained' : 'outlined'}
          onPress={() => setStatusFilter('pending')}
          style={styles.filterButton}
          compact
        >
          Pending
        </Button>
        <Button
          mode={statusFilter === 'in_transit' ? 'contained' : 'outlined'}
          onPress={() => setStatusFilter('in_transit')}
          style={styles.filterButton}
          compact
        >
          In Transit
        </Button>
        <Button
          mode={statusFilter === 'delivered' ? 'contained' : 'outlined'}
          onPress={() => setStatusFilter('delivered')}
          style={styles.filterButton}
          compact
        >
          Delivered
        </Button>
      </View>

      <FlatList
        data={filteredDeliveries}
        renderItem={renderDeliveryItem}
        keyExtractor={item => item.id.toString()}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No deliveries found</Text>
          </View>
        }
      />

      <FAB
        icon="map-marker-path"
        label="Optimize Route"
        style={styles.fab}
        onPress={() => navigation.navigate('RouteOptimization')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  searchBar: {
    margin: 16,
    elevation: 2,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  filterButton: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 80,
  },
  card: {
    marginBottom: 12,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  orderNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  customerName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
    marginBottom: 4,
  },
  address: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoLabel: {
    fontSize: 14,
    color: '#666',
    marginRight: 4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  startButton: {
    marginTop: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
  },
});
