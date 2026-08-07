import React, { useState, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import {
  Text,
  Card,
  Button,
  List,
  Chip,
  ActivityIndicator,
  IconButton,
} from 'react-native-paper';
import { database } from '../database/database';
import { routeOptimizationService } from '../services/routeOptimizationService';

interface DeliveryStop {
  id: number;
  order_id: number;
  customer_name: string;
  customer_address: string;
  customer_lat: number;
  customer_lng: number;
  distance_from_previous: number;
  estimated_time: number;
  sequence: number;
}

export default function RouteOptimizationScreen({ navigation }: any) {
  const [loading, setLoading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [route, setRoute] = useState<DeliveryStop[]>([]);
  const [totalDistance, setTotalDistance] = useState(0);
  const [totalTime, setTotalTime] = useState(0);

  useEffect(() => {
    loadPendingDeliveries();
  }, []);

  const loadPendingDeliveries = async () => {
    setLoading(true);
    try {
      const db = await database.getDatabase();
      
      const deliveries = await db.getAllAsync<any>(`
        SELECT 
          o.id,
          o.id as order_id,
          c.name as customer_name,
          c.address as customer_address,
          c.latitude as customer_lat,
          c.longitude as customer_lng
        FROM orders o
        JOIN customers c ON o.customer_id = c.id
        WHERE o.status = 'pending'
          AND c.latitude IS NOT NULL
          AND c.longitude IS NOT NULL
        ORDER BY o.order_date ASC
      `);

      // Set initial route (unoptimized)
      const initialRoute = deliveries.map((d, index) => ({
        ...d,
        distance_from_previous: 0,
        estimated_time: 0,
        sequence: index + 1,
      }));

      setRoute(initialRoute);
      calculateRouteMetrics(initialRoute);
    } catch (error) {
      console.error('Error loading deliveries:', error);
      Alert.alert('Error', 'Failed to load deliveries');
    } finally {
      setLoading(false);
    }
  };

  const calculateRouteMetrics = (stops: DeliveryStop[]) => {
    let distance = 0;
    let time = 0;

    for (let i = 1; i < stops.length; i++) {
      const prev = stops[i - 1];
      const curr = stops[i];
      
      // Calculate distance using Haversine formula
      const d = calculateDistance(
        prev.customer_lat,
        prev.customer_lng,
        curr.customer_lat,
        curr.customer_lng
      );
      
      distance += d;
      time += d / 40; // Assume 40 km/h average speed
      time += 15; // Add 15 minutes per stop
    }

    setTotalDistance(distance);
    setTotalTime(time);
  };

  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number => {
    const R = 6371; // Earth's radius in km
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const toRad = (degrees: number): number => {
    return (degrees * Math.PI) / 180;
  };

  const optimizeRoute = async () => {
    if (route.length < 2) {
      Alert.alert('Info', 'Need at least 2 deliveries to optimize route');
      return;
    }

    setOptimizing(true);
    try {
      // Use nearest neighbor algorithm for route optimization
      const optimized = await routeOptimizationService.optimizeRoute(route);
      
      // Update sequence numbers
      const updatedRoute = optimized.map((stop, index) => ({
        ...stop,
        sequence: index + 1,
      }));

      setRoute(updatedRoute);
      calculateRouteMetrics(updatedRoute);

      Alert.alert(
        'Route Optimized',
        `Route has been optimized. Distance: ${totalDistance.toFixed(1)} km, Time: ${Math.round(totalTime)} min`
      );
    } catch (error) {
      console.error('Error optimizing route:', error);
      Alert.alert('Error', 'Failed to optimize route');
    } finally {
      setOptimizing(false);
    }
  };

  const startRoute = async () => {
    if (route.length === 0) {
      Alert.alert('Info', 'No deliveries in route');
      return;
    }

    try {
      // Save optimized route to database
      const db = await database.getDatabase();
      
      for (const stop of route) {
        await db.runAsync(
          'UPDATE orders SET delivery_sequence = ? WHERE id = ?',
          [stop.sequence, stop.order_id]
        );
      }

      navigation.navigate('DeliveryRoute', {
        route: route.map(s => s.order_id),
      });
    } catch (error) {
      console.error('Error starting route:', error);
      Alert.alert('Error', 'Failed to start route');
    }
  };

  const moveStop = (index: number, direction: 'up' | 'down') => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === route.length - 1)
    ) {
      return;
    }

    const newRoute = [...route];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    
    [newRoute[index], newRoute[targetIndex]] = [
      newRoute[targetIndex],
      newRoute[index],
    ];

    // Update sequence numbers
    const updatedRoute = newRoute.map((stop, i) => ({
      ...stop,
      sequence: i + 1,
    }));

    setRoute(updatedRoute);
    calculateRouteMetrics(updatedRoute);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading deliveries...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Card style={styles.summaryCard}>
        <Card.Content>
          <Text style={styles.summaryTitle}>Route Summary</Text>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Stops</Text>
              <Text style={styles.summaryValue}>{route.length}</Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Distance</Text>
              <Text style={styles.summaryValue}>
                {totalDistance.toFixed(1)} km
              </Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Est. Time</Text>
              <Text style={styles.summaryValue}>
                {Math.round(totalTime)} min
              </Text>
            </View>
          </View>

          <View style={styles.buttonRow}>
            <Button
              mode="contained"
              onPress={optimizeRoute}
              loading={optimizing}
              disabled={optimizing || route.length < 2}
              style={styles.button}
            >
              Optimize Route
            </Button>
            <Button
              mode="contained"
              onPress={startRoute}
              disabled={route.length === 0}
              style={styles.button}
            >
              Start Route
            </Button>
          </View>
        </Card.Content>
      </Card>

      <ScrollView style={styles.scrollView}>
        <Text style={styles.sectionTitle}>Delivery Stops</Text>
        
        {route.map((stop, index) => (
          <Card key={stop.id} style={styles.stopCard}>
            <Card.Content>
              <View style={styles.stopHeader}>
                <Chip mode="flat" style={styles.sequenceChip}>
                  {stop.sequence}
                </Chip>
                <View style={styles.stopActions}>
                  <IconButton
                    icon="arrow-up"
                    size={20}
                    onPress={() => moveStop(index, 'up')}
                    disabled={index === 0}
                  />
                  <IconButton
                    icon="arrow-down"
                    size={20}
                    onPress={() => moveStop(index, 'down')}
                    disabled={index === route.length - 1}
                  />
                </View>
              </View>

              <Text style={styles.stopName}>{stop.customer_name}</Text>
              <Text style={styles.stopAddress} numberOfLines={2}>
                {stop.customer_address}
              </Text>

              {index > 0 && (
                <View style={styles.distanceInfo}>
                  <Text style={styles.distanceText}>
                    {calculateDistance(
                      route[index - 1].customer_lat,
                      route[index - 1].customer_lng,
                      stop.customer_lat,
                      stop.customer_lng
                    ).toFixed(1)}{' '}
                    km from previous stop
                  </Text>
                </View>
              )}
            </Card.Content>
          </Card>
        ))}

        {route.length === 0 && (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              No pending deliveries with GPS coordinates
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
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
  summaryCard: {
    margin: 16,
    elevation: 2,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginHorizontal: 16,
    marginBottom: 8,
    color: '#333',
  },
  stopCard: {
    marginHorizontal: 16,
    marginBottom: 8,
    elevation: 1,
  },
  stopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sequenceChip: {
    backgroundColor: '#2196F3',
  },
  stopActions: {
    flexDirection: 'row',
  },
  stopName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 4,
  },
  stopAddress: {
    fontSize: 14,
    color: '#666',
  },
  distanceInfo: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  distanceText: {
    fontSize: 12,
    color: '#2196F3',
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
});
