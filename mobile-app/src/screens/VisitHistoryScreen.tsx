import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
} from 'react-native';
import {
  Text,
  Card,
  Searchbar,
  Chip,
  FAB,
  ActivityIndicator,
  IconButton,
} from 'react-native-paper';
import { database } from '../database/database';
import { syncService } from '../services/syncService';

interface Visit {
  id: string;
  customer_id: string;
  customer_name: string;
  check_in_time: string;
  check_in_latitude: number;
  check_in_longitude: number;
  check_out_time: string | null;
  check_out_latitude: number | null;
  check_out_longitude: number | null;
  status: 'checked_in' | 'checked_out';
  notes: string | null;
  sync_status: 'draft' | 'pending_sync' | 'synced' | 'failed';
}

export default function VisitHistoryScreen({ navigation }: any) {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [filteredVisits, setFilteredVisits] = useState<Visit[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'checked_in' | 'checked_out'>('all');

  useEffect(() => {
    loadVisits();
  }, []);

  useEffect(() => {
    filterVisits();
  }, [visits, searchQuery, statusFilter]);

  const loadVisits = async () => {
    try {
      setLoading(true);
      const db = await database.getDatabase();
      
      const result = await db.getAllAsync<Visit>(
        `SELECT 
          v.*,
          c.name as customer_name
         FROM visits v
         LEFT JOIN customers c ON v.customer_id = c.id
         ORDER BY v.check_in_time DESC
         LIMIT 100`
      );

      setVisits(result);
    } catch (error) {
      console.error('Error loading visits:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterVisits = () => {
    let filtered = visits;

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter((visit) => visit.status === statusFilter);
    }

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (visit) =>
          visit.customer_name?.toLowerCase().includes(query) ||
          visit.id.toLowerCase().includes(query)
      );
    }

    setFilteredVisits(filtered);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await syncService.syncAll();
      await loadVisits();
    } catch (error) {
      console.error('Error refreshing:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const calculateDuration = (checkIn: string, checkOut: string | null): string => {
    if (!checkOut) return 'In progress';

    const start = new Date(checkIn);
    const end = new Date(checkOut);
    const durationMs = end.getTime() - start.getTime();
    const minutes = Math.floor(durationMs / 60000);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    if (hours > 0) {
      return `${hours}h ${remainingMinutes}m`;
    }
    return `${minutes}m`;
  };

  const getSyncStatusColor = (status: string): string => {
    switch (status) {
      case 'synced':
        return '#4CAF50';
      case 'pending_sync':
        return '#FF9800';
      case 'failed':
        return '#F44336';
      default:
        return '#9E9E9E';
    }
  };

  const getSyncStatusIcon = (status: string): string => {
    switch (status) {
      case 'synced':
        return 'cloud-check';
      case 'pending_sync':
        return 'cloud-upload';
      case 'failed':
        return 'cloud-alert';
      default:
        return 'cloud-outline';
    }
  };

  const renderVisitCard = ({ item }: { item: Visit }) => (
    <Card
      style={styles.card}
      onPress={() => navigation.navigate('VisitDetail', { visitId: item.id })}
    >
      <Card.Title
        title={item.customer_name || 'Unknown Customer'}
        subtitle={new Date(item.check_in_time).toLocaleString()}
        left={(props) => (
          <IconButton
            {...props}
            icon={item.status === 'checked_in' ? 'clock-check' : 'check-circle'}
          />
        )}
        right={(props) => (
          <IconButton
            {...props}
            icon={getSyncStatusIcon(item.sync_status)}
            iconColor={getSyncStatusColor(item.sync_status)}
          />
        )}
      />
      <Card.Content>
        <View style={styles.chipContainer}>
          <Chip
            icon={item.status === 'checked_in' ? 'login' : 'logout'}
            style={[
              styles.statusChip,
              item.status === 'checked_in' ? styles.activeChip : styles.completedChip,
            ]}
          >
            {item.status === 'checked_in' ? 'Active' : 'Completed'}
          </Chip>
          <Chip icon="clock-outline" style={styles.durationChip}>
            {calculateDuration(item.check_in_time, item.check_out_time)}
          </Chip>
        </View>
        
        <View style={styles.locationContainer}>
          <Text variant="bodySmall" style={styles.locationText}>
            Check-in: {item.check_in_latitude.toFixed(6)}, {item.check_in_longitude.toFixed(6)}
          </Text>
          {item.check_out_latitude && item.check_out_longitude && (
            <Text variant="bodySmall" style={styles.locationText}>
              Check-out: {item.check_out_latitude.toFixed(6)}, {item.check_out_longitude.toFixed(6)}
            </Text>
          )}
        </View>

        {item.notes && (
          <Text variant="bodySmall" style={styles.notes}>
            Notes: {item.notes}
          </Text>
        )}
      </Card.Content>
    </Card>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <IconButton icon="map-marker-off" size={64} />
      <Text variant="titleMedium" style={styles.emptyTitle}>
        No Visits Found
      </Text>
      <Text variant="bodyMedium" style={styles.emptyText}>
        Start visiting customers to see your visit history here
      </Text>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading visits...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder="Search by customer name or visit ID"
        onChangeText={setSearchQuery}
        value={searchQuery}
        style={styles.searchBar}
      />

      <View style={styles.filterContainer}>
        <Chip
          selected={statusFilter === 'all'}
          onPress={() => setStatusFilter('all')}
          style={styles.filterChip}
        >
          All ({visits.length})
        </Chip>
        <Chip
          selected={statusFilter === 'checked_in'}
          onPress={() => setStatusFilter('checked_in')}
          style={styles.filterChip}
        >
          Active ({visits.filter((v) => v.status === 'checked_in').length})
        </Chip>
        <Chip
          selected={statusFilter === 'checked_out'}
          onPress={() => setStatusFilter('checked_out')}
          style={styles.filterChip}
        >
          Completed ({visits.filter((v) => v.status === 'checked_out').length})
        </Chip>
      </View>

      <FlatList
        data={filteredVisits}
        renderItem={renderVisitCard}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      />

      <FAB
        icon="plus"
        style={styles.fab}
        onPress={() => navigation.navigate('CustomerSelect', { mode: 'visit' })}
        label="New Visit"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
  },
  searchBar: {
    margin: 10,
    elevation: 2,
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 8,
  },
  filterChip: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 80,
  },
  card: {
    margin: 10,
    elevation: 2,
  },
  chipContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  statusChip: {
    flex: 1,
  },
  activeChip: {
    backgroundColor: '#4CAF50',
  },
  completedChip: {
    backgroundColor: '#2196F3',
  },
  durationChip: {
    flex: 1,
  },
  locationContainer: {
    marginTop: 5,
  },
  locationText: {
    color: '#666',
    marginTop: 2,
  },
  notes: {
    marginTop: 10,
    fontStyle: 'italic',
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyTitle: {
    marginTop: 10,
    marginBottom: 5,
  },
  emptyText: {
    textAlign: 'center',
    color: '#666',
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
  },
});
