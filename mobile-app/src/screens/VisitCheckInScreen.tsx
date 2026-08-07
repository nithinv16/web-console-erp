import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
  Platform,
} from 'react-native';
import {
  Text,
  Button,
  Card,
  ActivityIndicator,
  Chip,
  Divider,
  IconButton,
} from 'react-native-paper';
import * as Location from 'expo-location';
import { database } from '../database/database';
import { syncService } from '../services/syncService';

interface Customer {
  id: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

interface Visit {
  id: string;
  customer_id: string;
  check_in_time: string;
  check_in_latitude: number;
  check_in_longitude: number;
  check_out_time: string | null;
  check_out_latitude: number | null;
  check_out_longitude: number | null;
  status: 'checked_in' | 'checked_out';
  notes: string | null;
}

export default function VisitCheckInScreen({ route, navigation }: any) {
  const { customerId } = route.params;
  
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [currentVisit, setCurrentVisit] = useState<Visit | null>(null);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);

  useEffect(() => {
    loadData();
  }, [customerId]);

  const loadData = async () => {
    try {
      setLoading(true);

      // Request location permissions
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Denied',
          'Location permission is required for check-in/check-out'
        );
        navigation.goBack();
        return;
      }

      // Get current location
      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLocation(currentLocation);

      // Load customer data
      const db = await database.getDatabase();
      const customerResult = await db.getAllAsync<Customer>(
        'SELECT * FROM customers WHERE id = ?',
        [customerId]
      );

      if (customerResult.length > 0) {
        const cust = customerResult[0];
        setCustomer(cust);

        // Calculate distance if customer has location
        if (cust.latitude && cust.longitude) {
          const dist = calculateDistance(
            currentLocation.coords.latitude,
            currentLocation.coords.longitude,
            cust.latitude,
            cust.longitude
          );
          setDistance(dist);
        }
      }

      // Check for active visit
      const visitResult = await db.getAllAsync<Visit>(
        `SELECT * FROM visits 
         WHERE customer_id = ? AND status = 'checked_in' 
         ORDER BY check_in_time DESC LIMIT 1`,
        [customerId]
      );

      if (visitResult.length > 0) {
        setCurrentVisit(visitResult[0]);
      }
    } catch (error) {
      console.error('Error loading data:', error);
      Alert.alert('Error', 'Failed to load customer data');
    } finally {
      setLoading(false);
    }
  };

  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number => {
    // Haversine formula to calculate distance in meters
    const R = 6371e3; // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Distance in meters
  };

  const handleCheckIn = async () => {
    if (!location || !customer) return;

    try {
      setCheckingIn(true);

      // Verify location if customer has coordinates
      if (customer.latitude && customer.longitude && distance !== null) {
        if (distance > 500) {
          // More than 500 meters away
          Alert.alert(
            'Location Warning',
            `You are ${Math.round(distance)}m away from the customer location. Do you want to proceed?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Proceed',
                onPress: () => performCheckIn(),
              },
            ]
          );
          return;
        }
      }

      await performCheckIn();
    } catch (error) {
      console.error('Error checking in:', error);
      Alert.alert('Error', 'Failed to check in');
    } finally {
      setCheckingIn(false);
    }
  };

  const performCheckIn = async () => {
    if (!location || !customer) return;

    try {
      const db = await database.getDatabase();
      const visitId = `visit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const now = new Date().toISOString();

      // Create visit record
      await db.runAsync(
        `INSERT INTO visits (
          id, customer_id, check_in_time, check_in_latitude, check_in_longitude,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          visitId,
          customer.id,
          now,
          location.coords.latitude,
          location.coords.longitude,
          'checked_in',
          now,
          now,
        ]
      );

      // Add to sync queue
      await syncService.addToSyncQueue('visit', visitId, 'create', {
        customer_id: customer.id,
        check_in_time: now,
        check_in_latitude: location.coords.latitude,
        check_in_longitude: location.coords.longitude,
        status: 'checked_in',
      });

      // Reload data
      await loadData();

      Alert.alert('Success', 'Checked in successfully');
    } catch (error) {
      console.error('Error performing check-in:', error);
      throw error;
    }
  };

  const handleCheckOut = async () => {
    if (!location || !currentVisit) return;

    try {
      setCheckingIn(true);

      const db = await database.getDatabase();
      const now = new Date().toISOString();

      // Update visit record
      await db.runAsync(
        `UPDATE visits SET 
          check_out_time = ?,
          check_out_latitude = ?,
          check_out_longitude = ?,
          status = ?,
          updated_at = ?
         WHERE id = ?`,
        [
          now,
          location.coords.latitude,
          location.coords.longitude,
          'checked_out',
          now,
          currentVisit.id,
        ]
      );

      // Add to sync queue
      await syncService.addToSyncQueue('visit', currentVisit.id, 'update', {
        check_out_time: now,
        check_out_latitude: location.coords.latitude,
        check_out_longitude: location.coords.longitude,
        status: 'checked_out',
      });

      Alert.alert('Success', 'Checked out successfully', [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]);
    } catch (error) {
      console.error('Error checking out:', error);
      Alert.alert('Error', 'Failed to check out');
    } finally {
      setCheckingIn(false);
    }
  };

  const refreshLocation = async () => {
    try {
      setLoading(true);
      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLocation(currentLocation);

      if (customer?.latitude && customer?.longitude) {
        const dist = calculateDistance(
          currentLocation.coords.latitude,
          currentLocation.coords.longitude,
          customer.latitude,
          customer.longitude
        );
        setDistance(dist);
      }
    } catch (error) {
      console.error('Error refreshing location:', error);
      Alert.alert('Error', 'Failed to refresh location');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (!customer) {
    return (
      <View style={styles.centerContainer}>
        <Text>Customer not found</Text>
        <Button mode="contained" onPress={() => navigation.goBack()}>
          Go Back
        </Button>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Card style={styles.card}>
        <Card.Title
          title={customer.name}
          subtitle="Customer Information"
          left={(props) => <IconButton {...props} icon="account" />}
        />
        <Card.Content>
          <Text variant="bodyMedium">{customer.address}</Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Title
          title="Current Location"
          subtitle="Your GPS coordinates"
          left={(props) => <IconButton {...props} icon="map-marker" />}
          right={(props) => (
            <IconButton
              {...props}
              icon="refresh"
              onPress={refreshLocation}
              disabled={loading}
            />
          )}
        />
        <Card.Content>
          {location && (
            <>
              <Text variant="bodyMedium">
                Latitude: {location.coords.latitude.toFixed(6)}
              </Text>
              <Text variant="bodyMedium">
                Longitude: {location.coords.longitude.toFixed(6)}
              </Text>
              <Text variant="bodySmall" style={styles.accuracy}>
                Accuracy: ±{Math.round(location.coords.accuracy || 0)}m
              </Text>
            </>
          )}
        </Card.Content>
      </Card>

      {distance !== null && (
        <Card style={styles.card}>
          <Card.Content>
            <View style={styles.distanceContainer}>
              <Text variant="titleMedium">Distance from Customer</Text>
              <Chip
                icon="map-marker-distance"
                style={[
                  styles.distanceChip,
                  distance > 500 ? styles.distanceWarning : styles.distanceOk,
                ]}
              >
                {Math.round(distance)}m
              </Chip>
            </View>
            {distance > 500 && (
              <Text variant="bodySmall" style={styles.warningText}>
                You are more than 500m away from the customer location
              </Text>
            )}
          </Card.Content>
        </Card>
      )}

      {currentVisit ? (
        <Card style={styles.card}>
          <Card.Title
            title="Active Visit"
            subtitle="Currently checked in"
            left={(props) => <IconButton {...props} icon="clock-check" />}
          />
          <Card.Content>
            <Text variant="bodyMedium">
              Check-in Time:{' '}
              {new Date(currentVisit.check_in_time).toLocaleString()}
            </Text>
            <Text variant="bodySmall" style={styles.coordinates}>
              Location: {currentVisit.check_in_latitude.toFixed(6)},{' '}
              {currentVisit.check_in_longitude.toFixed(6)}
            </Text>
          </Card.Content>
          <Card.Actions>
            <Button
              mode="contained"
              onPress={handleCheckOut}
              loading={checkingIn}
              disabled={checkingIn}
              icon="logout"
            >
              Check Out
            </Button>
          </Card.Actions>
        </Card>
      ) : (
        <Card style={styles.card}>
          <Card.Title
            title="Check In"
            subtitle="Start your visit"
            left={(props) => <IconButton {...props} icon="login" />}
          />
          <Card.Content>
            <Text variant="bodyMedium">
              Ready to check in at this customer location?
            </Text>
          </Card.Content>
          <Card.Actions>
            <Button
              mode="contained"
              onPress={handleCheckIn}
              loading={checkingIn}
              disabled={checkingIn || !location}
              icon="login"
            >
              Check In
            </Button>
          </Card.Actions>
        </Card>
      )}

      <View style={styles.bottomSpacing} />
    </ScrollView>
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
    padding: 20,
  },
  loadingText: {
    marginTop: 10,
  },
  card: {
    margin: 10,
    elevation: 2,
  },
  accuracy: {
    marginTop: 5,
    color: '#666',
  },
  distanceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  distanceChip: {
    marginLeft: 10,
  },
  distanceOk: {
    backgroundColor: '#4CAF50',
  },
  distanceWarning: {
    backgroundColor: '#FF9800',
  },
  warningText: {
    marginTop: 10,
    color: '#FF9800',
  },
  coordinates: {
    marginTop: 5,
    color: '#666',
  },
  bottomSpacing: {
    height: 20,
  },
});
