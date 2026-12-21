// @ts-nocheck
import { createClient } from '@supabase/supabase-js';
import { Database } from '../types/database';
import { createBarcodeSearchQuery, logBarcodeScan, generateTestBarcode } from '../utils/barcode';
import { sanitizePostgRestFilterValue } from '../lib/utils/sql-injection-prevention';

type SupabaseClient = ReturnType<typeof createClient<Database>>;

/**
 * Generate barcode for a product
 */
export const generateBarcode = async (
  supabase: SupabaseClient,
  {
    companyId,
    productId,
    format = 'EAN-13',
    prefix = ''
  }: {
    companyId: string;
    productId: string;
    format?: 'EAN-13' | 'EAN-8' | 'UPC-A' | 'Code128';
    prefix?: string;
  }
) => {
  try {
    // Generate a unique barcode
    let barcode = '';
    let isUnique = false;
    let attempts = 0;
    const maxAttempts = 10;

    while (!isUnique && attempts < maxAttempts) {
      barcode = generateTestBarcode(format);
      
      // Add prefix if provided
      if (prefix && format === 'Code128') {
        barcode = prefix + barcode;
      }

      // Check if barcode already exists
      const safeBarcode = sanitizePostgRestFilterValue(barcode);
      const { data: existing } = await supabase
        .from('erp_products')
        .select('id')
        .eq('company_id', companyId)
        .or(`barcode.eq.${safeBarcode},ean_code.eq.${safeBarcode},upc_code.eq.${safeBarcode},gtin.eq.${safeBarcode}`)
        .single();

      if (!existing) {
        isUnique = true;
      }
      attempts++;
    }

    if (!isUnique) {
      return { barcode: null, error: new Error('Failed to generate unique barcode') };
    }

    // Update product with generated barcode
    const { data, error } = await supabase
      .from('erp_products')
      .update({
        barcode,
        updated_at: new Date().toISOString()
      })
      .eq('id', productId)
      .eq('company_id', companyId)
      .select()
      .single();

    if (error) {
      console.error('Error updating product with barcode:', error);
      return { barcode: null, error };
    }

    return { barcode, product: data, error: null };
  } catch (error) {
    console.error('Error in generateBarcode:', error);
    return { barcode: null, error };
  }
};

/**
 * Generate QR code data for a product
 */
export const generateProductQRData = (product: {
  id: string;
  sku: string;
  name: string;
  barcode?: string;
  brand?: string;
  mrp?: number;
  batch_number?: string;
  expiry_date?: string;
}) => {
  const qrData = {
    type: 'product',
    id: product.id,
    sku: product.sku,
    name: product.name,
    barcode: product.barcode,
    brand: product.brand,
    mrp: product.mrp,
    batch: product.batch_number,
    expiry: product.expiry_date,
    timestamp: new Date().toISOString()
  };

  return JSON.stringify(qrData);
};

/**
 * Parse QR code data
 */
export const parseProductQRData = (qrString: string) => {
  try {
    const data = JSON.parse(qrString);
    
    if (data.type === 'product') {
      return { data, error: null };
    }
    
    return { data: null, error: new Error('Invalid QR code type') };
  } catch (error) {
    console.error('Error parsing QR code:', error);
    return { data: null, error };
  }
};

/**
 * Search products by barcode across ERP products
 */
/**
 * Search a seller's catalogue for a product by barcode.
 *
 * REWRITTEN FOR THE DEPLOYED SCHEMA. The previous version queried a non-existent
 * `erp_products` table, filtered by a `company_id` column that does not exist, joined
 * `erp_inventory`/`erp_warehouses` (also absent) and selected ean_code/upc_code/gtin/
 * cost_price/selling_price/unit_of_measure — none of which are real columns. Postgres
 * rejected the whole statement, surfacing as the empty `{}` error seen when scanning.
 *
 * The deployed `products` table is keyed on seller_id and carries a single `barcode`
 * column (unique per seller; see 20260916000000). There are no separate EAN/UPC/GTIN
 * columns, so a scanned EAN/UPC is matched against `barcode`. `sku` is matched too when
 * present, since a scanner may read an internal SKU code.
 *
 * @param sellerId the current seller (auth.uid()), NOT a company id.
 */
export const searchProductByBarcode = async (
  supabase: SupabaseClient,
  barcode: string,
  sellerId: string
) => {
  try {
    // barcode originates from a scanner/manual entry, so strip PostgREST
    // filter-grammar characters before interpolating it into `.or()` below.
    const safeBarcode = sanitizePostgRestFilterValue(barcode);

    const { data: products, error: searchError } = await (supabase as any)
      .from('products')
      .select('*')
      .eq('seller_id', sellerId)
      .or(`barcode.eq.${safeBarcode},sku.eq.${safeBarcode}`);

    if (searchError) {
      console.error('Error searching products by barcode:', searchError);
      return { products: [], error: searchError };
    }

    // Best-effort scan log; never let a logging failure fail the lookup.
    try {
      await logBarcodeScan(supabase, {
        companyId: sellerId,
        barcode,
        scanType: 'product_lookup',
        productId: products?.[0]?.id,
        scanResult: products && products.length > 0 ? 'success' : 'not_found'
      });
    } catch {
      /* logging is non-critical */
    }

    return { products: products || [], error: null };
  } catch (error) {
    console.error('Error in searchProductByBarcode:', error);
    return { products: [], error };
  }
};

/**
 * Search products in master products catalog
 */
export const searchMasterProductByBarcode = async (
  supabase: SupabaseClient,
  barcode: string
) => {
  try {
    const safeBarcode = sanitizePostgRestFilterValue(barcode);
    const { data: masterProducts, error } = await supabase
      .from('master_products')
      .select('*')
      .or(`barcode.eq.${safeBarcode},ean_code.eq.${safeBarcode},upc_code.eq.${safeBarcode},gtin.eq.${safeBarcode}`)
      .eq('status', 'active');

    if (error) {
      console.error('Error searching master products:', error);
      return { products: [], error };
    }

    return { products: masterProducts || [], error: null };
  } catch (error) {
    console.error('Error in searchMasterProductByBarcode:', error);
    return { products: [], error };
  }
};

/**
 * Create a new stock taking session
 */
export const createStockTakingSession = async (
  supabase: SupabaseClient,
  {
    companyId,
    sessionName,
    warehouseId,
    startedBy,
    notes
  }: {
    companyId: string;
    sessionName: string;
    warehouseId?: string;
    startedBy?: string;
    notes?: string;
  }
) => {
  try {
    const { data, error } = await supabase
      .from('stock_taking_sessions')
      .insert({
        company_id: companyId,
        session_name: sessionName,
        warehouse_id: warehouseId,
        started_by: startedBy,
        notes,
        status: 'active'
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating stock taking session:', error);
      return { session: null, error };
    }

    return { session: data, error: null };
  } catch (error) {
    console.error('Error in createStockTakingSession:', error);
    return { session: null, error };
  }
};

/**
 * Add scanned item to stock taking session
 */
export const addStockTakingItem = async (
  supabase: SupabaseClient,
  {
    sessionId,
    productId,
    warehouseId,
    systemQuantity,
    countedQuantity,
    barcodeScanned,
    scannedBy,
    notes
  }: {
    sessionId: string;
    productId: string;
    warehouseId?: string;
    systemQuantity: number;
    countedQuantity: number;
    barcodeScanned?: string;
    scannedBy?: string;
    notes?: string;
  }
) => {
  try {
    // Check if item already exists in session
    const { data: existingItem } = await supabase
      .from('stock_taking_items')
      .select('*')
      .eq('session_id', sessionId)
      .eq('product_id', productId)
      .single();

    if (existingItem) {
      // Update existing item
      const { data, error } = await supabase
        .from('stock_taking_items')
        .update({
          counted_quantity: countedQuantity,
          scan_count: existingItem.scan_count + 1,
          notes,
          scanned_at: new Date().toISOString()
        })
        .eq('id', existingItem.id)
        .select()
        .single();

      return { item: data, error, isUpdate: true };
    } else {
      // Create new item
      const { data, error } = await supabase
        .from('stock_taking_items')
        .insert({
          session_id: sessionId,
          product_id: productId,
          warehouse_id: warehouseId,
          system_quantity: systemQuantity,
          counted_quantity: countedQuantity,
          barcode_scanned: barcodeScanned,
          scan_count: 1,
          scanned_by: scannedBy,
          notes
        })
        .select()
        .single();

      return { item: data, error, isUpdate: false };
    }
  } catch (error) {
    console.error('Error in addStockTakingItem:', error);
    return { item: null, error, isUpdate: false };
  }
};

/**
 * Get stock taking session with items
 */
export const getStockTakingSession = async (
  supabase: SupabaseClient,
  sessionId: string
) => {
  try {
    const { data: session, error: sessionError } = await supabase
      .from('stock_taking_sessions')
      .select(`
        *,
        erp_warehouses(
          id,
          name,
          code
        )
      `)
      .eq('id', sessionId)
      .single();

    if (sessionError) {
      return { session: null, items: [], error: sessionError };
    }

    const { data: items, error: itemsError } = await supabase
      .from('stock_taking_items')
      .select(`
        *,
        erp_products(
          id,
          sku,
          name,
          brand,
          unit_of_measure,
          barcode,
          images
        )
      `)
      .eq('session_id', sessionId)
      .order('scanned_at', { ascending: false });

    return {
      session,
      items: items || [],
      error: itemsError
    };
  } catch (error) {
    console.error('Error in getStockTakingSession:', error);
    return { session: null, items: [], error };
  }
};

/**
 * Complete stock taking session
 */
export const completeStockTakingSession = async (
  supabase: SupabaseClient,
  sessionId: string,
  notes?: string
) => {
  try {
    const { data, error } = await supabase
      .from('stock_taking_sessions')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        notes
      })
      .eq('id', sessionId)
      .select()
      .single();

    if (error) {
      console.error('Error completing stock taking session:', error);
      return { session: null, error };
    }

    return { session: data, error: null };
  } catch (error) {
    console.error('Error in completeStockTakingSession:', error);
    return { session: null, error };
  }
};

/**
 * Get barcode scan analytics
 */
export const getBarcodeAnalytics = async (
  supabase: SupabaseClient,
  companyId: string,
  dateFrom?: string,
  dateTo?: string
) => {
  try {
    let query = supabase
      .from('barcode_scan_logs')
      .select('*')
      .eq('company_id', companyId);

    if (dateFrom) {
      query = query.gte('scanned_at', dateFrom);
    }

    if (dateTo) {
      query = query.lte('scanned_at', dateTo);
    }

    const { data, error } = await query
      .order('scanned_at', { ascending: false })
      .limit(1000);

    if (error) {
      console.error('Error fetching barcode analytics:', error);
      return { logs: [], error };
    }

    // Calculate analytics
    const analytics = {
      totalScans: data.length,
      successfulScans: data.filter(log => log.scan_result === 'success').length,
      failedScans: data.filter(log => log.scan_result === 'not_found').length,
      errorScans: data.filter(log => log.scan_result === 'error').length,
      scansByType: data.reduce((acc, log) => {
        acc[log.scan_type] = (acc[log.scan_type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      scansByDay: data.reduce((acc, log) => {
        const day = new Date(log.scanned_at).toISOString().split('T')[0];
        acc[day] = (acc[day] || 0) + 1;
        return acc;
      }, {} as Record<string, number>)
    };

    return { logs: data, analytics, error: null };
  } catch (error) {
    console.error('Error in getBarcodeAnalytics:', error);
    return { logs: [], analytics: null, error };
  }
};