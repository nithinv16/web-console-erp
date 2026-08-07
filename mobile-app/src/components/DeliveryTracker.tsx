/**
 * Delivery Tracker Component
 * 
 * Displays real-time delivery status with estimated delivery time
 * and progress tracking
 */

import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Card, ProgressBar, Chip, Icon } from 'react-native-paper';
import { deliveryNotificationService } from '../services/deliveryNotificationService';

interface DeliveryTrackerProps {
  orderId: number;
  currentStatus: 'pending' | 'dispatched' | 'in_transit' | 'nearby' | 'delivered' | 'failed';
  estimatedDeliveryTime?: Date;
  currentLocation?: {
    latitude: number;
    longitude: number;
  };
  destinationLocation?: {
    latitude: number;
    longitude: number;
  };
}

export default function DeliveryTracker({
  orderId,
  currentStatus,
  estimatedDeliveryTime,
  currentLocation,
  destinationLocation,
}: DeliveryTrackerProps) {
  const [progress, setProgress] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState<string>('');
  const [distanceRemaining, setDistanceRemaining] = useState<number>(0);

  useEffect(() => {
    updateProgress();
    updateTimeRemaining();
    
    // Update every minute
    const interval = setInterval(() => {
      updateTimeRemaining();
    }, 60000);

    return () => clearInterval(interval);
  }, [currentStatus, estimatedDeliveryTime, currentLocation, destinationLocation]);

  const updateProgress = () => {
    const statusProgress = {
      pending: 0,
      dispatched: 0.25,
      in_transit: 0.5,
      nearby: 0.75,
      delivered: 1,
      failed: 0,
    };
    setProgress(statusProgress[currentStatus] || 0);
  };

  const updateTimeRemaining = () => {
    if (!estimatedDeliveryTime) {
      setTimeRemaining('Calculating...');
      return;
    }

    const now = new Date();
    const eta = new Date(estimatedDeliveryTime);
    const diffMs = eta.getTime() - now.getTime();

    if (diffMs <= 0) {
      setTimeRemaining('Arriving now');
      return;
    }

    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const remainingMins = diffMins % 60;

    if (diffHours > 0) {
      setTimeRemaining(`${diffHours}h ${remainingMins}m`);
    } else {
      setTimeRemaining(`${diffMins} min`);
    }

    // Calculate distance if locations available
    if (currentLocation && destinationLocation) {
      const distance = deliveryNotificationService['calculateDistance'](
        currentLocation.latitude,
        currentLocation.longitude,
        destinationLocation.latitude,
        destinationLocation.longitude
      );
      setDistanceRemaining(Math.round(distance * 10) / 10);
    }
  };

  const getStatusInfo = () => {
    switch (currentStatus) {
      case 'pending':
        return {
          label: 'Order Pending',
          icon: 'clock-outline',
          color: '#FFA500',
          description: 'Your order is being prepared',
        };
      case 'dispatched':
        return {
          label: 'Dispatched',
          icon: 'package-variant',
          color: '#2196F3',
          description: 'Your order has been dispatched',
        };
      case 'in_transit':
        return {
          label: 'Out for Delivery',
          icon: 'truck-delivery',
          color: '#2196F3',
          description: 'Your order is on the way',
        };
      case 'nearby':
        return {
          label: 'Nearby',
          icon: 'map-marker-radius',
          color: '#FF9800',
          description: 'Delivery partner is nearby',
        };
      case 'delivered':
        return {
          label: 'Delivered',
          icon: 'check-circle',
          color: '#4CAF50',
          description: 'Your order has been delivered',
        };
      case 'failed':
        return {
          label: 'Delivery Failed',
          icon: 'alert-circle',
          color: '#F44336',
          description: 'Unable to deliver',
        };
      default:
        return {
          label: 'Unknown',
          icon: 'help-circle',
          color: '#757575',
          description: 'Status unknown',
        };
    }
  };

  const statusInfo = getStatusInfo();

  return (
    <Card style={styles.card}>
      <Card.Content>
        <View style={styles.header}>
          <View style={styles.statusContainer}>
            <Icon source={statusInfo.icon} size={32} color={statusInfo.color} />
            <View style={styles.statusText}>
              <Text style={styles.statusLabel}>{statusInfo.label}</Text>
              <Text style={styles.statusDescription}>{statusInfo.description}</Text>
            </View>
          </View>
          <Chip
            mode="flat"
            style={{ backgroundColor: statusInfo.color }}
            textStyle={{ color: '#fff' }}
          >
            Order #{orderId}
          </Chip>
        </View>

        {currentStatus !== 'delivered' && currentStatus !== 'failed' && (
          <>
            <View style={styles.progressContainer}>
              <ProgressBar
                progress={progress}
                color={statusInfo.color}
                style={styles.progressBar}
              />
            </View>

            {estimatedDeliveryTime && (
              <View style={styles.etaContainer}>
                <View style={styles.etaRow}>
                  <Icon source="clock-outline" size={20} color="#666" />
                  <Text style={styles.etaLabel}>Estimated Arrival:</Text>
                  <Text style={styles.etaValue}>{timeRemaining}</Text>
                </View>
                <Text style={styles.etaTime}>
                  {new Date(estimatedDeliveryTime).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </Text>
              </View>
            )}

            {distanceRemaining > 0 && (
              <View style={styles.distanceContainer}>
                <Icon source="map-marker-distance" size={20} color="#666" />
                <Text style={styles.distanceText}>
                  {distanceRemaining} km away
                </Text>
              </View>
            )}
          </>
        )}

        {currentStatus === 'delivered' && (
          <View style={styles.deliveredContainer}>
            <Icon source="check-circle" size={48} color="#4CAF50" />
            <Text style={styles.deliveredText}>
              Delivered Successfully!
            </Text>
          </View>
        )}

        {currentStatus === 'failed' && (
          <View style={styles.failedContainer}>
            <Icon source="alert-circle" size={48} color="#F44336" />
            <Text style={styles.failedText}>
              Delivery attempt failed. We'll contact you to reschedule.
            </Text>
          </View>
        )}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    margin: 16,
    elevation: 4,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  statusText: {
    marginLeft: 12,
    flex: 1,
  },
  statusLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
  statusDescription: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  progressContainer: {
    marginVertical: 16,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
  },
  etaContainer: {
    backgroundColor: '#f5f5f5',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  etaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  etaLabel: {
    fontSize: 14,
    color: '#666',
    marginLeft: 8,
  },
  etaValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2196F3',
    marginLeft: 8,
  },
  etaTime: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
    marginTop: 4,
  },
  distanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  distanceText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 8,
  },
  deliveredContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  deliveredText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#4CAF50',
    marginTop: 12,
  },
  failedContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  failedText: {
    fontSize: 16,
    color: '#F44336',
    marginTop: 12,
    textAlign: 'center',
  },
});
