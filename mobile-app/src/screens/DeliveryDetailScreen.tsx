import React, { useState, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Alert,
  Linking,
} from 'react-native';
import {
  Text,
  Card,
  Button,
  List,
  Chip,
  Divider,
} from 'react-native-paper';
import { database } from '../database/database';
import DeliveryTracker from '../components/DeliveryTracker';

interface DeliveryDetail {
  id: number;
  order_id: number;
  customer_name: string;
  customer_address: string;
  customer_phone: string;
  customer_email: string;
  customer_lat: number | null;
  customer_lng: number | null;
  order_date: string;
  delivery_date: string | null;
  status: string;
  total_amount: number;
  items: OrderItem[];
}

interface OrderItem {
  id: number;
  product_name: string;
  quantity: number;
  unit_price: number;
  total: number;
}

export default function DeliveryDetailScreen({ route, navigation }: any) {
  const { deliveryId } = route.params;
  const [delivery, setDelivery] = useState<DeliveryDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDeliveryDetail();
  }, []);

  const loadDeliveryDetail = async () => {
    try {
      const db = await database.getDatabase();
      
      // Get order details
      const orderResult = await db.getAllAsync<any>(`
        SELECT 
          o.id,
          o.id as order_id,
          c.name as customer_name,
          c.address as customer_address,
          c.phone as customer_phone,
          c.email as customer_email,
          c.latitude as customer_lat,
          c.longitude as customer_lng,
          o.order_date,
          o.delivered_at as delivery_date,
          o.status,
          SUM(oi.quantity * oi.unit_price) as total_amount
        FROM orders o
        JOIN customers c ON o.customer_id = c.id
        LEFT JOIN order_items oi ON o.id = oi.order_id
        WHERE o.id = ?
        GROUP BY o.id
      `, [deliveryId]);

      if (orderResult.length === 0) {
        Alert.alert('Error', 'Delivery not found');
        navigation.goBack();
        return;
      }

      // Get order items
      const itemsResult = await db.getAllAsync<OrderItem>(`
        SELECT 
          oi.id,
          p.name as product_name,
          oi.quantity,
          oi.unit_price,
          (oi.quantity * oi.unit_price) as total
        FROM order_items oi
        JOIN products p ON oi.product_id = p.id
        WHERE oi.order_id = ?
      `, [deliveryId]);

      setDelivery({
        ...orderResult[0],
        items: itemsResult,
      });
    } catch (error) {
      console.error('Error loading delivery detail:', error);
      Alert.alert('Error', 'Failed to load delivery details');
    } finally {
      setLoading(false);
    }
  };

  const callCustomer = () => {
    if (delivery?.customer_phone) {
      Linking.openURL(`tel:${delivery.customer_phone}`);
    }
  };

  const navigateToCustomer = () => {
    if (delivery?.customer_lat && delivery?.customer_lng) {
      const url = `https://www.google.com/maps/dir/?api=1&destination=${delivery.customer_lat},${delivery.customer_lng}`;
      Linking.openURL(url);
    } else {
      Alert.alert('Error', 'Customer location not available');
    }
  };

  const startDelivery = () => {
    navigation.navigate('DeliveryRoute', { deliveryId: delivery?.id });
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

  if (loading || !delivery) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <DeliveryTracker
        orderId={delivery.order_id}
        currentStatus={delivery.status as any}
        currentLocation={
          delivery.customer_lat && delivery.customer_lng
            ? {
                latitude: delivery.customer_lat,
                longitude: delivery.customer_lng,
              }
            : undefined
        }
        destinationLocation={
          delivery.customer_lat && delivery.customer_lng
            ? {
                latitude: delivery.customer_lat,
                longitude: delivery.customer_lng,
              }
            : undefined
        }
      />

      <Card style={styles.card}>
        <Card.Content>
          <View style={styles.header}>
            <Text style={styles.orderNumber}>Order #{delivery.order_id}</Text>
            <Chip
              mode="flat"
              style={{ backgroundColor: getStatusColor(delivery.status) }}
              textStyle={{ color: '#fff' }}
            >
              {getStatusLabel(delivery.status)}
            </Chip>
          </View>

          <Text style={styles.date}>
            Order Date: {new Date(delivery.order_date).toLocaleDateString()}
          </Text>
          {delivery.delivery_date && (
            <Text style={styles.date}>
              Delivered: {new Date(delivery.delivery_date).toLocaleDateString()}
            </Text>
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.sectionTitle}>Customer Information</Text>
          <Text style={styles.customerName}>{delivery.customer_name}</Text>
          <Text style={styles.text}>{delivery.customer_address}</Text>
          <Text style={styles.text}>{delivery.customer_phone}</Text>
          {delivery.customer_email && (
            <Text style={styles.text}>{delivery.customer_email}</Text>
          )}

          <View style={styles.buttonRow}>
            <Button
              mode="outlined"
              onPress={callCustomer}
              style={styles.button}
              icon="phone"
            >
              Call
            </Button>
            <Button
              mode="outlined"
              onPress={navigateToCustomer}
              style={styles.button}
              icon="navigation"
              disabled={!delivery.customer_lat || !delivery.customer_lng}
            >
              Navigate
            </Button>
          </View>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.sectionTitle}>Order Items</Text>
          {delivery.items.map((item, index) => (
            <View key={item.id}>
              {index > 0 && <Divider style={styles.divider} />}
              <View style={styles.itemRow}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.product_name}</Text>
                  <Text style={styles.itemDetails}>
                    Qty: {item.quantity} × ₹{item.unit_price.toFixed(2)}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>₹{item.total.toFixed(2)}</Text>
              </View>
            </View>
          ))}

          <Divider style={styles.divider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Amount</Text>
            <Text style={styles.totalAmount}>
              ₹{delivery.total_amount.toFixed(2)}
            </Text>
          </View>
        </Card.Content>
      </Card>

      {delivery.status === 'pending' && (
        <View style={styles.actionContainer}>
          <Button
            mode="contained"
            onPress={startDelivery}
            style={styles.actionButton}
          >
            Start Delivery
          </Button>
        </View>
      )}

      {delivery.status === 'in_transit' && (
        <View style={styles.actionContainer}>
          <Button
            mode="contained"
            onPress={() =>
              navigation.navigate('ProofOfDelivery', {
                orderId: delivery.order_id,
                customerName: delivery.customer_name,
                customerPhone: delivery.customer_phone,
              })
            }
            style={styles.actionButton}
          >
            Complete Delivery
          </Button>
        </View>
      )}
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
  card: {
    margin: 16,
    marginBottom: 0,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  orderNumber: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  date: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
  },
  customerName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
    marginBottom: 8,
  },
  text: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  button: {
    flex: 1,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '500',
    color: '#000',
    marginBottom: 4,
  },
  itemDetails: {
    fontSize: 14,
    color: '#666',
  },
  itemTotal: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  divider: {
    marginVertical: 8,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
  totalAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  actionContainer: {
    padding: 16,
  },
  actionButton: {
    paddingVertical: 8,
  },
});
