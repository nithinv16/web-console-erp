import React, { useState, useEffect } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
} from 'react-native';
import {
  Text,
  Card,
  Searchbar,
  ActivityIndicator,
  Chip,
} from 'react-native-paper';
import { database } from '../database/database';

interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  type: 'B2B' | 'B2C';
  credit_limit: number;
  outstanding_amount: number;
}

export const CustomerSelectScreen = ({ navigation }: any) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<string | null>(null);

  useEffect(() => {
    loadCustomers();
  }, []);

  useEffect(() => {
    filterCustomers();
  }, [searchQuery, selectedType, customers]);

  const loadCustomers = async () => {
    try {
      const db = await database.getDatabase();
      const result = await db.getAllAsync<Customer>(
        `SELECT 
          c.*,
          COALESCE(SUM(o.total_amount), 0) as outstanding_amount
        FROM customers c
        LEFT JOIN orders o ON o.customer_id = c.id AND o.status != 'delivered'
        WHERE c.is_active = 1
        GROUP BY c.id
        ORDER BY c.name`
      );
      setCustomers(result);
    } catch (error) {
      console.error('Error loading customers:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterCustomers = () => {
    let filtered = customers;

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        c =>
          c.name.toLowerCase().includes(query) ||
          c.phone.includes(query) ||
          c.email?.toLowerCase().includes(query)
      );
    }

    // Filter by type
    if (selectedType) {
      filtered = filtered.filter(c => c.type === selectedType);
    }

    setFilteredCustomers(filtered);
  };

  const handleSelectCustomer = (customer: Customer) => {
    navigation.navigate('ProductCatalog', { customerId: customer.id });
  };

  const renderCustomer = ({ item }: { item: Customer }) => {
    const creditUtilization = item.credit_limit > 0
      ? (item.outstanding_amount / item.credit_limit) * 100
      : 0;
    const isNearLimit = creditUtilization > 80;

    return (
      <Card
        style={styles.customerCard}
        onPress={() => handleSelectCustomer(item)}
      >
        <Card.Content>
          <View style={styles.customerHeader}>
            <View style={styles.customerInfo}>
              <Text variant="titleMedium" style={styles.customerName}>
                {item.name}
              </Text>
              <Text variant="bodySmall" style={styles.customerPhone}>
                {item.phone}
              </Text>
              {item.email && (
                <Text variant="bodySmall" style={styles.customerEmail}>
                  {item.email}
                </Text>
              )}
            </View>
            <Chip
              compact
              style={[
                styles.typeChip,
                item.type === 'B2B' ? styles.b2bChip : styles.b2cChip,
              ]}
            >
              {item.type}
            </Chip>
          </View>

          {item.address && (
            <Text variant="bodySmall" style={styles.customerAddress}>
              {item.address}
            </Text>
          )}

          {item.type === 'B2B' && item.gstin && (
            <Text variant="bodySmall" style={styles.gstin}>
              GSTIN: {item.gstin}
            </Text>
          )}

          <View style={styles.creditInfo}>
            <View style={styles.creditRow}>
              <Text variant="bodySmall">Outstanding:</Text>
              <Text
                variant="bodyMedium"
                style={[styles.outstanding, isNearLimit && styles.warningText]}
              >
                ₹{item.outstanding_amount.toFixed(2)}
              </Text>
            </View>
            {item.credit_limit > 0 && (
              <View style={styles.creditRow}>
                <Text variant="bodySmall">Credit Limit:</Text>
                <Text variant="bodyMedium">
                  ₹{item.credit_limit.toFixed(2)}
                </Text>
              </View>
            )}
          </View>

          {isNearLimit && (
            <Chip
              icon="alert"
              compact
              style={styles.warningChip}
              textStyle={styles.warningChipText}
            >
              Near credit limit ({creditUtilization.toFixed(0)}%)
            </Chip>
          )}
        </Card.Content>
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text>Loading customers...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder="Search customers..."
        onChangeText={setSearchQuery}
        value={searchQuery}
        style={styles.searchBar}
      />

      <View style={styles.filterContainer}>
        <Chip
          selected={selectedType === null}
          onPress={() => setSelectedType(null)}
          style={styles.filterChip}
        >
          All
        </Chip>
        <Chip
          selected={selectedType === 'B2B'}
          onPress={() => setSelectedType('B2B')}
          style={styles.filterChip}
        >
          B2B
        </Chip>
        <Chip
          selected={selectedType === 'B2C'}
          onPress={() => setSelectedType('B2C')}
          style={styles.filterChip}
        >
          B2C
        </Chip>
      </View>

      <FlatList
        data={filteredCustomers}
        keyExtractor={item => item.id}
        renderItem={renderCustomer}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text variant="titleLarge">No customers found</Text>
          </View>
        }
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
  customerCard: {
    marginBottom: 12,
    elevation: 2,
  },
  customerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  customerPhone: {
    color: '#666',
    marginBottom: 2,
  },
  customerEmail: {
    color: '#666',
  },
  typeChip: {
    alignSelf: 'flex-start',
  },
  b2bChip: {
    backgroundColor: '#2196f3',
  },
  b2cChip: {
    backgroundColor: '#4caf50',
  },
  customerAddress: {
    color: '#888',
    marginBottom: 8,
  },
  gstin: {
    color: '#666',
    marginBottom: 8,
  },
  creditInfo: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  creditRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  outstanding: {
    fontWeight: 'bold',
  },
  warningText: {
    color: '#f44336',
  },
  warningChip: {
    marginTop: 8,
    backgroundColor: '#fff3e0',
  },
  warningChipText: {
    color: '#f57c00',
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
  },
});
