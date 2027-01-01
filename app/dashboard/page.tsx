'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { escapeOrValue } from '@/lib/utils/postgrest';
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  Button,
  Avatar,
  Chip,
  IconButton,
  Paper,
  LinearProgress,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Checkbox,
  Alert,
  CircularProgress
} from '@mui/material';
import {
  TrendingUp,
  ShoppingCart,
  Inventory,
  People,
  LocationOn,
  Phone,
  Email,
  Edit,
  Verified,
  Warning,
  Add,
  LocalShipping,
  Search,
  Close,
  Delete,
  CloudUpload,
  Business
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { useOrderNotifications } from '../../contexts/OrderNotificationContext';
import { createClient } from '../../lib/supabase';
import { BusinessStats, Product, Order } from '../../types';
import { toast } from 'react-hot-toast';
import { buyerIdOf, fetchBuyerProfiles } from '@/lib/repositories/order-buyers';
import { MainLayout } from '../../components/layout';

interface QuickAddItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  subcategory: string;
  price: number;
  min_quantity: number;
  unit: string;
  selected?: boolean;
}

/**
 * Bounds for the Quick Add catalogue browser.
 * FETCH_LIMIT caps what is pulled per query; PAGE_SIZE caps what is rendered at once,
 * which is what keeps the dialog from building thousands of form inputs.
 */
const QUICK_ADD_FETCH_LIMIT = 200;
const QUICK_ADD_PAGE_SIZE = 25;

interface QuickAddProduct {
  id: string;
  brand: string;
  name: string;
  category: string;
  subcategory: string;
  selected: boolean;
  price: string;
  minQty: string;
  unit: string;
  stock?: string;
  quantities?: Array<{
    value: string;
    unit: string;
    selected: boolean;
    price: string;
  }>;
}

function DashboardPageContent() {
  const { user, sellerDetails, loading: authLoading } = useAuth();
  const { newOrdersCount } = useOrderNotifications();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [stats, setStats] = useState<BusinessStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickAddProducts, setQuickAddProducts] = useState<QuickAddProduct[]>([]);
  const [quickAddLoading, setQuickAddLoading] = useState(false);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const [quickAddVisibleCount, setQuickAddVisibleCount] = useState(QUICK_ADD_PAGE_SIZE);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);
  const [showNewProductModal, setShowNewProductModal] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: '',
    brand: '',
    category: '',
    subcategory: '',
    price: '',
    minQty: '',
    unit: 'pcs',
    image: null as File | null,
    imagePreview: ''
  });
  const [newProductErrors, setNewProductErrors] = useState<{[key: string]: string}>({});
  const supabase = createClient();

  useEffect(() => {
    if (user) {
      fetchDashboardData();
      fetchQuickAddProducts();
      return;
    }

    // `loading` starts true and was only ever cleared inside fetchDashboardData().
    // So when auth resolves with no user, nothing cleared it and the page span
    // "Loading dashboard..." forever. Once AuthContext has finished deciding, stop
    // waiting and let the render below explain what happened.
    if (!authLoading) {
      setLoading(false);
    }
  }, [user, authLoading]);

  // Check for quickadd parameter to auto-open Quick Add modal
  useEffect(() => {
    const quickaddParam = searchParams.get('quickadd');
    if (quickaddParam === 'true') {
      setShowQuickAddModal(true);
    }
  }, [searchParams]);

  /**
   * Push the search term down to the database (debounced) so the whole catalogue is
   * reachable, and reset how many rows are rendered whenever the filter changes.
   */
  useEffect(() => {
    if (!user) return;
    setQuickAddVisibleCount(QUICK_ADD_PAGE_SIZE);

    const term = searchQuery.trim();
    if (term.length > 0 && term.length < 2) return;

    const handle = setTimeout(() => {
      fetchQuickAddProducts(term);
    }, 350);
    return () => clearTimeout(handle);
  }, [searchQuery, user]);

  useEffect(() => {
    setQuickAddVisibleCount(QUICK_ADD_PAGE_SIZE);
  }, [selectedCategory]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      await Promise.all([
        fetchBusinessStats(),
        fetchRecentOrders(),
        fetchLowStockProducts()
      ]);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Load master catalogue rows for the Quick Add modal.
   *
   * `select('*')` with no bound used to pull PostgREST's default maximum of 1000 rows
   * and render every one of them: 26,000 DOM nodes and 3,000 form inputs in a single
   * dialog, which was enough to crash the tab. It also meant the other ~3,500 catalogue
   * rows could never be found, because the search box only filtered what was already
   * in memory.
   *
   * Now a bounded page is fetched, and a search term is pushed down to the database so
   * the whole catalogue stays reachable. Rows are merged rather than replaced so a
   * product selected before searching keeps its price/stock/selected state.
   */
  const fetchQuickAddProducts = async (searchTerm = '') => {
    try {
      setQuickAddLoading(true);

      let query = supabase
        .from('master_products')
        .select('id, name, brand, category, subcategory, min_qty')
        .order('name', { ascending: true })
        .limit(QUICK_ADD_FETCH_LIMIT);

      const term = searchTerm.trim();
      if (term.length >= 2) {
        const escaped = escapeOrValue(term).replace(/%/g, ' ');
        query = query.or(
          `name.ilike.%${escaped}%,brand.ilike.%${escaped}%,category.ilike.%${escaped}%`
        );
      }

      const { data, error } = await query;
      if (error) throw error;

      const incoming: QuickAddProduct[] = data?.map(p => ({
        id: p.id.toString(),
        name: p.name,
        brand: p.brand,
        category: p.category,
        subcategory: p.subcategory,
        minQty: p.min_qty?.toString() || '1',
        selected: false,
        price: '0',
        stock: '0',
        unit: 'pcs'
      })) || [];

      setQuickAddProducts(prev => {
        // Preserve anything the user has already touched, keyed by catalogue id.
        const byId = new Map(prev.map(p => [p.id, p]));
        for (const product of incoming) {
          const existing = byId.get(product.id);
          byId.set(product.id, existing ? { ...product, ...existing } : product);
        }
        return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
      });
    } catch (error) {
      console.error('Error fetching quick add products:', error);
      // Previously this substituted fabricated rows ("Sample Product 1", "Sample Brand")
      // whenever the query failed, so a broken catalogue looked like a working one and a
      // seller could try to add products that do not exist. Surface the failure instead.
      setQuickAddError(
        error instanceof Error ? error.message : 'Could not load the product catalogue'
      );
    } finally {
      setQuickAddLoading(false);
    }
  };

  const fetchBusinessStats = async () => {
    if (!user) return;

    const [
      { data: orders, error: ordersError },
      { data: products, error: productsError },
      { data: invoices, error: invoicesError },
      { count: directCustomers },
    ] = await Promise.all([
      supabase
        .from('orders')
        .select('id, status, total_amount, created_at, actual_delivery_date, updated_at, user_id, retailer_id')
        .eq('seller_id', user.id),
      supabase
        .from('products')
        .select('id, stock_available, min_quantity')
        .eq('seller_id', user.id),
      // ERP billing (POS bills, invoices, credit notes) is revenue too, including for
      // sellers who never use the DukaaOn app.
      supabase
        .from('invoices')
        .select('invoice_date, total_amount, status, reverses_invoice_id, source_order_id')
        .eq('seller_id', user.id)
        .eq('invoice_type', 'sales')
        .not('status', 'in', '(draft,cancelled)'),
      // Customers added in the ERP or POS (not marketplace buyers, counted from orders).
      supabase
        .from('customers')
        .select('id', { count: 'exact', head: true })
        .eq('seller_id', user.id)
        .eq('customer_type', 'manual'),
    ]);
    if (invoicesError) console.error('Error fetching invoices for stats:', invoicesError.message);

    if (ordersError) console.error('Error fetching orders for stats:', ordersError.message);
    if (productsError) console.error('Error fetching products for stats:', productsError.message);

    const orderRows = orders || [];
    const productRows = products || [];

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // There is no 'completed' status on orders; 'delivered' is realised revenue, dated
    // by when it was delivered (an order placed in July and delivered in August is
    // August revenue). Orders still in flight are shown separately as pending value;
    // cancelled and seller-rejected orders count for neither.
    const delivered = orderRows.filter((o) => o.status === 'delivered');
    const deliveredAt = (o: any) => new Date(o.actual_delivery_date || o.updated_at || o.created_at);
    const sumSince = (rows: any[], from: Date, to?: Date) =>
      rows
        .filter((o) => {
          const t = deliveredAt(o);
          return t >= from && (!to || t < to);
        })
        .reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);

    // Revenue = ERP billing (net of credit notes) + delivered app orders that were not
    // billed in the ERP. An app order with an invoice is counted once, as the invoice.
    const invoiceRows = (invoices || []) as any[];
    const invoicedOrderIds = new Set(invoiceRows.map((i) => i.source_order_id).filter(Boolean));
    const unbilledDelivered = delivered.filter((o) => !invoicedOrderIds.has(o.id));
    const billedSince = (from: Date, to?: Date) =>
      invoiceRows
        .filter((i) => {
          const t = new Date(i.invoice_date);
          return t >= from && (!to || t < to);
        })
        // Credit notes are stored with a negative total, so a plain sum nets them off.
        .reduce((sum, i) => sum + (Number(i.total_amount) || 0), 0);
    const billedThisMonth = billedSince(monthStart);
    const appThisMonth = sumSince(unbilledDelivered, monthStart);
    const thisMonth = billedThisMonth + appThisMonth;
    const lastMonth = billedSince(prevMonthStart, monthStart) + sumSince(unbilledDelivered, prevMonthStart, monthStart);
    // The change compares like with like: this month so far against the same days of last
    // month (on the 1st, a whole month would always read about -100%).
    const sameDaysLastMonthEnd = new Date(Math.min(
      new Date(now.getFullYear(), now.getMonth() - 1, now.getDate() + 1).getTime(), monthStart.getTime()));
    const lastMonthToDate = billedSince(prevMonthStart, sameDaysLastMonthEnd) + sumSince(unbilledDelivered, prevMonthStart, sameDaysLastMonthEnd);
    const pendingValue = orderRows
      .filter((o) => !['delivered', 'cancelled', 'rejected'].includes(String(o.status)))
      .reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);

    // Distinct buyers, not orders. A buyer is COALESCE(user_id, retailer_id).
    const firstOrderByBuyer = new Map<string, number>();
    for (const o of orderRows) {
      const buyer = o.user_id || o.retailer_id;
      if (!buyer) continue;
      const t = new Date(o.created_at).getTime();
      const prev = firstOrderByBuyer.get(buyer);
      if (prev === undefined || t < prev) firstOrderByBuyer.set(buyer, t);
    }
    const orderCountByBuyer = new Map<string, number>();
    for (const o of orderRows) {
      const buyer = o.user_id || o.retailer_id;
      if (buyer) orderCountByBuyer.set(buyer, (orderCountByBuyer.get(buyer) || 0) + 1);
    }
    const newBuyers = Array.from(firstOrderByBuyer.values()).filter(
      (t) => t >= monthStart.getTime()
    ).length;
    const repeatBuyers = Array.from(orderCountByBuyer.values()).filter((n) => n > 1).length;

    // Low stock: some left, at or below the product's own reorder level (10 when unset).
    // Out of stock is counted separately rather than lumped in.
    const isOut = (p: any) => (Number(p.stock_available) || 0) <= 0;
    const isLow = (p: any) => {
      const stock = Number(p.stock_available) || 0;
      if (stock <= 0) return false;
      return p.min_quantity != null ? stock <= Number(p.min_quantity) : stock < 10;
    };

    setStats({
      totalOrders: orderRows.length,
      pendingOrders: orderRows.filter((o) => o.status === 'pending' || o.status === 'placed').length,
      revenue: {
        today: billedSince(todayStart) + sumSince(unbilledDelivered, todayStart),
        thisMonth,
        lastMonth,
        thisYear: billedSince(yearStart) + sumSince(unbilledDelivered, yearStart),
        billedThisMonth,
        appThisMonth,
        pendingValue,
        // null when there is nothing to compare against, so no percentage is invented.
        changePct: lastMonthToDate > 0 ? Math.round(((thisMonth - lastMonthToDate) / lastMonthToDate) * 100) : null,
      },
      totalProducts: productRows.length,
      lowStockProducts: productRows.filter(isLow).length,
      outOfStockProducts: productRows.filter(isOut).length,
      customers: {
        total: firstOrderByBuyer.size + (directCustomers || 0),
        new: newBuyers,
        repeat: repeatBuyers,
      },
    } as any);
  };

  const fetchRecentOrders = async () => {
    if (!user) return;

    // No embed: there is no FK from orders.user_id / retailer_id to profiles, so
    // `retailer:retailer_id(...)` failed the query. Buyers are joined in memory, using
    // COALESCE(user_id, retailer_id) since user_id holds the buyer on almost every row.
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('seller_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5);

    if (error) {
      console.error('Error fetching recent orders:', error.message);
      return;
    }

    const rows = data || [];
    const buyers = await fetchBuyerProfiles(supabase, rows);
    setRecentOrders(
      rows.map((order: any) => ({
        ...order,
        // Same shape the list below already renders.
        retailer: buyers.get(buyerIdOf(order) ?? '') ?? null,
      }))
    );
  };

  const fetchLowStockProducts = async () => {
    if (!user) return;

    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('seller_id', user.id)
      .lt('stock_available', 10)
      .order('stock_available', { ascending: true })
      .limit(20);

    if (error) {
      console.error('Error fetching low-stock products:', error.message);
      return;
    }

    if (data) {
      setLowStockProducts(data.slice(0, 5));
    }
  };

  const handleQuickAdd = async () => {
    const selectedProducts = quickAddProducts.filter(p => p.selected && parseFloat(p.price) > 0);
    
    if (selectedProducts.length === 0) {
      toast.error('Please select products and set prices');
      return;
    }

    if (!user) return;

    try {
      // Check if any products already exist in seller's inventory
      const { data: existingProducts, error: checkError } = await supabase
        .from('products')
        .select('name, brand')
        .eq('seller_id', user.id)
        .in('name', selectedProducts.map(p => p.name))
        .in('brand', selectedProducts.map(p => p.brand));

      if (checkError) throw checkError;

      // Filter out already existing products
      const existingProductKeys = existingProducts?.map(p => `${p.brand}-${p.name}`) || [];
      const newProducts = selectedProducts.filter(p => 
        !existingProductKeys.includes(`${p.brand}-${p.name}`)
      ).map(p => ({
        seller_id: user.id,
        name: p.name,
        brand: p.brand,
        category: p.category,
        subcategory: p.subcategory,
        price: parseFloat(p.price),
        min_quantity: parseInt(p.minQty),
        stock_available: parseInt(p.stock || '0'),
        // Both columns: the product screens read `is_active` for their Active/Inactive
        // chip and filters, so setting only `status` made quick-added products appear
        // deactivated straight after being added.
        status: 'active' as const,
        is_active: true,
        unit: p.unit,
        description: `Quick added ${p.name}`
      }));

      if (newProducts.length === 0) {
        toast.error('Selected products are already in your inventory');
        return;
      }

      // Insert new products into seller's inventory
      const { error: insertError } = await supabase
        .from('products')
        .insert(newProducts);

      if (insertError) throw insertError;

      toast.success(`Successfully added ${newProducts.length} products to your inventory`);
      setShowQuickAddModal(false);
      // Reset selections
      setQuickAddProducts(prev => prev.map(p => ({ ...p, selected: false, price: '0', stock: '0' })));
      fetchDashboardData();
    } catch (error) {
      console.error('Error adding products:', error);
      toast.error('Failed to add products to inventory');
    }
  };

  const getFilteredQuickAddProducts = () => {
    return quickAddProducts.filter(product => {
      const matchesSearch = searchQuery === '' ||
        (product.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (product.brand || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (product.category || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = !selectedCategory || product.category === selectedCategory;

      return matchesSearch && matchesCategory;
    });
  };

  const getCategories = () => {
    const categories = new Set(quickAddProducts.map(p => p.category).filter(Boolean));
    return Array.from(categories).sort();
  };

  /**
   * Ticking a product is not enough to add it — a price above zero is also required.
   * The submit button used to show only the ready count, so a seller who ticked a
   * product saw "Add Selected Products (0)" against a disabled button with nothing
   * explaining why. These two counts let the UI say what is missing.
   */
  const getQuickAddCounts = () => {
    const selected = quickAddProducts.filter(p => p.selected);
    const ready = selected.filter(p => parseFloat(p.price) > 0);
    return {
      selected: selected.length,
      ready: ready.length,
      awaitingPrice: selected.length - ready.length,
    };
  };

  const validateNewProduct = () => {
    const errors: {[key: string]: string} = {};
    
    if (!newProduct.name) errors.name = 'Product name is required';
    else if (newProduct.name.length < 3) errors.name = 'Name must be at least 3 characters';
    
    if (!newProduct.brand) errors.brand = 'Brand is required';
    else if (newProduct.brand.length < 2) errors.brand = 'Brand must be at least 2 characters';
    
    if (!newProduct.category) errors.category = 'Category is required';
    if (!newProduct.subcategory) errors.subcategory = 'Subcategory is required';
    
    if (!newProduct.price) errors.price = 'Price is required';
    else if (isNaN(Number(newProduct.price))) errors.price = 'Price must be a number';
    else if (Number(newProduct.price) <= 0) errors.price = 'Price must be greater than 0';
    
    if (!newProduct.minQty) errors.minQty = 'Minimum quantity is required';
    else if (isNaN(Number(newProduct.minQty))) errors.minQty = 'Minimum quantity must be a number';
    else if (Number(newProduct.minQty) <= 0) errors.minQty = 'Minimum quantity must be greater than 0';
    
    setNewProductErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreateNewProduct = async () => {
    if (!validateNewProduct()) return;

    try {
      let imageUrl = '';
      
      // Upload image if provided
      if (newProduct.image) {
        const fileName = `${newProduct.name.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(`master_products/${fileName}`, newProduct.image);

        if (uploadError) throw uploadError;

        // Get public URL
        const { data: { publicUrl } } = supabase.storage
          .from('product-images')
          .getPublicUrl(`master_products/${fileName}`);
        
        imageUrl = publicUrl;
      }

      // Save to master_products table
      const { data: masterProduct, error: masterError } = await supabase
        .from('master_products')
        .insert({
          name: newProduct.name,
          brand: newProduct.brand,
          category: newProduct.category,
          subcategory: newProduct.subcategory,
          min_qty: parseInt(newProduct.minQty),
          image_url: imageUrl
        })
        .select()
        .single();

      if (masterError) throw masterError;

      // Add to local state
      const newProductData: QuickAddProduct = {
        id: masterProduct.id.toString(),
        name: masterProduct.name,
        brand: masterProduct.brand,
        category: masterProduct.category,
        subcategory: masterProduct.subcategory,
        minQty: masterProduct.min_qty.toString(),
        selected: true,
        price: newProduct.price,
        stock: '0',
        unit: newProduct.unit
      };

      setQuickAddProducts(prev => [...prev, newProductData]);
      setShowNewProductModal(false);
      setNewProduct({
        name: '',
        brand: '',
        category: '',
        subcategory: '',
        price: '',
        minQty: '',
        unit: 'pcs',
        image: null,
        imagePreview: ''
      });
      setNewProductErrors({});

      toast.success('Product created and selected successfully');
    } catch (error) {
      console.error('Error creating new product:', error);
      toast.error('Failed to create new product');
    }
  };

  const getDefaultCategories = () => [
    'Food & Beverages',
    'Beverages',
    'Dairy Products',
    'Snacks',
    'Personal Care',
    'Household Items',
    'Electronics',
    'Clothing',
    'Other'
  ];

  const getSubcategories = (category: string) => {
    const subcategoryMap: {[key: string]: string[]} = {
      'Food & Beverages': ['Snacks', 'Packaged Foods', 'Spices', 'Oils', 'Grains'],
      'Beverages': ['Soft Drinks', 'Juices', 'Tea', 'Coffee', 'Energy Drinks'],
      'Dairy Products': ['Milk', 'Cheese', 'Yogurt', 'Butter', 'Ice Cream'],
      'Snacks': ['Chips', 'Biscuits', 'Chocolates', 'Nuts', 'Candies'],
      'Personal Care': ['Soap', 'Shampoo', 'Toothpaste', 'Cosmetics', 'Skincare'],
      'Household Items': ['Cleaning', 'Kitchen', 'Bathroom', 'Storage', 'Decor'],
      'Electronics': ['Mobile', 'Accessories', 'Gadgets', 'Appliances'],
      'Clothing': ['Men', 'Women', 'Kids', 'Accessories'],
      'Other': ['General', 'Miscellaneous']
    };
    return subcategoryMap[category] || ['General'];
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        toast.error('Please select a valid image file');
        return;
      }
      
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image size should be less than 5MB');
        return;
      }
      
      setNewProduct(prev => ({ ...prev, image: file }));
      
      // Create preview URL
      const reader = new FileReader();
      reader.onload = (e) => {
        setNewProduct(prev => ({ ...prev, imagePreview: e.target?.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setNewProduct(prev => ({ ...prev, image: null, imagePreview: '' }));
  };

  if (loading) {
    return (
      <MainLayout title="Dashboard">
        <Box sx={{ p: 3 }}>
          <LinearProgress />
          <Typography sx={{ mt: 2, textAlign: 'center' }}>Loading dashboard...</Typography>
        </Box>
      </MainLayout>
    );
  }

  // Auth settled but produced no user: the session is missing, expired, or the
  // profile could not be read. Say so instead of rendering an empty dashboard.
  if (!user) {
    return (
      <MainLayout title="Dashboard">
        <Box sx={{ p: 3 }}>
          <Alert
            severity="warning"
            action={
              <Button color="inherit" size="small" onClick={() => router.push('/login')}>
                Sign in
              </Button>
            }
          >
            We could not load your account. Your session may have expired — please sign in again.
          </Alert>
        </Box>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="Dashboard">
      <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          Welcome back, {sellerDetails?.owner_name || user?.email}
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Here&apos;s what&apos;s happening with your business today
        </Typography>
      </Box>

      {/* Business Profile Card */}
      <Card sx={{ mb: 4, background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
        <CardContent>
          <Grid container spacing={3} alignItems="center">
            <Grid item>
              <Avatar
                sx={{ width: 80, height: 80, bgcolor: 'rgba(255,255,255,0.2)' }}
                src={sellerDetails?.profile_image_url}
              >
                {sellerDetails?.business_name?.charAt(0) || 'B'}
              </Avatar>
            </Grid>
            <Grid item xs>
              <Typography variant="h5" gutterBottom>
                {sellerDetails?.business_name || 'Your Business'}
              </Typography>
              <Typography variant="body1" sx={{ opacity: 0.9, mb: 1 }}>
                {sellerDetails?.seller_type || 'Wholesale Business'}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                {sellerDetails?.address && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <LocationOn fontSize="small" />
                    <Typography variant="body2">
                      {typeof sellerDetails.address === 'object' 
                        ? `${sellerDetails.address.street || ''}, ${sellerDetails.address.city || ''}, ${sellerDetails.address.state || ''} ${sellerDetails.address.pincode || ''}`.replace(/^,\s*|,\s*$|,\s*,/g, '').trim()
                        : sellerDetails.address
                      }
                    </Typography>
                  </Box>
                )}
                {/* Contact phone not available in SellerDetails interface */}
              </Box>
            </Grid>
            <Grid item>
              <Chip
                icon={sellerDetails?.status === 'approved' ? <Verified /> : <Warning />}
                label={sellerDetails?.status === 'approved' ? 'Verified' : 'Pending Verification'}
                color={sellerDetails?.status === 'approved' ? 'success' : 'warning'}
                variant="outlined"
                sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Total Orders
                  </Typography>
                  <Typography variant="h4">
                    {stats?.totalOrders || 0}
                  </Typography>
                  <Typography variant="body2" color={newOrdersCount > 0 ? "error.main" : "text.secondary"}>
                    {newOrdersCount > 0 ? `${newOrdersCount} new orders!` : `${stats?.pendingOrders || 0} pending`}
                  </Typography>
                </Box>
                <ShoppingCart color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Revenue
                  </Typography>
                  <Typography variant="h4">
                    ₹{stats?.revenue?.thisMonth?.toLocaleString() || 0}
                  </Typography>
                  {(stats as any)?.revenue?.changePct != null ? (
                    <Typography
                      variant="body2"
                      color={(stats as any).revenue.changePct >= 0 ? 'success.main' : 'error.main'}
                    >
                      {(stats as any).revenue.changePct >= 0 ? '+' : ''}
                      {(stats as any).revenue.changePct}% vs the same days last month
                    </Typography>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      This month
                    </Typography>
                  )}
                  <Typography variant="caption" color="text.secondary" display="block">
                    ₹{Number((stats as any)?.revenue?.billedThisMonth || 0).toLocaleString('en-IN')} billed in ERP
                    {' · '}₹{Number((stats as any)?.revenue?.appThisMonth || 0).toLocaleString('en-IN')} app orders
                  </Typography>
                  {((stats as any)?.revenue?.pendingValue || 0) > 0 && (
                    <Typography variant="caption" color="text.secondary" display="block">
                      ₹{Number((stats as any).revenue.pendingValue).toLocaleString('en-IN')} pending
                    </Typography>
                  )}
                </Box>
                <TrendingUp color="success" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Products
                  </Typography>
                  <Typography variant="h4">
                    {stats?.totalProducts || 0}
                  </Typography>
                  <Typography variant="body2" color="warning.main">
                    {stats?.lowStockProducts || 0} low stock
                    {((stats as any)?.outOfStockProducts || 0) > 0 &&
                      ` · ${(stats as any).outOfStockProducts} out of stock`}
                  </Typography>
                </Box>
                <Inventory color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="text.secondary" gutterBottom>
                    Customers
                  </Typography>
                  <Typography variant="h4">
                    {stats?.customers?.total || 0}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {stats?.customers?.new || 0} new this month
                  </Typography>
                </Box>
                <People color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* ERP System Access */}
      <Card sx={{ mb: 4, background: 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)', color: 'white' }}>
        <CardContent>
          <Grid container spacing={3} alignItems="center">
            <Grid item>
              <Box
                sx={{
                  width: 80,
                  height: 80,
                  borderRadius: 2,
                  bgcolor: 'rgba(255,255,255,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Business sx={{ fontSize: 40 }} />
              </Box>
            </Grid>
            <Grid item xs>
              <Typography variant="h5" gutterBottom>
                Enterprise Resource Planning (ERP)
              </Typography>
              <Typography variant="body1" sx={{ opacity: 0.9, mb: 2 }}>
                Manage your complete business operations with our comprehensive ERP system
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.8 }}>
                • Inventory Management • Sales & Purchase Orders • Accounting & Invoicing • HR Management
              </Typography>
            </Grid>
            <Grid item>
              <Button
                variant="contained"
                size="large"
                sx={{
                  bgcolor: 'rgba(255,255,255,0.2)',
                  color: 'white',
                  '&:hover': {
                    bgcolor: 'rgba(255,255,255,0.3)'
                  }
                }}
                onClick={() => router.push('/erp')}
              >
                Access ERP System
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Grid container spacing={3}>
        {/* Quick Add Products */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Box>
                  <Typography variant="h6" gutterBottom>
                    Quick Add Products
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Add products from master catalog to your inventory
                  </Typography>
                </Box>
                <Button
                  variant="contained"
                  startIcon={<Add />}
                  onClick={() => setShowQuickAddModal(true)}
                >
                  Browse Products
                </Button>
              </Box>
              
              {quickAddProducts.filter(p => p.selected).length > 0 && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" gutterBottom>
                    Selected Products ({quickAddProducts.filter(p => p.selected).length})
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    {quickAddProducts.filter(p => p.selected).slice(0, 3).map((product) => (
                      <Chip
                        key={product.id}
                        label={`${product.name} - ₹${product.price}`}
                        size="small"
                        onDelete={() => {
                          setQuickAddProducts(prev => 
                            prev.map(p => p.id === product.id ? { ...p, selected: false } : p)
                          );
                        }}
                      />
                    ))}
                    {quickAddProducts.filter(p => p.selected).length > 3 && (
                      <Chip
                        label={`+${quickAddProducts.filter(p => p.selected).length - 3} more`}
                        size="small"
                        variant="outlined"
                      />
                    )}
                  </Box>
                  <Button
                    variant="contained"
                    color="primary"
                    size="small"
                    sx={{ mt: 1 }}
                    onClick={handleQuickAdd}
                  >
                    Add Selected to Inventory
                  </Button>
                </Box>
              )}
              
              {quickAddProducts.filter(p => p.selected).length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
                  No products selected. Click &quot;Browse Products&quot; to get started.
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Recent Orders */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Recent Orders
              </Typography>
              {recentOrders.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No recent orders
                </Typography>
              ) : (
                recentOrders.map((order, index) => (
                  <Box key={order.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1 }}>
                      <Box>
                        <Typography variant="subtitle2">
                          Order #{order.id?.slice(-6)}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {(order as any).retailer?.business_details?.shopName
                            || (order as any).retailer?.business_details?.ownerName
                            || (order as any).retailer?.phone_number
                            || 'Customer'}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography variant="subtitle2">
                          ₹{order.total_amount?.toLocaleString()}
                        </Typography>
                        <Chip
                          label={order.status}
                          size="small"
                          color={order.status === 'delivered' ? 'success' : order.status === 'pending' ? 'warning' : 'default'}
                        />
                      </Box>
                    </Box>
                    {index < recentOrders.length - 1 && <Divider />}
                  </Box>
                ))
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      </Box>

      {/* Quick Add Modal */}
      <Dialog
        open={showQuickAddModal}
        onClose={() => setShowQuickAddModal(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6">Quick Add Products</Typography>
            <IconButton onClick={() => setShowQuickAddModal(false)}>
              <Close />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent>
          {/* Search and Filters */}
          <Box sx={{ mb: 3 }}>
            <TextField
              fullWidth
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search />
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 2 }}
            />
            
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Category</InputLabel>
              <Select
                value={selectedCategory || ''}
                label="Category"
                onChange={(e) => setSelectedCategory(e.target.value || null)}
              >
                <MenuItem value="">
                  <em>All Categories</em>
                </MenuItem>
                {getCategories().map((category) => (
                  <MenuItem key={category} value={category}>
                    {category}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          {quickAddError && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setQuickAddError(null)}>
              {quickAddError}
            </Alert>
          )}

          {/* Products List — only QUICK_ADD_PAGE_SIZE rows are mounted at a time. */}
          <Box sx={{ maxHeight: 400, overflow: 'auto' }}>
            {quickAddLoading && getFilteredQuickAddProducts().length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <CircularProgress size={24} />
              </Box>
            ) : getFilteredQuickAddProducts().length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                {searchQuery.trim().length === 1
                  ? 'Type at least 2 characters to search the catalogue.'
                  : 'No products found. Try adjusting your search or filters.'}
              </Typography>
            ) : (
              <Grid container spacing={2}>
                {getFilteredQuickAddProducts().slice(0, quickAddVisibleCount).map((product) => (
                  <Grid item xs={12} key={product.id}>
                    <Paper
                      sx={{
                        p: 2,
                        border: product.selected ? '2px solid' : '1px solid',
                        borderColor: product.selected ? 'primary.main' : 'divider',
                        bgcolor: product.selected ? 'primary.50' : 'background.paper'
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <Checkbox
                          checked={product.selected}
                          onChange={(e) => {
                            setQuickAddProducts(prev =>
                              prev.map(p =>
                                p.id === product.id ? { ...p, selected: e.target.checked } : p
                              )
                            );
                          }}
                        />
                        
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="subtitle1" fontWeight="medium">
                            {product.name}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {product.brand} • {product.category} • {product.subcategory}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Min Qty: {product.minQty} {product.unit}
                          </Typography>
                        </Box>
                        
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                          <TextField
                            label="Price (₹)"
                            size="small"
                            type="number"
                            value={product.price}
                            onChange={(e) => {
                              setQuickAddProducts(prev =>
                                prev.map(p =>
                                  p.id === product.id ? { ...p, price: e.target.value } : p
                                )
                              );
                            }}
                            sx={{ width: 100 }}
                            disabled={!product.selected}
                            error={product.selected && !(parseFloat(product.price) > 0)}
                            helperText={
                              product.selected && !(parseFloat(product.price) > 0)
                                ? 'Enter a price'
                                : undefined
                            }
                          />
                          
                          <TextField
                            label="Stock"
                            size="small"
                            type="number"
                            value={product.stock}
                            onChange={(e) => {
                              setQuickAddProducts(prev =>
                                prev.map(p =>
                                  p.id === product.id ? { ...p, stock: e.target.value } : p
                                )
                              );
                            }}
                            sx={{ width: 80 }}
                            disabled={!product.selected}
                          />
                        </Box>
                      </Box>
                    </Paper>
                  </Grid>
                ))}
              </Grid>
            )}

            {getFilteredQuickAddProducts().length > quickAddVisibleCount && (
              <Box sx={{ textAlign: 'center', py: 2 }}>
                <Button
                  onClick={() =>
                    setQuickAddVisibleCount(count => count + QUICK_ADD_PAGE_SIZE)
                  }
                >
                  Show more
                </Button>
              </Box>
            )}
          </Box>

          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Showing {Math.min(quickAddVisibleCount, getFilteredQuickAddProducts().length)} of{' '}
            {getFilteredQuickAddProducts().length} loaded
            {quickAddProducts.length >= QUICK_ADD_FETCH_LIMIT &&
              ' — search by name or brand to reach the rest of the catalogue'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button 
            onClick={() => setShowNewProductModal(true)}
            variant="outlined"
            startIcon={<Add />}
          >
            Create New Product
          </Button>
          <Box sx={{ flexGrow: 1 }} />
          {getQuickAddCounts().awaitingPrice > 0 && (
            <Typography variant="caption" color="warning.main" sx={{ mr: 2 }}>
              Set a price for {getQuickAddCounts().awaitingPrice} selected product
              {getQuickAddCounts().awaitingPrice === 1 ? '' : 's'} to continue
            </Typography>
          )}
          <Button onClick={() => setShowQuickAddModal(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleQuickAdd}
            disabled={getQuickAddCounts().ready === 0}
          >
            Add Selected Products ({getQuickAddCounts().ready})
          </Button>
        </DialogActions>
      </Dialog>

      {/* New Product Creation Modal */}
      <Dialog
        open={showNewProductModal}
        onClose={() => setShowNewProductModal(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6">Create New Product</Typography>
            <IconButton onClick={() => setShowNewProductModal(false)}>
              <Close />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Product Name"
                value={newProduct.name}
                onChange={(e) => setNewProduct(prev => ({ ...prev, name: e.target.value }))}
                error={!!newProductErrors.name}
                helperText={newProductErrors.name}
              />
            </Grid>
            
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Brand"
                value={newProduct.brand}
                onChange={(e) => setNewProduct(prev => ({ ...prev, brand: e.target.value }))}
                error={!!newProductErrors.brand}
                helperText={newProductErrors.brand}
              />
            </Grid>
            
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth error={!!newProductErrors.category}>
                <InputLabel>Category</InputLabel>
                <Select
                  value={newProduct.category}
                  label="Category"
                  onChange={(e) => {
                    setNewProduct(prev => ({ 
                      ...prev, 
                      category: e.target.value,
                      subcategory: '' // Reset subcategory when category changes
                    }));
                  }}
                >
                  {getDefaultCategories().map((category) => (
                    <MenuItem key={category} value={category}>
                      {category}
                    </MenuItem>
                  ))}
                </Select>
                {newProductErrors.category && (
                  <Typography variant="caption" color="error" sx={{ ml: 2, mt: 0.5 }}>
                    {newProductErrors.category}
                  </Typography>
                )}
              </FormControl>
            </Grid>
            
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth error={!!newProductErrors.subcategory}>
                <InputLabel>Subcategory</InputLabel>
                <Select
                  value={newProduct.subcategory}
                  label="Subcategory"
                  onChange={(e) => setNewProduct(prev => ({ ...prev, subcategory: e.target.value }))}
                  disabled={!newProduct.category}
                >
                  {newProduct.category && getSubcategories(newProduct.category).map((subcategory) => (
                    <MenuItem key={subcategory} value={subcategory}>
                      {subcategory}
                    </MenuItem>
                  ))}
                </Select>
                {newProductErrors.subcategory && (
                  <Typography variant="caption" color="error" sx={{ ml: 2, mt: 0.5 }}>
                    {newProductErrors.subcategory}
                  </Typography>
                )}
              </FormControl>
            </Grid>
            
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                label="Price (₹)"
                type="number"
                value={newProduct.price}
                onChange={(e) => setNewProduct(prev => ({ ...prev, price: e.target.value }))}
                error={!!newProductErrors.price}
                helperText={newProductErrors.price}
              />
            </Grid>
            
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                label="Min Quantity"
                type="number"
                value={newProduct.minQty}
                onChange={(e) => setNewProduct(prev => ({ ...prev, minQty: e.target.value }))}
                error={!!newProductErrors.minQty}
                helperText={newProductErrors.minQty}
              />
            </Grid>
            
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth>
                <InputLabel>Unit</InputLabel>
                <Select
                  value={newProduct.unit}
                  label="Unit"
                  onChange={(e) => setNewProduct(prev => ({ ...prev, unit: e.target.value }))}
                >
                  <MenuItem value="pcs">Pieces</MenuItem>
                  <MenuItem value="kg">Kilograms</MenuItem>
                  <MenuItem value="g">Grams</MenuItem>
                  <MenuItem value="l">Liters</MenuItem>
                  <MenuItem value="ml">Milliliters</MenuItem>
                  <MenuItem value="box">Box</MenuItem>
                  <MenuItem value="pack">Pack</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            
            <Grid item xs={12}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Typography variant="subtitle2" color="text.secondary">
                  Product Image (Optional)
                </Typography>
                
                {newProduct.imagePreview ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Avatar
                      src={newProduct.imagePreview}
                      sx={{ width: 80, height: 80, borderRadius: 2 }}
                      variant="rounded"
                    />
                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        {newProduct.image?.name}
                      </Typography>
                      <Button
                        size="small"
                        color="error"
                        onClick={removeImage}
                        startIcon={<Delete />}
                      >
                        Remove
                      </Button>
                    </Box>
                  </Box>
                ) : (
                  <Box>
                    <input
                      accept="image/*"
                      style={{ display: 'none' }}
                      id="image-upload"
                      type="file"
                      onChange={handleImageUpload}
                    />
                    <label htmlFor="image-upload">
                      <Button
                        variant="outlined"
                        component="span"
                        startIcon={<CloudUpload />}
                        sx={{ mb: 1 }}
                      >
                        Upload Image
                      </Button>
                    </label>
                    <Typography variant="caption" display="block" color="text.secondary">
                      Supported formats: JPG, PNG, GIF (Max 5MB)
                    </Typography>
                  </Box>
                )}
              </Box>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowNewProductModal(false)}>Cancel</Button>
          <Button 
            onClick={handleCreateNewProduct}
            variant="contained"
          >
            Create Product
          </Button>
        </DialogActions>
      </Dialog>
    </MainLayout>
  );
}

/**
 * useSearchParams() forces a client-side bailout, which Next.js requires to sit
 * inside a Suspense boundary. Without it this route failed production
 * prerendering with "useSearchParams() should be wrapped in a suspense boundary".
 */
export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardPageContent />
    </Suspense>
  );
}
