import React, { useState, useEffect } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
} from 'react-native';
import {
  Text,
  Card,
  Searchbar,
  Chip,
  Badge,
  ActivityIndicator,
  Button,
} from 'react-native-paper';
import { database } from '../database/database';
import { useCartStore } from '../stores/cartStore';

interface Product {
  id: string;
  name: string;
  sku: string;
  description: string;
  category: string;
  mrp: number;
  retail_price: number;
  wholesale_price: number;
  distributor_price: number;
  stock_quantity: number;
  image_url?: string;
  hsn_code: string;
  unit: string;
}

export const ProductCatalogScreen = ({ navigation, route }: any) => {
  const { customerId } = route.params;
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [customerPriceList, setCustomerPriceList] = useState<any>(null);

  const { addItem, items } = useCartStore();

  useEffect(() => {
    loadProducts();
    loadCustomerPriceList();
  }, []);

  useEffect(() => {
    filterProducts();
  }, [searchQuery, selectedCategory, products]);

  const loadProducts = async () => {
    try {
      const db = await database.getDatabase();
      const result = await db.getAllAsync<Product>(
        'SELECT * FROM products WHERE is_active = 1 ORDER BY name'
      );
      setProducts(result);

      // Extract unique categories
      const uniqueCategories = [...new Set(result.map(p => p.category))];
      setCategories(uniqueCategories);
    } catch (error) {
      console.error('Error loading products:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadCustomerPriceList = async () => {
    try {
      const db = await database.getDatabase();
      const result = await db.getFirstAsync(
        `SELECT pl.* FROM price_lists pl
         INNER JOIN customers c ON c.price_list_id = pl.id
         WHERE c.id = ?`,
        [customerId]
      );
      setCustomerPriceList(result);
    } catch (error) {
      console.error('Error loading customer price list:', error);
    }
  };

  const filterProducts = () => {
    let filtered = products;

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        p =>
          p.name.toLowerCase().includes(query) ||
          p.sku.toLowerCase().includes(query) ||
          p.description?.toLowerCase().includes(query)
      );
    }

    // Filter by category
    if (selectedCategory) {
      filtered = filtered.filter(p => p.category === selectedCategory);
    }

    setFilteredProducts(filtered);
  };

  const getCustomerPrice = (product: Product): number => {
    // Get customer-specific price based on price list
    if (customerPriceList) {
      // In a real implementation, query product_prices table
      // For now, use wholesale price as default
      return product.wholesale_price;
    }
    return product.retail_price;
  };

  const handleAddToCart = (product: Product) => {
    const price = getCustomerPrice(product);
    addItem({
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      quantity: 1,
      price,
      unit: product.unit,
      hsnCode: product.hsn_code,
    });
  };

  const getCartQuantity = (productId: string): number => {
    const item = items.find(i => i.productId === productId);
    return item?.quantity || 0;
  };

  const renderProduct = ({ item }: { item: Product }) => {
    const price = getCustomerPrice(item);
    const cartQty = getCartQuantity(item.id);
    const inStock = item.stock_quantity > 0;

    return (
      <Card style={styles.productCard}>
        <View style={styles.productContent}>
          {item.image_url && (
            <Image
              source={{ uri: item.image_url }}
              style={styles.productImage}
            />
          )}
          <View style={styles.productInfo}>
            <Text variant="titleMedium" style={styles.productName}>
              {item.name}
            </Text>
            <Text variant="bodySmall" style={styles.productSku}>
              SKU: {item.sku}
            </Text>
            <Text variant="bodySmall" style={styles.productDescription}>
              {item.description}
            </Text>
            <View style={styles.priceRow}>
              <Text variant="titleLarge" style={styles.price}>
                ₹{price.toFixed(2)}
              </Text>
              {price < item.mrp && (
                <Text variant="bodySmall" style={styles.mrp}>
                  MRP: ₹{item.mrp.toFixed(2)}
                </Text>
              )}
            </View>
            <View style={styles.stockRow}>
              <Badge
                style={[
                  styles.stockBadge,
                  inStock ? styles.inStock : styles.outOfStock,
                ]}
              >
                {inStock ? `${item.stock_quantity} ${item.unit}` : 'Out of Stock'}
              </Badge>
              {cartQty > 0 && (
                <Badge style={styles.cartBadge}>In Cart: {cartQty}</Badge>
              )}
            </View>
          </View>
        </View>
        <Card.Actions>
          <Button
            mode="contained"
            onPress={() => handleAddToCart(item)}
            disabled={!inStock}
            style={styles.addButton}
          >
            Add to Cart
          </Button>
        </Card.Actions>
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text>Loading products...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder="Search products..."
        onChangeText={setSearchQuery}
        value={searchQuery}
        style={styles.searchBar}
      />

      <View style={styles.categoryContainer}>
        <FlatList
          horizontal
          data={categories}
          keyExtractor={item => item}
          renderItem={({ item }) => (
            <Chip
              selected={selectedCategory === item}
              onPress={() =>
                setSelectedCategory(selectedCategory === item ? null : item)
              }
              style={styles.categoryChip}
            >
              {item}
            </Chip>
          )}
          showsHorizontalScrollIndicator={false}
        />
      </View>

      <FlatList
        data={filteredProducts}
        keyExtractor={item => item.id}
        renderItem={renderProduct}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text>No products found</Text>
          </View>
        }
      />

      {items.length > 0 && (
        <View style={styles.cartFooter}>
          <Text variant="titleMedium">
            {items.length} item(s) in cart
          </Text>
          <Button
            mode="contained"
            onPress={() => navigation.navigate('Cart', { customerId })}
          >
            View Cart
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
  searchBar: {
    margin: 16,
    elevation: 2,
  },
  categoryContainer: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  categoryChip: {
    marginRight: 8,
  },
  listContent: {
    padding: 16,
  },
  productCard: {
    marginBottom: 16,
    elevation: 2,
  },
  productContent: {
    flexDirection: 'row',
    padding: 16,
  },
  productImage: {
    width: 80,
    height: 80,
    borderRadius: 8,
    marginRight: 12,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  productSku: {
    color: '#666',
    marginBottom: 4,
  },
  productDescription: {
    color: '#888',
    marginBottom: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  price: {
    color: '#2e7d32',
    fontWeight: 'bold',
    marginRight: 8,
  },
  mrp: {
    textDecorationLine: 'line-through',
    color: '#999',
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stockBadge: {
    marginRight: 8,
  },
  inStock: {
    backgroundColor: '#4caf50',
  },
  outOfStock: {
    backgroundColor: '#f44336',
  },
  cartBadge: {
    backgroundColor: '#2196f3',
  },
  addButton: {
    flex: 1,
  },
  emptyContainer: {
    padding: 32,
    alignItems: 'center',
  },
  cartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    elevation: 4,
  },
});
