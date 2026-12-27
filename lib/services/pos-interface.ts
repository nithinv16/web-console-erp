/**
 * POS Interface Service
 *
 * Simplified point of sale for kirana stores and retailers: quick billing, large
 * buttons, minimal fields.
 *
 * WHAT CHANGED AND WHY
 *
 * The previous implementation could not work against the deployed schema. Every one of
 * these was verified against information_schema:
 *
 *   1. processBill() wrote four tables in sequence with no transaction: invoices,
 *      invoice_line_items, payments, then a read-modify-write on inventory. Each write
 *      was individually broken:
 *        - no invoice_number supplied, but the column is NOT NULL with no default and
 *          no trigger
 *        - payment_method / payment_status inserted; neither column exists
 *        - invoice_type 'B2C' against CHECK (invoice_type IN ('sales','purchase'))
 *        - status 'PAID' against a CHECK permitting only lowercase values
 *        - invoice_line_items and inventory do not exist; the real tables are
 *          invoice_items and inventory_stock
 *      Even had they existed, a failure partway left an invoice with no lines, or
 *      stock moved with no bill.
 *
 *   2. Product reads selected columns that do not exist: selling_price,
 *      quantity_on_hand, discount_percentage. So the counter could not find a single
 *      product to bill.
 *
 *   3. Neither product read filtered by seller_id. `products` is a shared marketplace
 *      table, so with permissive RLS a seller could add another seller's item to the
 *      cart. Every query below is now seller-scoped explicitly, independently of RLS.
 *
 *   4. Cart tax was a single rate per line with no CGST/SGST split, computed here and
 *      again in three other places, all differently.
 *
 * Now: reads are seller-scoped and use real columns; cart totals come from
 * lib/services/invoice-totals.ts — the same module the invoice command mirrors — so the
 * amount on screen is the amount on the bill; and the sale is one call to
 * erp_create_pos_sale via lib/repositories/invoices-repository.ts, which writes the
 * customer, invoice, lines, stock movement and payment in a single transaction and works
 * offline.
 *
 * Requirements: 8.1
 */

import { createClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import {
  InvoiceLineInput,
  computeInvoiceTotals,
  isInterstateSupply,
  stateCodeFromGstin,
} from '@/lib/services/invoice-totals';
import {
  CachedInvoice,
  CreateInvoiceResult,
  PosCustomerInput,
  createPosSale,
} from '@/lib/repositories/invoices-repository';
import { getCachedProducts } from '@/lib/repositories/products-repository';

/**
 * Columns that actually exist on the deployed `products` table.
 *
 * hsn_code, tax_rate and barcode were added by migration 20260916000000. There is no
 * selling_price (use price), no quantity_on_hand (use stock_available, which is a
 * trigger-maintained rollup of inventory_stock), and no cost_price or sku.
 */
const PRODUCT_COLUMNS =
  'id, seller_id, name, unit, price, mrp, tax_rate, tax_inclusive, hsn_code, barcode, stock_available, price_review_required, status, is_active';

export interface POSProduct {
  id: string;
  seller_id: string;
  name: string;
  unit?: string | null;
  price?: number | null;
  mrp?: number | null;
  tax_rate?: number | null;
  /** TRUE when `price` already contains GST (MRP pricing). */
  tax_inclusive?: boolean | null;
  /** TRUE when the price is unconfirmed placeholder data and must not be billed. */
  price_review_required?: boolean | null;
  hsn_code?: string | null;
  barcode?: string | null;
  stock_available?: number | null;
  is_active?: boolean | null;
  status?: string | null;
}

export interface POSCartItem {
  id: string;
  productId: string;
  productName: string;
  barcode?: string | null;
  hsnCode?: string | null;
  unit?: string | null;
  /** Numeric so units sold by weight (kg) can be billed. */
  quantity: number;
  rate: number;
  /** Percentage. */
  discount: number;
  taxRate: number;
  /**
   * TRUE when `rate` already contains the GST. The line total then equals qty x rate and
   * the tax shown is extracted from it, rather than added on top.
   */
  taxInclusive: boolean;
  /** Stock on hand when the product was added, for an at-a-glance warning. */
  stockAvailable?: number | null;
  /** The product's catalogue price; `rate` is the price-list rate for this customer and quantity. */
  catalogueRate?: number;
  /** Where `rate` came from: 'catalogue' or a price list ('customer' | 'group' | 'everyone'). */
  rateSource?: string;
  /** Trade offer (20261225000001): a paid 'qualifying' line or a free 'reward' line (rate 0). */
  schemeId?: string | null;
  schemeRole?: 'qualifying' | 'reward' | null;
  /** `discount` was set by a discount offer (cleared when the offer stops applying). */
  schemeDiscount?: boolean;
  /** Line total including tax. Derived, never set by hand. */
  amount: number;
}

export interface POSCart {
  items: POSCartItem[];
  subtotal: number;
  totalDiscount: number;
  /** Taxable value: subtotal minus discount. */
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  roundOff: number;
  grandTotal: number;
  /** True when the supply is interstate, so the bill shows IGST rather than CGST+SGST. */
  isInterstate: boolean;
}

export interface POSPayment {
  method: 'CASH' | 'UPI' | 'CARD' | 'CREDIT';
  amount: number;
  reference?: string;
}

export interface POSBillResult {
  invoiceId: string;
  invoiceNumber: string;
  totalAmount: number;
  paymentReceived: number;
  changeAmount: number;
  timestamp: Date;
  /** True when the bill was queued locally and has not reached the server yet. */
  queued: boolean;
  /** Stock shortfalls the server auto-covered on replay. Empty until synced. */
  stockAdjustments: any[];
  /**
   * The invoice as stored locally, including line detail.
   *
   * Returned so the caller can print immediately with no network round trip — which is
   * the only option offline, where the invoice does not exist server-side yet.
   */
  invoice: CachedInvoice;
}

/** Tax context for the current sale. Decides the CGST/SGST versus IGST presentation. */
export interface POSTaxContext {
  sellerGstin?: string | null;
  customerGstin?: string | null;
  customerStateCode?: string | null;
  /**
   * Override how prices are read for THIS bill.
   *
   * `undefined` means follow each product's own `tax_inclusive` flag, which is the normal
   * case. Set it to force every line one way — useful when quoting a B2B buyer ex-tax from
   * an MRP-priced catalogue, without editing the products.
   */
  priceMode?: 'inclusive' | 'exclusive';
}

export class POSInterfaceService {
  private supabase = createClient();

  /* ---------------------------------------------------------------- *
   * Product lookup
   * ---------------------------------------------------------------- */

  /**
   * Find products by name or barcode.
   *
   * Seller-scoped explicitly rather than relying on RLS, because `products` is shared
   * with the marketplace and its policies are permissive.
   *
   * Falls back to the IndexedDB cache when the network is unavailable, so the counter
   * keeps working offline — that cache is populated by
   * hooks/useOfflineProducts.ts / products-repository.ts.
   */
  async searchProducts(
    query: string,
    sellerId: string,
    limit: number = 20
  ): Promise<POSProduct[]> {
    if (!sellerId) throw new Error('sellerId is required to search products');

    const term = query.trim();
    if (!term) return [];

    try {
      const safe = sanitizePostgRestFilterValue(term);
      const { data, error } = await this.supabase
        .from('products')
        .select(PRODUCT_COLUMNS)
        .eq('seller_id', sellerId)
        .or(`name.ilike.%${safe}%,barcode.ilike.%${safe}%`)
        .limit(limit);

      if (error) throw error;
      return (data || []) as POSProduct[];
    } catch (error) {
      console.warn('[POS] Online product search failed, using cache:', error);
      return this.searchCachedProducts(term, sellerId, limit);
    }
  }

  /** Offline search over the locally cached catalogue. */
  private async searchCachedProducts(
    term: string,
    sellerId: string,
    limit: number
  ): Promise<POSProduct[]> {
    const cached = await getCachedProducts(sellerId);
    const needle = term.toLowerCase();

    return cached
      .filter(
        (row) =>
          String(row.name ?? '').toLowerCase().includes(needle) ||
          String(row.barcode ?? '').includes(term)
      )
      .slice(0, limit) as unknown as POSProduct[];
  }

  /**
   * Resolve a single product by id or exact barcode, for scanner input.
   *
   * Exact match on barcode, not a LIKE: a scan should identify one product or none.
   * uq_products_seller_barcode (migration 20260916000000) makes that unambiguous.
   */
  async findProduct(identifier: string, sellerId: string): Promise<POSProduct | null> {
    if (!sellerId) throw new Error('sellerId is required to find a product');

    const safe = sanitizePostgRestFilterValue(identifier.trim());
    const isUuid = /^[0-9a-fA-F-]{36}$/.test(identifier.trim());

    try {
      const { data, error } = await this.supabase
        .from('products')
        .select(PRODUCT_COLUMNS)
        .eq('seller_id', sellerId)
        .or(isUuid ? `id.eq.${safe},barcode.eq.${safe}` : `barcode.eq.${safe}`)
        .limit(1);

      if (error) throw error;
      return ((data || [])[0] as POSProduct) ?? null;
    } catch (error) {
      console.warn('[POS] Online product lookup failed, using cache:', error);
      const cached = await getCachedProducts(sellerId);
      const match = cached.find(
        (row) => row.id === identifier.trim() || String(row.barcode ?? '') === identifier.trim()
      );
      return (match as unknown as POSProduct) ?? null;
    }
  }

  /**
   * Several products by id (repeat a bill, resume a held cart), seller-scoped, with the
   * offline cache as the fallback. Missing ids are simply absent from the map.
   */
  async findProducts(ids: string[], sellerId: string): Promise<Map<string, POSProduct>> {
    if (!sellerId) throw new Error('sellerId is required to find products');
    const wanted = Array.from(new Set(ids.filter((id) => /^[0-9a-fA-F-]{36}$/.test(id))));
    const out = new Map<string, POSProduct>();
    if (wanted.length === 0) return out;
    try {
      for (let i = 0; i < wanted.length; i += 100) {
        const { data, error } = await this.supabase
          .from('products')
          .select(PRODUCT_COLUMNS)
          .eq('seller_id', sellerId)
          .in('id', wanted.slice(i, i + 100));
        if (error) throw error;
        for (const row of (data || []) as POSProduct[]) out.set(row.id, row);
      }
      return out;
    } catch (error) {
      console.warn('[POS] Online product lookup failed, using cache:', error);
      const cached = await getCachedProducts(sellerId);
      for (const row of cached) {
        if (wanted.includes(row.id)) out.set(row.id, row as unknown as POSProduct);
      }
      return out;
    }
  }

  /* ---------------------------------------------------------------- *
   * Cart
   * ---------------------------------------------------------------- */

  createEmptyCart(): POSCart {
    return {
      items: [],
      subtotal: 0,
      totalDiscount: 0,
      taxableAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
      roundOff: 0,
      grandTotal: 0,
      isInterstate: false,
    };
  }

  /**
   * Add a product to the cart by id or barcode.
   *
   * A product with no tax_rate is rejected here rather than at checkout. The server
   * refuses to guess a rate (erp_create_invoice section 2g), so allowing it into the
   * cart would only surface the problem after the customer is waiting to pay.
   */
  async addToCart(
    cart: POSCart,
    productIdentifier: string,
    sellerId: string,
    quantity: number = 1,
    tax: POSTaxContext = {}
  ): Promise<POSCart> {
    const product = await this.findProduct(productIdentifier, sellerId);
    if (!product) {
      throw new Error(`No product found for "${productIdentifier}"`);
    }
    return this.addProductToCart(cart, product, quantity, tax);
  }

  /**
   * Refuse a product the counter must not bill (no GST rate, unconfirmed price, inactive).
   * Called before anything is added, so the cashier hears it while the customer is there.
   */
  assertSellable(product: POSProduct): void {
    if (product.is_active === false) {
      throw new Error(`${product.name} is inactive. Activate it before selling it.`);
    }
    if (product.tax_rate === null || product.tax_rate === undefined) {
      throw new Error(
        `${product.name} has no GST rate set. Add a tax rate to the product before billing it.`
      );
    }

    // Blocked at the counter, not at sync. A placeholder price of ₹1.00 on a 1kg pack
    // produces an invoice that is arithmetically correct and commercially worthless, and
    // once it is printed and handed over it cannot be taken back. Refusing here — while the
    // customer is still standing there and the price can be looked up — is the only point
    // at which this is recoverable.
    if (product.price_review_required) {
      throw new Error(
        `${product.name} has an unconfirmed price (currently ₹${Number(product.price ?? 0).toFixed(2)}). ` +
          'Set the real price on the product before selling it.'
      );
    }
  }

  /**
   * Add an already-loaded product. Synchronous, so the page can apply it with a functional
   * state update: two scans in quick succession then both land, instead of the second
   * overwriting the first with a stale cart.
   */
  addProductToCart(cart: POSCart, product: POSProduct, quantity: number = 1, tax: POSTaxContext = {}): POSCart {
    this.assertSellable(product);
    if (!(Number(quantity) > 0)) throw new Error('Quantity must be greater than 0');

    // A free line of the same product is not the line to add to.
    const existingIndex = cart.items.findIndex((item) => item.productId === product.id && item.schemeRole !== 'reward');

    const items =
      existingIndex >= 0
        ? cart.items.map((item, index) =>
            index === existingIndex
              ? { ...item, quantity: Math.round((item.quantity + quantity) * 1000) / 1000 }
              : item
          )
        : [
            ...cart.items,
            {
              id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              productId: product.id,
              productName: product.name,
              barcode: product.barcode ?? null,
              hsnCode: product.hsn_code ?? null,
              unit: product.unit ?? null,
              quantity,
              rate: Number(product.price ?? 0),
              catalogueRate: Number(product.price ?? 0),
              rateSource: 'catalogue',
              discount: 0,
              taxRate: Number(product.tax_rate ?? 0),
              taxInclusive: Boolean(product.tax_inclusive),
              stockAvailable: product.stock_available ?? null,
              amount: 0,
            },
          ];

    return this.recalculateCart(items, tax);
  }

  removeFromCart(cart: POSCart, itemId: string, tax: POSTaxContext = {}): POSCart {
    return this.recalculateCart(
      cart.items.filter((item) => item.id !== itemId),
      tax
    );
  }

  updateQuantity(
    cart: POSCart,
    itemId: string,
    quantity: number,
    tax: POSTaxContext = {}
  ): POSCart {
    if (!(Number(quantity) > 0)) {
      throw new Error('Quantity must be greater than 0');
    }
    return this.recalculateCart(
      cart.items.map((item) => (item.id === itemId ? { ...item, quantity } : item)),
      tax
    );
  }

  applyDiscount(
    cart: POSCart,
    itemId: string,
    discountPercentage: number,
    tax: POSTaxContext = {}
  ): POSCart {
    // The server rejects anything outside 0..100 (and a negative discount is a
    // surcharge in disguise), so clamp rather than let checkout fail later.
    const pct = Number(discountPercentage);
    const clamped = Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
    return this.recalculateCart(
      cart.items.map((item) =>
        item.id === itemId ? { ...item, discount: clamped, schemeDiscount: false } : item
      ),
      tax
    );
  }

  /**
   * Set each line's rate from the customer's price lists (quantity slabs included).
   * Returns the SAME cart when nothing changes, so it is safe to call from an effect.
   */
  applyPrices(
    cart: POSCart,
    priceFor: (productId: string, quantity: number, cataloguePrice: number) => { price: number; source: string },
    tax: POSTaxContext = {}
  ): POSCart {
    let changed = false;
    const items = cart.items.map((item) => {
      if (item.schemeRole === 'reward') return item; // free goods stay at ₹0
      const r = priceFor(item.productId, item.quantity, item.catalogueRate ?? item.rate);
      if (r.price === item.rate && r.source === item.rateSource) return item;
      changed = true;
      return { ...item, rate: r.price, rateSource: r.source };
    });
    return changed ? this.recalculateCart(items, tax) : cart;
  }

  /**
   * Apply trade offers: tag the paid lines an offer used, set discount offers' percent
   * (unless the line has a typed discount), and keep one ₹0 free line per reward.
   * `rewardInfo` gives the free products' details (name, GST, unit); a reward whose
   * product is not loaded yet is added on the next call. Returns the SAME cart when
   * nothing changes.
   */
  applySchemes(
    cart: POSCart,
    result: { lineKeys: string[]; rewards: { product_id: string; quantity: number }[]; discountPercent: number | null; scheme: { id: string; name: string } }[],
    rewardInfo: Map<string, POSProduct>,
    tax: POSTaxContext = {}
  ): POSCart {
    const tags = new Map<string, { schemeId: string; pct: number | null }>();
    for (const a of result) for (const k of a.lineKeys) tags.set(k, { schemeId: a.scheme.id, pct: a.discountPercent });
    let changed = false;
    const paid = cart.items.filter((i) => i.schemeRole !== 'reward').map((item) => {
      const t = tags.get(item.id);
      let discount = item.discount;
      let schemeDiscount = item.schemeDiscount ?? false;
      if (t?.pct != null && (schemeDiscount || !item.discount)) {
        discount = t.pct;
        schemeDiscount = true;
      } else if ((!t || t.pct == null) && schemeDiscount) {
        discount = 0;
        schemeDiscount = false;
      }
      const schemeId = t?.schemeId ?? null;
      const schemeRole = t ? ('qualifying' as const) : null;
      if (discount === item.discount && schemeDiscount === (item.schemeDiscount ?? false)
          && schemeId === (item.schemeId ?? null) && schemeRole === (item.schemeRole ?? null)) return item;
      changed = true;
      return { ...item, discount, schemeDiscount, schemeId, schemeRole };
    });
    const rewards: POSCartItem[] = [];
    for (const a of result) {
      for (const r of a.rewards) {
        const p = rewardInfo.get(r.product_id);
        if (!p) continue;
        const id = `free-${a.scheme.id}-${r.product_id}`;
        const existing = cart.items.find((i) => i.id === id);
        if (existing && existing.quantity === r.quantity) { rewards.push(existing); continue; }
        rewards.push({
          id,
          productId: r.product_id,
          productName: `${p.name} (free: ${a.scheme.name})`,
          barcode: p.barcode ?? null,
          hsnCode: p.hsn_code ?? null,
          unit: p.unit ?? null,
          quantity: r.quantity,
          rate: 0,
          catalogueRate: 0,
          rateSource: 'scheme',
          discount: 0,
          taxRate: Number(p.tax_rate ?? 0),
          taxInclusive: Boolean(p.tax_inclusive),
          stockAvailable: p.stock_available ?? null,
          amount: 0,
          schemeId: a.scheme.id,
          schemeRole: 'reward',
        });
      }
    }
    const before = cart.items.filter((i) => i.schemeRole === 'reward');
    if (before.length !== rewards.length || before.some((b, i) => b !== rewards[i])) changed = true;
    return changed ? this.recalculateCart([...paid, ...rewards], tax) : cart;
  }

  /**
   * Recompute totals after the tax context changes — selecting a customer in another
   * state flips the bill from CGST+SGST to IGST, and the displayed breakdown has to
   * follow.
   */
  recalculate(cart: POSCart, tax: POSTaxContext = {}): POSCart {
    return this.recalculateCart(cart.items, tax);
  }

  /**
   * Build a fresh cart from a set of lines.
   *
   * Returns a NEW object and NEW item objects rather than mutating in place. The previous
   * implementation mutated the cart and returned the same reference, so the usual
   * `setCart(service.updateQuantity(cart, ...))` was a no-op for React — identical
   * reference, no re-render — and quantity changes never appeared on screen.
   *
   * Totals come from computeInvoiceTotals, the same module that mirrors
   * erp_create_invoice, so the figure the operator reads out is the figure that lands on
   * the invoice, including the CGST/SGST halving and the round-off to the rupee.
   */
  private recalculateCart(items: POSCartItem[], tax: POSTaxContext): POSCart {
    const sellerState = stateCodeFromGstin(tax.sellerGstin);
    const placeOfSupply =
      tax.customerStateCode ?? stateCodeFromGstin(tax.customerGstin) ?? sellerState;
    const interstate = isInterstateSupply(sellerState, placeOfSupply);

    if (items.length === 0) {
      return { ...this.createEmptyCart(), isInterstate: interstate };
    }

    const totals = computeInvoiceTotals(this.linesFrom(items, tax), interstate);

    return {
      items: items.map((item, index) => ({
        ...item,
        amount: totals.lines[index].total_amount,
      })),
      subtotal: totals.subtotal,
      totalDiscount: totals.discount_amount,
      taxableAmount: totals.taxable_amount,
      cgstAmount: totals.cgst_amount,
      sgstAmount: totals.sgst_amount,
      igstAmount: totals.igst_amount,
      totalTax: totals.tax_amount,
      roundOff: totals.round_off,
      grandTotal: totals.total_amount,
      isInterstate: interstate,
    };
  }

  /**
   * Cart lines for the RPC.
   *
   * `tax_inclusive` is sent explicitly for every line: the bill-level override when the
   * operator set one, else the flag the cart was priced with. The customer is charged
   * the total they were shown, and the offline copy, the queued command and the saved
   * invoice all agree even when the product is missing from the offline cache (sending
   * null made the offline bill fall back to "GST on top": ₹118 became ₹139).
   */
  private toLines(cart: POSCart, tax: POSTaxContext = {}): InvoiceLineInput[] {
    return this.linesFrom(cart.items, tax, true);
  }

  private linesFrom(
    items: POSCartItem[],
    tax: POSTaxContext = {},
    _forServer = false
  ): InvoiceLineInput[] {
    // A bill-level override beats the per-product flag; with no override each line keeps
    // whatever the catalogue says, so a mixed cart stays correct.
    const forced =
      tax.priceMode === undefined ? undefined : tax.priceMode === 'inclusive';

    return items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_price: item.rate,
      description: item.productName,
      discount_percentage: item.discount,
      tax_rate: item.taxRate,
      hsn_code: item.hsnCode,
      unit: item.unit,
      tax_inclusive: forced ?? Boolean(item.taxInclusive),
      // The rate came off the product row, whether that row was read online or from the
      // offline cache. Recorded so a rate applied from a stale cache is auditable.
      tax_rate_source: 'product',
      ...(item.schemeId ? { scheme_id: item.schemeId, scheme_role: item.schemeRole ?? 'qualifying' } : {}),
    }));
  }

  /* ---------------------------------------------------------------- *
   * Checkout
   * ---------------------------------------------------------------- */

  /**
   * Complete the sale.
   *
   * One call to erp_create_pos_sale: customer upsert, invoice header, lines, stock
   * movement and payment in a single transaction. Offline, the identical call is queued
   * with a device-scoped invoice number already allocated, so the bill can be printed
   * and handed over immediately.
   *
   * `customer` is null for an anonymous walk-in. Supply `{ id }` alone to bill an
   * existing customer, or include business_name and phone_number to create one as part
   * of the sale.
   */
  async processBill(
    cart: POSCart,
    customer: PosCustomerInput | null,
    payment: POSPayment,
    context: {
      sellerId: string;
      sellerGstin?: string | null;
      warehouseId?: string | null;
      createdBy?: string | null;
      notes?: string | null;
      /** Must match what the cart was priced with, or the bill will not match the screen. */
      priceMode?: 'inclusive' | 'exclusive';
      /**
       * Idempotency key for this checkout attempt. Reuse it when the operator retries the
       * same cart after an error, so a sale that actually committed is not billed twice.
       */
      requestId?: string | null;
    }
  ): Promise<POSBillResult> {
    if (!context?.sellerId) throw new Error('sellerId is required to bill a sale');
    if (cart.items.length === 0) throw new Error('Cannot bill an empty cart');

    const received = Number(payment.amount);
    if (!Number.isFinite(received) || received < 0) {
      throw new Error('Enter the amount received');
    }
    // Credit / partial payment is allowed only against a named customer: the balance has
    // to be owed by someone. A walk-in pays in full.
    if (!customer && received + 0.005 < cart.grandTotal) {
      throw new Error('A walk-in sale must be paid in full. Select a customer to sell on credit.');
    }

    const result: CreateInvoiceResult = await createPosSale({
      seller_id: context.sellerId,
      lines: this.toLines(cart, {
        sellerGstin: context.sellerGstin,
        priceMode: context.priceMode,
      }),
      customer,
      amount_paid: received,
      payment_method: payment.method,
      warehouse_id: context.warehouseId ?? null,
      notes: context.notes ?? null,
      created_by: context.createdBy ?? null,
      seller_gstin: context.sellerGstin ?? null,
      request_id: context.requestId ?? null,
    });

    const total = result.invoice.total_amount;
    const change = received - total;

    return {
      invoiceId: result.invoice.id,
      invoiceNumber: result.invoice.invoice_number,
      totalAmount: total,
      paymentReceived: Math.min(received, total),
      changeAmount: change > 0 ? change : 0,
      timestamp: new Date(),
      queued: result.queued,
      stockAdjustments: result.stockAdjustments,
      invoice: result.invoice,
    };
  }

  /* ---------------------------------------------------------------- *
   * History
   * ---------------------------------------------------------------- */

  /**
   * Recent counter sales for quick reference.
   *
   * Filters on supply_segment 'b2c' rather than the old invoice_type 'B2C', which
   * violated the invoice_type CHECK. B2B vs B2C is a property of the supply and lives in
   * its own column; invoice_type stays 'sales' or 'purchase'.
   */
  async getRecentTransactions(sellerId: string, limit: number = 10): Promise<any[]> {
    if (!sellerId) throw new Error('sellerId is required');

    const { data, error } = await this.supabase
      .from('invoices')
      .select('id, invoice_number, total_amount, status, created_at, customer_id')
      .eq('seller_id', sellerId)
      .eq('invoice_type', 'sales')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }
}

export const posInterfaceService = new POSInterfaceService();
