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
  ProgressBar,
  Chip,
  List,
  IconButton,
} from 'react-native-paper';
import * as Location from 'expo-location';
import { database } from '../database/database';
import { syncService } from '../services/syncService';
import { deliveryNotificationService } from '../services/deliveryNotificationService';

interface RouteStop {
  id: number;
  order_id: number;
  customer_name: string;
  customer_address: string;
  customer_phone: string;
  customer_lat: number;
  customer_lng: number;
  status: 'pending' | 'in_transit' | 'delivered' | 'failed';
  sequence: number;
  distance_from_current: number;
  estimated_arrival: string;
}

export default function DeliveryRouteScreen({ route, navigation }: any) {
  const { deliveryId, route: routeIds } = route.params || {};
  
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [currentLocation, setCurrentLocation] = useState<Location.LocationObject | null>(null);
  const [currentStopIndex, setCurrentStopIndex] = useState(0);
  const [tracking, setTracking] = useState(false);

  useEffect(() => {
    loadRoute();
    startLocationTracking();

    return () => {
      stopLocationTracking();
    };
  }, []);

  const loadRoute = async () => {
    try {
      const db = await database.getDatabase();
      
      let query = `
        SELECT 
          o.id,
          o.id as order_id,
          c.name as customer_name,
          c.address as customer_address,
          c.phone as customer_phone,
          c.latitude as customer_lat,
          c.longitude as customer_lng,
          o.status,
          COALESCE(o.delivery_sequence, 1) as sequence
        FROM orders o
        JOIN customers c ON o.customer_id = c.id
        WHERE o.status IN ('pending', 'in_transit')
      `;

      if (routeIds && routeIds.length > 0) {
        query += ` AND o.id IN (${routeIds.join(',')})`;
      }

      query += ` ORDER BY o.delivery_sequence ASC, o.order_date ASC`;

      const result = await db.getAllAsync<RouteStop>(query);
      setStops(result);

      // Find current stop (first non-delivered)
      const currentIndex = result.findIndex(s => s.status !== 'delivered');
      setCurrentStopIndex(currentIndex >= 0 ? currentIndex : 0);
    } catch (error) {
      console.error('Error loading route:', error);
      Alert.alert('Error', 'Failed to load route');
    }
  };

  const startLocationTracking = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required for delivery tracking');
        return;
      }

      setTracking(true);

      // Get initial location
      const location = await Location.getCurrentPositionAsync({});
      setCurrentLocation(location);

      // Start watching location
      await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 10000, // Update every 10 seconds
          distanceInterval: 50, // Or every 50 meters
        },
        (newLocation) => {
          setCurrentLocation(newLocation);
          updateDistances(newLocation);
        }
      );
    } catch (error) {
      console.error('Error starting location tracking:', error);
      Alert.alert('Error', 'Failed to start location tracking');
    }
  };

  const stopLocationTracking = () => {
    setTracking(false);
  };

  const updateDistances = async (location: Location.LocationObject) => {
    const updatedStops = stops.map(stop => {
      const distance = calculateDistance(
        location.coords.latitude,
        location.coords.longitude,
        stop.customer_lat,
        stop.customer_lng
      );

      return {
        ...stop,
        distance_from_current: distance,
      };
    });

    setStops(updatedStops);

    // Check if we should send "nearby" notification for current stop
    if (currentStop && currentStop.status === 'in_transit') {
      const distance = calculateDistance(
        location.coords.latitude,
        location.coords.longitude,
        currentStop.customer_lat,
        currentStop.customer_lng
      );

      // Calculate minutes away (assuming 30 km/h average speed)
      const minutesAway = Math.round((distance / 30) * 60);

      // Send "nearby" notification if within 10 minutes
      const shouldSend = await deliveryNotificationService.shouldSendNearbyNotification(
        currentStop.order_id,
        minutesAway
      );

      if (shouldSend) {
        await deliveryNotificationService.notifyNearby(
          currentStop.order_id,
          currentStop.customer_phone,
          minutesAway,
          {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          }
        );
      }
    }
  };

  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number => {
    const R = 6371;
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

  const navigateToStop = (stop: RouteStop) => {
    // Open navigation app
    const url = `https://www.google.com/maps/dir/?api=1&destination=${stop.customer_lat},${stop.customer_lng}`;
    // In a real app, use Linking.openURL(url)
    Alert.alert('Navigate', `Navigate to ${stop.customer_name}`);
  };

  const startDelivery = async (stop: RouteStop) => {
    try {
      const db = await database.getDatabase();
      await db.runAsync(
        'UPDATE orders SET status = ? WHERE id = ?',
        ['in_transit', stop.order_id]
      );

      await syncService.addToSyncQueue(
        'order',
        stop.order_id,
        'update',
        { status: 'in_transit' }
      );

      // Calculate estimated delivery time
      if (currentLocation) {
        const estimatedTime = await deliveryNotificationService.calculateEstimatedDeliveryTime(
          {
            latitude: currentLocation.coords.latitude,
            longitude: currentLocation.coords.longitude,
          },
          {
            latitude: stop.customer_lat,
            longitude: stop.customer_lng,
          }
        );

        // Send "Out for Delivery" notification
        await deliveryNotificationService.notifyOutForDelivery(
          stop.order_id,
          stop.customer_phone,
          estimatedTime,
          {
            latitude: currentLocation.coords.latitude,
            longitude: currentLocation.coords.longitude,
          }
        );
      }

      await loadRoute();
    } catch (error) {
      console.error('Error starting delivery:', error);
      Alert.alert('Error', 'Failed to start delivery');
    }
  };

  const completeDelivery = (stop: RouteStop) => {
    navigation.navigate('ProofOfDelivery', {
      orderId: stop.order_id,
      customerName: stop.customer_name,
    });
  };

  const skipDelivery = async (stop: RouteStop) => {
    Alert.alert(
      'Skip Delivery',
      'Why are you skipping this delivery?',
      [
        {
          text: 'Customer Not Available',
          onPress: () => markDeliveryFailed(stop, 'Customer not available'),
        },
        {
          text: 'Wrong Address',
          onPress: () => markDeliveryFailed(stop, 'Wrong address'),
        },
        {
          text: 'Customer Refused',
          onPress: () => markDeliveryFailed(stop, 'Customer refused'),
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ]
    );
  };

  const markDeliveryFailed = async (stop: RouteStop, reason: string) => {
    try {
      const db = await database.getDatabase();
      await db.runAsync(
        'UPDATE orders SET status = ?, delivery_notes = ? WHERE id = ?',
        ['failed', reason, stop.order_id]
      );

      await syncService.addToSyncQueue(
        'order',
        stop.order_id,
        'update',
        { status: 'failed', delivery_notes: reason }
      );

      await loadRoute();
    } catch (error) {
      console.error('Error marking delivery as failed:', error);
      Alert.alert('Error', 'Failed to update delivery status');
    }
  };

  const getProgress = () => {
    const delivered = stops.filter(s => s.status === 'delivered').length;
    return stops.length > 0 ? delivered / stops.length : 0;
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

  const currentStop = stops[currentStopIndex];

  return (
    <View style={styles.container}>
      <Card style={styles.progressCard}>
        <Card.Content>
          <Text style={styles.progressTitle}>Route Progress</Text>
          <ProgressBar
            progress={getProgress()}
            color="#4CAF50"
            style={styles.progressBar}
          />
          <Text style={styles.progressText}>
            {stops.filter(s => s.status === 'delivered').length} of {stops.length} delivered
          </Text>
        </Card.Content>
      </Card>

      {currentStop && (
        <Card style={styles.currentStopCard}>
          <Card.Content>
            <View style={styles.currentStopHeader}>
              <Text style={styles.currentStopTitle}>Current Stop</Text>
              <Chip
                mode="flat"
                style={{ backgroundColor: getStatusColor(currentStop.status) }}
                textStyle={{ color: '#fff' }}
              >
                {currentStop.sequence}
              </Chip>
            </View>

            <Text style={styles.customerName}>{currentStop.customer_name}</Text>
            <Text style={styles.address}>{currentStop.customer_address}</Text>
            <Text style={styles.phone}>{currentStop.customer_phone}</Text>

            {currentLocation && (
              <Text style={styles.distance}>
                {currentStop.distance_from_current?.toFixed(1) || '0.0'} km away
              </Text>
            )}

            <View style={styles.actionButtons}>
              <Button
                mode="outlined"
                onPress={() => navigateToStop(currentStop)}
                style={styles.actionButton}
                icon="navigation"
              >
                Navigate
              </Button>
              
              {currentStop.status === 'pending' && (
                <Button
                  mode="contained"
                  onPress={() => startDelivery(currentStop)}
                  style={styles.actionButton}
                >
                  Start
                </Button>
              )}

              {currentStop.status === 'in_transit' && (
                <>
                  <Button
                    mode="contained"
                    onPress={() => completeDelivery(currentStop)}
                    style={styles.actionButton}
                  >
                    Deliver
                  </Button>
                  <Button
                    mode="outlined"
                    onPress={() => skipDelivery(currentStop)}
                    style={styles.actionButton}
                  >
                    Skip
                  </Button>
                </>
              )}
            </View>
          </Card.Content>
        </Card>
      )}

      <ScrollView style={styles.scrollView}>
        <Text style={styles.sectionTitle}>All Stops</Text>
        
        {stops.map((stop, index) => (
          <Card
            key={stop.id}
            style={[
              styles.stopCard,
              index === currentStopIndex && styles.currentStopHighlight,
            ]}
          >
            <Card.Content>
              <View style={styles.stopHeader}>
                <View style={styles.stopInfo}>
                  <Chip
                    mode="flat"
                    style={{ backgroundColor: getStatusColor(stop.status) }}
                    textStyle={{ color: '#fff', fontSize: 12 }}
                  >
                    {stop.sequence}
                  </Chip>
                  <Text style={styles.stopName}>{stop.customer_name}</Text>
                </View>
                
                {stop.status === 'delivered' && (
                  <IconButton icon="check-circle" iconColor="#4CAF50" size={24} />
                )}
              </View>

              <Text style={styles.stopAddress} numberOfLines={1}>
                {stop.customer_address}
              </Text>

              {currentLocation && stop.distance_from_current !== undefined && (
                <Text style={styles.stopDistance}>
                  {stop.distance_from_current.toFixed(1)} km away
                </Text>
              )}
            </Card.Content>
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  progressCard: {
    margin: 16,
    elevation: 2,
  },
  progressTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
  },
  progressText: {
    marginTop: 8,
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  currentStopCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    elevation: 4,
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  currentStopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  currentStopTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2196F3',
    textTransform: 'uppercase',
  },
  customerName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 4,
  },
  address: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  phone: {
    fontSize: 14,
    color: '#2196F3',
    marginBottom: 8,
  },
  distance: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4CAF50',
    marginBottom: 12,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  actionButton: {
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
  currentStopHighlight: {
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  stopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  stopInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  stopName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    flex: 1,
  },
  stopAddress: {
    fontSize: 14,
    color: '#666',
  },
  stopDistance: {
    fontSize: 12,
    color: '#2196F3',
    marginTop: 4,
  },
});
