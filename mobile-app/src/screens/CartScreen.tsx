import React, { useState, useEffect } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  Alert,
} from 'react-native';
import {
  Text,
  Card,
  IconButton,
  Button,
  TextInput,
  Divider,
  ActivityIndicator,
} from 'react-native-paper';
import { useCartStore } from '../stores/cartStore';
import { database } from '../database/database';
import { syncService } from '../services/syncService';

export const CartScreen = ({ navigation, route }: any) => {
  const { customerId } = route.params;
  const { items, updateQuantity, removeItem, clearCart, getTotalAmount } = useCartStore();
  const [customer, setCustomer] = useState<any>(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadCustomer();
  }, []);

  const loadCustomer = async () => {
    try {
      const db = await database.getDatabase();
      const result = await db.getFirstAsync(
        'SELECT * FROM customers WHERE id = ?',
        [customerId]
      );
      setCustomer(result);
    } catch (error) {
      console.error('Error loading customer:', error);
    }
  };

  const handleQuantityChange = (productId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      Alert.alert(
        'Remove Item',
        'Do you want to remove this item from cart?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Remove', onPress: () => removeItem(productId), style: 'destructive' },
        ]
      );
    } else {
      updateQuantity(productId, newQuantity);
    }
  };

  const calculateTax = (amount: number): { cgst: number; sgst: number; total: number } => {
    // Simplified tax calculation - 9% CGST + 9% SGST = 18% total
    const cgst = amount * 0.09;
    const sgst = amount * 0.09;
    return {
      cgst,
      sgst,
      total: cgst + sgst,
    };
  };

  const handlePlaceOrder = async () => {
    if (items.length === 0) {
      Alert.alert('Empty Cart', 'Please add items to cart before placing order');
      return;
    }

    setLoading(true);
    try {
      const db = await database.getDatabase();
      const subtotal = getTotalAmount();
      const tax = calculateTax(subtotal);
      const total = subtotal + tax.total;

      // Create order
      const orderId = `ORD-${Date.now()}`;
      const orderDate = new Date().toISOString();

      await db.runAsync(
        `INSERT INTO orders (
          id, customer_id, order_date, subtotal, tax_amount, total_amount,
          notes, status, sync_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          customerId,
          orderDate,
          subtotal,
          tax.total,
          total,
          notes,
          'pending',
          'pending',
          orderDate,
        ]
      );

      // Create order items
      for (const item of items) {
        const itemId = `ITEM-${Date.now()}-${Math.random()}`;
        await db.runAsync(
          `INSERT INTO order_items (
            id, order_id, product_id, product_name, sku, quantity,
            price, unit, hsn_code, amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            itemId,
            orderId,
            item.productId,
            item.productName,
            item.sku,
            item.quantity,
            item.price,
            item.unit,
            item.hsnCode,
            item.quantity * item.price,
          ]
        );
      }

      // Add to sync queue
      await syncService.addToSyncQueue('order', orderId, 'create', {
        id: orderId,
        customerId,
        orderDate,
        subtotal,
        taxAmount: tax.total,
        totalAmount: total,
        notes,
        items: items.map(item => ({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          quantity: item.quantity,
          price: item.price,
          unit: item.unit,
          hsnCode: item.hsnCode,
          amount: item.quantity * item.price,
        })),
      });

      // Clear cart
      clearCart();

      Alert.alert(
        'Order Placed',
        `Order ${orderId} has been created successfully. It will be synced when online.`,
        [
          {
            text: 'OK',
            onPress: () => navigation.navigate('OrderList'),
          },
        ]
      );
    } catch (error) {
      console.error('Error placing order:', error);
      Alert.alert('Error', 'Failed to place order. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderCartItem = ({ item }: any) => (
    <Card style={styles.itemCard}>
      <Card.Content>
        <View style={styles.itemHeader}>
          <View style={styles.itemInfo}>
            <Text variant="titleMedium">{item.productName}</Text>
            <Text variant="bodySmall" style={styles.sku}>
              SKU: {item.sku}
            </Text>
          </View>
          <IconButton
            icon="delete"
            size={20}
            onPress={() => removeItem(item.productId)}
          />
        </View>

        <View style={styles.itemDetails}>
          <View style={styles.quantityControl}>
            <IconButton
              icon="minus"
              size={20}
              onPress={() => handleQuantityChange(item.productId, item.quantity - 1)}
            />
            <TextInput
              value={item.quantity.toString()}
              onChangeText={text => {
                const qty = parseInt(text) || 0;
                handleQuantityChange(item.productId, qty);
              }}
              keyboardType="numeric"
              style={styles.quantityInput}
              dense
            />
            <IconButton
              icon="plus"
              size={20}
              onPress={() => handleQuantityChange(item.productId, item.quantity + 1)}
            />
          </View>

          <View style={styles.priceInfo}>
            <Text variant="bodyMedium">
              ₹{item.price.toFixed(2)} × {item.quantity} {item.unit}
            </Text>
            <Text variant="titleMedium" style={styles.itemTotal}>
              ₹{(item.price * item.quantity).toFixed(2)}
            </Text>
          </View>
        </View>
      </Card.Content>
    </Card>
  );

  const subtotal = getTotalAmount();
  const tax = calculateTax(subtotal);
  const total = subtotal + tax.total;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text>Placing order...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {customer && (
        <Card style={styles.customerCard}>
          <Card.Content>
            <Text variant="titleMedium">Customer</Text>
            <Text variant="bodyLarge">{customer.name}</Text>
            <Text variant="bodySmall">{customer.phone}</Text>
          </Card.Content>
        </Card>
      )}

      <FlatList
        data={items}
        keyExtractor={item => item.productId}
        renderItem={renderCartItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text variant="titleLarge">Cart is empty</Text>
            <Button
              mode="contained"
              onPress={() => navigation.goBack()}
              style={styles.shopButton}
            >
              Continue Shopping
            </Button>
          </View>
        }
      />

      {items.length > 0 && (
        <View style={styles.footer}>
          <Card style={styles.summaryCard}>
            <Card.Content>
              <TextInput
                label="Order Notes (Optional)"
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={2}
                style={styles.notesInput}
              />

              <Divider style={styles.divider} />

              <View style={styles.summaryRow}>
                <Text variant="bodyLarge">Subtotal</Text>
                <Text variant="bodyLarge">₹{subtotal.toFixed(2)}</Text>
              </View>

              <View style={styles.summaryRow}>
                <Text variant="bodyMedium">CGST (9%)</Text>
                <Text variant="bodyMedium">₹{tax.cgst.toFixed(2)}</Text>
              </View>

              <View style={styles.summaryRow}>
                <Text variant="bodyMedium">SGST (9%)</Text>
                <Text variant="bodyMedium">₹{tax.sgst.toFixed(2)}</Text>
              </View>

              <Divider style={styles.divider} />

              <View style={styles.summaryRow}>
                <Text variant="titleLarge" style={styles.totalLabel}>
                  Total
                </Text>
                <Text variant="titleLarge" style={styles.totalAmount}>
                  ₹{total.toFixed(2)}
                </Text>
              </View>
            </Card.Content>
          </Card>

          <Button
            mode="contained"
            onPress={handlePlaceOrder}
            style={styles.placeOrderButton}
            contentStyle={styles.placeOrderButtonContent}
          >
            Place Order
          </Button>
        </View>
      )}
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
  customerCard: {
    margin: 16,
    marginBottom: 8,
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
  },
  itemCard: {
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  itemInfo: {
    flex: 1,
  },
  sku: {
    color: '#666',
    marginTop: 4,
  },
  itemDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quantityControl: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quantityInput: {
    width: 60,
    textAlign: 'center',
  },
  priceInfo: {
    alignItems: 'flex-end',
  },
  itemTotal: {
    color: '#2e7d32',
    fontWeight: 'bold',
    marginTop: 4,
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
  },
  shopButton: {
    marginTop: 16,
  },
  footer: {
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    elevation: 4,
  },
  summaryCard: {
    margin: 16,
    marginBottom: 8,
  },
  notesInput: {
    marginBottom: 16,
  },
  divider: {
    marginVertical: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  totalLabel: {
    fontWeight: 'bold',
  },
  totalAmount: {
    color: '#2e7d32',
    fontWeight: 'bold',
  },
  placeOrderButton: {
    margin: 16,
    marginTop: 0,
  },
  placeOrderButtonContent: {
    paddingVertical: 8,
  },
});
