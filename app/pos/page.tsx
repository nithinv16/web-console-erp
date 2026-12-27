'use client';

/**
 * Simplified POS interface for kirana stores.
 *
 * Large buttons, minimal fields, works offline.
 *
 * `// @ts-nocheck` was deliberately REMOVED from this file. It was hiding real breakage:
 * the page rendered `product.selling_price` and `product.quantity_on_hand`, neither of
 * which exists on the deployed `products` table, and it called service methods with
 * argument lists that no longer matched. Type errors here are worth seeing.
 *
 * Requirements: 8.1
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  CloudOff as CloudOffIcon,
  Delete as DeleteIcon,
  Payment as PaymentIcon,
  Person as PersonIcon,
  PersonAdd as PersonAddIcon,
  PauseCircle as HoldIcon,
  PlayCircle as ResumeIcon,
  PointOfSale as RegisterIcon,
  Print as PrintIcon,
  Remove as RemoveIcon,
  Replay as RepeatIcon,
  ShoppingCart as CartIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { pwaService } from '@/lib/services/pwa';
import {
  POSCart,
  POSPayment,
  POSProduct,
  POSTaxContext,
  posInterfaceService,
} from '@/lib/services/pos-interface';
import {
  CachedCustomer,
  cacheCustomers,
  fetchCustomersOnline,
  getCachedCustomers,
  searchCachedCustomers,
  upsertCustomer,
} from '@/lib/repositories/customers-repository';
import { syncMarketplaceCustomers } from '@/lib/repositories/marketplace-customers';
import { createClient } from '@/lib/supabase';
import type {
  CachedInvoice,
  PosCustomerInput,
} from '@/lib/repositories/invoices-repository';
import type { InvoicePrintFormat } from '@/lib/services/invoice-print';
import { addressText, buildRenderModel, docFromCached } from '@/lib/services/invoice-render/model';
import { printRenderModel } from '@/lib/services/invoice-render/html';
import { defaultDesignsCached } from '@/lib/repositories/invoice-designs';
import { newRequestId } from '@/lib/services/erp-rpc';
import { useCustomerPrices } from '@/hooks/useCustomerPrices';
import { useCustomerSchemes, schemeErrorMessage } from '@/hooks/useCustomerSchemes';
import SchemeOffersPanel from '@/components/erp/SchemeOffersPanel';
import CreditBlockDialog from '@/components/erp/CreditBlockDialog';
import { parseCreditError } from '@/lib/repositories/credit';
import { SOURCE_LABEL, pickPrice } from '@/lib/services/price-lists/resolve';
import { loadCustomerPrices } from '@/hooks/useCustomerPrices';
import { getDeviceId } from '@/lib/repositories/invoice-numbering';
import {
  BarcodeMatch,
  PosSession,
  RepeatableBill,
  billItems,
  cachedOpenSession,
  getOpenSession,
  refreshPackBarcodeCache,
  resolveBarcode,
} from '@/lib/repositories/counter';
import { HeldCart, discardHeldCart, holdCart, listHeldCarts, takeHeldCart } from '@/lib/services/pos-counter/held-carts';
import {
  PrintFormat,
  PrintJob,
  enqueuePrint,
  markPrinted,
  pendingPrintJobs,
  recordPrintAttempt,
} from '@/lib/services/pos-counter/print-queue';
import { createScanGate, looksLikeBarcode, parseCounterInput, unitsForScan } from '@/lib/services/pos-counter/scan';
import {
  BasketLine,
  ComparedLine,
  RateFor,
  basketFromInvoiceItems,
  compareBasket,
  linesToAdd,
  needsReview,
} from '@/lib/services/pos-counter/repeat';
import { readJson, writeJson } from '@/lib/services/pos-counter/local-store';
import RegisterDialog from '@/components/pos/RegisterDialog';
import BasketReviewDialog from '@/components/pos/BasketReviewDialog';
import RepeatBillDialog from '@/components/pos/RepeatBillDialog';

type PriceMode = 'auto' | 'inclusive' | 'exclusive';

/** A held or repeated basket waiting for the cashier's review. */
interface PendingReview {
  title: string;
  subtitle: string | null;
  rows: ComparedLine[];
  products: Map<string, POSProduct>;
  rateFor: RateFor;
  customer: CachedCustomer | null;
  priceMode: PriceMode;
  repeatOf: string | null;
  heldId: string | null;
}

/** Units sold by measure, where a fractional quantity (1.25 kg) is normal. */
const MEASURED_UNITS = new Set(['kg', 'kgs', 'g', 'gm', 'gms', 'gram', 'grams', 'l', 'ltr', 'litre', 'liter', 'ml', 'm', 'meter', 'metre', 'cm', 'ft']);

function isMeasuredUnit(unit?: string | null): boolean {
  return MEASURED_UNITS.has(String(unit ?? '').trim().toLowerCase());
}

const money = (value: number): string =>
  `₹${Number(value ?? 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function POSPage() {
  const { user, sellerDetails } = useAuth();
  const sellerId = user?.id ?? null;
  const sellerGstin = sellerDetails?.gst_number ?? null;

  const [cart, setCart] = useState<POSCart>(posInterfaceService.createEmptyCart());
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<POSProduct[]>([]);
  const [isOnline, setIsOnline] = useState(true);

  /**
   * How prices are read for this bill.
   *
   * 'auto' follows each product's own tax_inclusive flag, which is the normal case and
   * keeps a mixed cart correct. The other two force every line, for the case where an
   * MRP-priced catalogue is being quoted ex-tax to a trade buyer.
   */
  const [priceMode, setPriceMode] = useState<PriceMode>('auto');

  // Customer
  const [customer, setCustomer] = useState<CachedCustomer | null>(null);
  const [customers, setCustomers] = useState<CachedCustomer[]>([]);
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', gstin: '' });
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Payment
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD'>('CASH');
  const [billing, setBilling] = useState(false);
  // Re-entry guard for checkout: `billing` state lags a render behind a double click.
  const billingRef = useRef(false);
  // One idempotency key per checkout attempt of an unchanged cart. A retry after a
  // network error reuses it (the first attempt may have committed); any cart, customer or
  // payment change, or a completed sale, starts a new one.
  const checkoutKeyRef = useRef<string>(newRequestId('pos_sale'));
  // Quantity being typed, per cart line, so "1." or "" can be edited before it is valid.
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});

  const [billResult, setBillResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  /**
   * The invoice just billed, plus the customer it was billed to.
   *
   * Held so it can be printed without a network round trip. The customer is captured
   * here because the selection is cleared as soon as the sale completes, ready for the
   * next customer.
   */
  const [lastBill, setLastBill] = useState<{
    invoice: CachedInvoice;
    customer: CachedCustomer | null;
  } | null>(null);

  /**
   * Tax context for the cart. Selecting a customer in another state flips the bill from
   * CGST+SGST to IGST, so the cart is recalculated whenever this changes.
   */
  const taxContext: POSTaxContext = useMemo(
    () => ({
      sellerGstin,
      customerGstin: customer?.gst_number ?? null,
      customerStateCode: customer?.state_code ?? null,
      priceMode: priceMode === 'auto' ? undefined : priceMode,
    }),
    [sellerGstin, customer?.gst_number, customer?.state_code, priceMode]
  );

  useEffect(() => {
    return pwaService.onOnlineStatusChange(setIsOnline);
  }, []);

  // Customers: paint the cached list first so the counter works offline, then refresh.
  const loadCustomers = useCallback(async () => {
    if (!sellerId) return;

    const cached = await getCachedCustomers(sellerId);
    if (cached.length > 0) setCustomers(cached);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    try {
      // Shops that order on the DukaaOn app become billable POS customers too.
      await syncMarketplaceCustomers(createClient() as any, sellerId).catch(() => undefined);
      const rows = await fetchCustomersOnline(sellerId);
      await cacheCustomers(rows);
      setCustomers(await getCachedCustomers(sellerId));
    } catch {
      // Cached list already on screen stands.
    }
  }, [sellerId]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  // Price lists: the chosen customer's rates (walk-in = lists for everyone), per quantity.
  const rates = useCustomerPrices(sellerId || '', customer?.id ?? null);
  useEffect(() => {
    if (!rates.enabled) return;
    setCart((current) =>
      current.items.length === 0 ? current : posInterfaceService.applyPrices(current, rates.priceFor, taxContext)
    );
    // Reprice when the rates, a quantity or the lines change. applyPrices returns the same
    // cart when nothing changes, so this does not loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rates.version, rates.priceFor, cart.items.map((i) => `${i.productId}:${i.quantity}`).join('|')]);
  // Trade offers: free goods become ₹0 lines, discount offers set the line discount.
  const offers = useCustomerSchemes(sellerId || '', customer?.id ?? null);
  const [creditError, setCreditError] = useState<string | null>(null);
  const [rewardInfo, setRewardInfo] = useState<Map<string, POSProduct>>(new Map());
  const paidKey = cart.items
    .filter((i) => i.schemeRole !== 'reward')
    .map((i) => `${i.id}:${i.productId}:${i.quantity}:${i.rate}:${i.schemeDiscount ? 's' : i.discount}`)
    .join('|');
  const schemeResult = useMemo(() => {
    const paid = cart.items.filter((i) => i.schemeRole !== 'reward' && (!i.discount || i.schemeDiscount));
    const catalogue = (pid: string) =>
      cart.items.find((i) => i.productId === pid && i.schemeRole !== 'reward')?.catalogueRate
      ?? Number(rewardInfo.get(pid)?.price ?? 0);
    return offers.evaluate(paid.map((i) => ({ key: i.id, product_id: i.productId, quantity: i.quantity, unit_price: i.rate })), catalogue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paidKey, offers.evaluate, rewardInfo]);
  // Load the details of free products that are not in the cart (e.g. a free sachet).
  useEffect(() => {
    if (!sellerId) return;
    const missing = Array.from(new Set(schemeResult.applied.flatMap((a) => a.rewards.map((r) => r.product_id))))
      .filter((pid) => !rewardInfo.has(pid));
    if (missing.length === 0) return;
    let cancelled = false;
    Promise.all(missing.map((pid) => posInterfaceService.findProduct(pid, sellerId).catch(() => null)))
      .then((found) => {
        if (cancelled) return;
        setRewardInfo((m) => {
          const next = new Map(m);
          found.forEach((p) => { if (p) next.set(p.id, p); });
          return next;
        });
      });
    return () => { cancelled = true; };
  }, [schemeResult, rewardInfo, sellerId]);
  useEffect(() => {
    setCart((current) => posInterfaceService.applySchemes(current, schemeResult.applied, rewardInfo, taxContext));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemeResult, rewardInfo]);
  const productNameOf = (pid: string) =>
    cart.items.find((i) => i.productId === pid && i.schemeRole !== 'reward')?.productName ?? rewardInfo.get(pid)?.name ?? 'Item';
  // Keep totals in step with the tax context without rebuilding the cart.
  useEffect(() => {
    setCart((current) =>
      current.items.length === 0 ? current : posInterfaceService.recalculate(current, taxContext)
    );
  }, [taxContext]);

  /* ------------------------------------------------------------------ *
   * Counter (F12): register, scans, held bills, repeat a bill, print jobs
   * ------------------------------------------------------------------ */

  // The register is this device. Read after mount: the id lives in localStorage.
  const [deviceId, setDeviceId] = useState('');
  useEffect(() => {
    setDeviceId(getDeviceId());
  }, []);
  const scope = useMemo(
    () => (sellerId && deviceId ? { sellerId, deviceId, cashierId: user?.id ?? sellerId } : null),
    [sellerId, deviceId, user?.id]
  );
  const [notice, setNotice] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusSearch = () => setTimeout(() => searchInputRef.current?.focus(), 0);
  // Latest tax context for functional cart updates (two quick scans must both land).
  const taxRef = useRef(taxContext);
  taxRef.current = taxContext;

  // Register session.
  const [session, setSession] = useState<PosSession | null>(null);
  const [sessionKnown, setSessionKnown] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  useEffect(() => {
    if (!sellerId || !deviceId) return;
    setSession(cachedOpenSession(sellerId, deviceId));
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    getOpenSession(sellerId, deviceId)
      .then((s) => {
        setSession(s);
        setSessionKnown(true);
      })
      .catch(() => undefined);
    // Pack barcodes on the device, so a case still scans offline.
    refreshPackBarcodeCache(sellerId).catch(() => undefined);
  }, [sellerId, deviceId]);
  const onSessionChange = useCallback((s: PosSession | null) => {
    setSession(s);
    setSessionKnown(true);
  }, []);

  // Held bills (device only, per seller, register and cashier).
  const [held, setHeld] = useState<HeldCart[]>([]);
  const [heldOpen, setHeldOpen] = useState(false);
  const refreshHeld = useCallback(() => {
    if (scope) setHeld(listHeldCarts(scope));
  }, [scope]);
  useEffect(() => {
    refreshHeld();
  }, [refreshHeld]);

  // Bill this cart repeats, kept on the new bill's notes.
  const [repeatOf, setRepeatOf] = useState<string | null>(null);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [review, setReview] = useState<PendingReview | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  // Quantity typed before a name search ("3 x rice"), used when a result is picked.
  const [pendingQty, setPendingQty] = useState<number | null>(null);
  // A code that means more than one product: the cashier picks.
  const [choices, setChoices] = useState<{ code: string; qty: number | null; matches: BarcodeMatch[] } | null>(null);
  const scanGate = useRef(createScanGate());
  // Bumped whenever the cart starts over for another customer (hold, sale, resume), so a
  // product still loading for the previous customer is dropped instead of landing here.
  const saleGenRef = useRef(0);
  /** Start the next customer: nothing of this sale (customer, payment, repeat) carries over. */
  const resetSale = () => {
    saleGenRef.current += 1;
    setCart(posInterfaceService.createEmptyCart());
    setCustomer(null);
    setPaymentAmount('');
    setPaymentMethod('CASH');
    setRepeatOf(null);
    setQtyDrafts({});
    setPendingQty(null);
    checkoutKeyRef.current = newRequestId('pos_sale');
  };

  /** Load the product, check it can be sold, then add it with a functional update. */
  const addById = async (productId: string, quantity: number) => {
    if (!sellerId) return setError('Not signed in');
    const gen = saleGenRef.current;
    try {
      const product = await posInterfaceService.findProduct(productId, sellerId);
      if (!product) throw new Error('Product not found');
      if (gen !== saleGenRef.current) return; // the cart moved on to another customer
      posInterfaceService.assertSellable(product);
      setCart((current) => posInterfaceService.addProductToCart(current, product, quantity, taxRef.current));
      setError(null);
    } catch (err) {
      // The real reason, e.g. no GST rate, which the server would otherwise reject only
      // at checkout.
      setError(err instanceof Error ? err.message : 'Failed to add product');
    }
  };

  const runNameSearch = async (term: string, quantity: number | null) => {
    if (!sellerId) return;
    try {
      setError(null);
      setPendingQty(quantity);
      const rows = await posInterfaceService.searchProducts(term, sellerId);
      setSearchResults(rows);
      if (rows.length === 0) setError(`Nothing found for "${term}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to search products');
    }
  };

  /**
   * Enter in the product field: a scan or a typed search. A barcode-shaped entry is
   * resolved first (product barcode = 1 unit, pack barcode = its units); the field is
   * cleared at once so a duplicated scan event cannot glue onto it, and the scan gate
   * drops that duplicate. No match falls back to a name search.
   */
  const handleEnter = async () => {
    if (!sellerId) return setError('Not signed in');
    const raw = searchQuery;
    const { quantity, term } = parseCounterInput(raw);
    if (!term) return setSearchResults([]);
    if (looksLikeBarcode(term)) {
      setSearchQuery('');
      if (!scanGate.current(term)) return;
      let matches: BarcodeMatch[];
      try {
        matches = await resolveBarcode(sellerId, term);
      } catch (err) {
        setSearchQuery(raw);
        return setError(err instanceof Error ? err.message : 'Could not read the barcode');
      }
      if (matches.length === 1) {
        setSearchResults([]);
        await addById(matches[0].productId, unitsForScan(matches[0].units, quantity));
        focusSearch();
        return;
      }
      if (matches.length > 1) {
        setChoices({ code: term, qty: quantity, matches });
        return;
      }
      // Not a code anyone uses: treat it as a name.
      setSearchQuery((current) => (current === '' ? raw : current));
    }
    await runNameSearch(term, quantity);
  };

  const handlePickResult = async (productId: string) => {
    await addById(productId, pendingQty ?? 1);
    setSearchQuery('');
    setSearchResults([]);
    setPendingQty(null);
    focusSearch();
  };

  /** Park the cart for later. False when it could not be held (nothing changes then). */
  const handleHold = (): boolean => {
    if (!scope || cart.items.length === 0) return false;
    try {
      const h = holdCart(scope, { customer, priceMode, repeatOf, items: cart.items, total: cart.grandTotal });
      resetSale();
      refreshHeld();
      setNotice(`Held "${h.label}". Resume it from Held bills.`);
      focusSearch();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not hold the bill');
      return false;
    }
  };

  /** Today's rate for a customer (price lists included), the same rule the cart uses. */
  const rateForCustomer = async (customerId: string | null): Promise<RateFor> => {
    const rows = sellerId ? await loadCustomerPrices(sellerId, customerId).catch(() => []) : [];
    return (productId, quantity, cataloguePrice) => pickPrice(rows, productId, quantity, cataloguePrice).price;
  };

  /**
   * Put an earlier basket in front of the cashier. A resumed bill with nothing changed
   * goes straight back into the cart; anything changed (or any repeat) is reviewed first.
   */
  const startReview = async (opts: Omit<PendingReview, 'rows' | 'products' | 'rateFor'> & { basket: BasketLine[]; kind: 'resume' | 'repeat' }) => {
    if (!sellerId) return;
    setReviewBusy(true);
    try {
      const [rateFor, products] = await Promise.all([
        rateForCustomer(opts.customer?.id ?? null),
        posInterfaceService.findProducts(opts.basket.map((b) => b.productId).filter((id): id is string => !!id), sellerId),
      ]);
      const rows = compareBasket(opts.basket, products, rateFor);
      const pending: PendingReview = { ...opts, rows, products, rateFor };
      if (opts.kind === 'resume' && !needsReview(rows)) applyReview(pending, rows);
      else setReview(pending);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the products');
    } finally {
      setReviewBusy(false);
    }
  };

  const applyReview = (r: PendingReview, rows: ComparedLine[]) => {
    if (r.heldId) {
      // Taken only now, so cancelling the review leaves the held bill where it was.
      if (!scope || !takeHeldCart(scope, r.heldId)) {
        setReview(null);
        refreshHeld();
        return setError('That held bill was already resumed or discarded.');
      }
    }
    const tax: POSTaxContext = {
      sellerGstin,
      customerGstin: r.customer?.gst_number ?? null,
      customerStateCode: r.customer?.state_code ?? null,
      priceMode: r.priceMode === 'auto' ? undefined : r.priceMode,
    };
    saleGenRef.current += 1;
    let next = posInterfaceService.createEmptyCart();
    const skipped: string[] = [];
    for (const line of linesToAdd(rows)) {
      const product =
        r.products.get(line.productId) ??
        (rows.find((row) => row.replacement?.product.id === line.productId)?.replacement?.product as POSProduct | undefined);
      try {
        if (!product) throw new Error('missing');
        next = posInterfaceService.addProductToCart(next, product, line.quantity, tax);
      } catch {
        skipped.push(product?.name ?? 'an item');
      }
    }
    setCustomer(r.customer);
    setPriceMode(r.priceMode);
    setRepeatOf(r.repeatOf);
    setCart(next);
    setPaymentAmount('');
    setQtyDrafts({});
    setReview(null);
    setHeldOpen(false);
    refreshHeld();
    setNotice(
      `${r.heldId ? 'Resumed' : 'Repeated as a new bill'}: ${next.items.length} line${next.items.length === 1 ? '' : 's'}.` +
        (skipped.length ? ` Not added: ${skipped.join(', ')}.` : '')
    );
    focusSearch();
  };

  const handleResume = async (h: HeldCart) => {
    // The current cart is held first; if that fails, nothing is replaced.
    if (cart.items.length > 0 && !handleHold()) return;
    await startReview({
      kind: 'resume',
      title: `Resume "${h.label}"`,
      subtitle: `Held ${new Date(h.heldAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}. Prices or products changed since.`,
      basket: h.lines.map((l) => ({ key: l.productId, productId: l.productId, name: l.productName, quantity: l.quantity, originalRate: l.rate, unit: l.unit })),
      customer: (h.customer as CachedCustomer | null) ?? null,
      priceMode: h.priceMode,
      repeatOf: h.repeatOf ?? null,
      heldId: h.id,
    });
  };

  const handleRepeatPick = async (bill: RepeatableBill) => {
    if (!sellerId) return;
    setRepeatOpen(false);
    try {
      const items = await billItems(sellerId, bill.id);
      const billCustomer = bill.customer_id
        ? (customer?.id === bill.customer_id ? customer : customers.find((c) => c.id === bill.customer_id) ?? null)
        : null;
      await startReview({
        kind: 'repeat',
        title: `Repeat ${bill.invoice_number}`,
        subtitle:
          `${new Date(bill.invoice_date).toLocaleDateString('en-IN')} · ${bill.customer_name ?? 'Walk-in'}` +
          (bill.customer_id && !billCustomer ? ' · this customer is not on this device, the new bill is a walk-in' : ''),
        basket: basketFromInvoiceItems(items),
        customer: billCustomer,
        priceMode,
        repeatOf: bill.invoice_number,
        heldId: null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the bill');
    }
  };

  // Print jobs: the sale is saved first, printing is queued after it.
  const autoPrintKey = sellerId && deviceId ? `dukaaon-pos-autoprint:v1:${sellerId}:${deviceId}` : null;
  const [autoPrint, setAutoPrintState] = useState<'off' | PrintFormat>('off');
  useEffect(() => {
    if (autoPrintKey) setAutoPrintState(readJson<'off' | PrintFormat>(autoPrintKey, 'off'));
  }, [autoPrintKey]);
  const setAutoPrint = (v: 'off' | PrintFormat) => {
    setAutoPrintState(v);
    if (autoPrintKey) writeJson(autoPrintKey, v);
  };
  const [pendingPrints, setPendingPrints] = useState<PrintJob[]>([]);
  const refreshPrints = useCallback(() => {
    if (sellerId && deviceId) setPendingPrints(pendingPrintJobs(sellerId, deviceId));
  }, [sellerId, deviceId]);
  useEffect(() => {
    refreshPrints();
  }, [refreshPrints]);

  // A different cart, customer or payment is a different sale.
  useEffect(() => {
    checkoutKeyRef.current = newRequestId('pos_sale');
  }, [cart, customer, paymentAmount, paymentMethod]);

  /** Apply a typed quantity. Decimals allowed for weight/volume units, whole numbers otherwise. */
  const commitTypedQuantity = (itemId: string) => {
    const draft = qtyDrafts[itemId];
    setQtyDrafts(({ [itemId]: _drop, ...rest }) => rest);
    if (draft === undefined) return;

    const item = cart.items.find((i) => i.id === itemId);
    if (!item) return;

    const parsed = Number(draft);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Quantity must be greater than 0');
      return;
    }
    const qty = isMeasuredUnit(item.unit)
      ? Math.round(parsed * 1000) / 1000
      : Math.round(parsed);
    if (qty <= 0) {
      setError(`${item.productName} is sold in whole units`);
      return;
    }
    try {
      setCart(posInterfaceService.updateQuantity(cart, itemId, qty, taxContext));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid quantity');
    }
  };

  const handleUpdateQuantity = (itemId: string, change: number) => {
    const item = cart.items.find((i) => i.id === itemId);
    if (!item) return;

    const next = item.quantity + change;
    if (next <= 0) {
      setCart(posInterfaceService.removeFromCart(cart, itemId, taxContext));
      return;
    }
    setCart(posInterfaceService.updateQuantity(cart, itemId, next, taxContext));
  };

  const handleSaveCustomer = async () => {
    if (!sellerId) return setError('Not signed in');

    const name = newCustomer.name.trim();
    const phone = newCustomer.phone.trim();

    if (!name || !phone) {
      setError('Customer name and phone number are both required');
      return;
    }

    setSavingCustomer(true);
    try {
      const { customer: saved, queued } = await upsertCustomer({
        seller_id: sellerId,
        business_name: name,
        phone_number: phone,
        gst_number: newCustomer.gstin.trim() || null,
      });

      setCustomer(saved);
      setCustomers(await getCachedCustomers(sellerId));
      setNewCustomer({ name: '', phone: '', gstin: '' });
      setCustomerDialogOpen(false);
      setError(
        queued ? 'Customer saved on this device and will sync when back online' : null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer');
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleProcessPayment = async () => {
    if (billingRef.current) return;
    if (!sellerId) return setError('Not signed in');

    billingRef.current = true;
    setBilling(true);
    try {
      const payment: POSPayment = {
        method: paymentMethod,
        amount: parseFloat(paymentAmount || '0'),
      };

      // Details are sent inline so erp_create_pos_sale upserts the customer and raises
      // the invoice in ONE transaction. Offline that matters: two separate queued writes
      // could replay out of order and the invoice would fail on a customer that has not
      // synced yet.
      const posCustomer: PosCustomerInput | null = customer
        ? {
            id: customer.id,
            business_name: customer.business_name,
            phone_number: customer.phone_number,
            gst_number: customer.gst_number ?? null,
            state_code: customer.state_code ?? null,
          }
        : null;

      const result = await posInterfaceService.processBill(cart, posCustomer, payment, {
        sellerId,
        sellerGstin,
        createdBy: sellerId,
        // Same override the cart was priced with, so the stored invoice matches the screen.
        priceMode: priceMode === 'auto' ? undefined : priceMode,
        requestId: checkoutKeyRef.current,
        // The original bill a repeat came from (F12.2); nothing else of it is copied.
        notes: repeatOf ? `Repeat of ${repeatOf}` : null,
      });

      setBillResult(result);
      // Captured before the selection is cleared, so the bill can still be printed for
      // the right customer while the operator starts on the next sale.
      const billed = { invoice: result.invoice, customer };
      setLastBill(billed);
      resetSale();
      setPaymentDialogOpen(false);
      setError(null);
      setNotice(null);
      // The sale is saved; printing is a separate job that can fail and be retried.
      if (autoPrint !== 'off') void printBill(billed, autoPrint);
      focusSearch();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to complete the sale';
      const offerMessage = schemeErrorMessage(message);
      if (offerMessage) offers.refresh();
      if (parseCreditError(message)) {
        // Not enough credit: explain, offer an exception or full payment.
        setCreditError(message);
        setPaymentDialogOpen(false);
      } else {
        setError(offerMessage || message);
      }
    } finally {
      billingRef.current = false;
      setBilling(false);
    }
  };

  /**
   * Print a saved bill from its local copy, through a print job.
   *
   * No network and no /api call: the server PDF route is NetworkOnly by design and the
   * invoice may not exist server-side yet, so printing has to be entirely local. The job
   * keeps a copy of the bill, so a retry prints the same bill and never charges again.
   * The browser cannot see the paper: a job stays "pending" only when the print window
   * did not open; a bill that printed badly is reprinted from the last-bill bar.
   */
  const printBill = async (bill: { invoice: CachedInvoice; customer: CachedCustomer | null }, format: InvoicePrintFormat) => {
    if (!sellerId || !deviceId) return;
    const fmt: PrintFormat = format === 'thermal' ? 'thermal' : 'a4';
    const job = enqueuePrint(sellerId, deviceId, { invoice: bill.invoice, customer: bill.customer, format: fmt });
    await printJob(job, fmt);
  };

  const printJob = async (job: PrintJob, format: PrintFormat) => {
    if (!sellerId || !deviceId) return;
    const invoice = job.invoice as CachedInvoice;
    const buyer = job.customer as CachedCustomer | null;
    // Same renderer and design as every other channel; the design is cached on the device
    // so this also works offline.
    let opened = false;
    try {
      const designs = await defaultDesignsCached(sellerId);
      const roll = format === 'thermal';
      const model = buildRenderModel({
        doc: docFromCached(invoice),
        seller: {
          name: sellerDetails?.business_name ?? null,
          gstin: sellerGstin,
          address: addressText(sellerDetails?.address) ?? addressText(sellerDetails?.location_address),
        },
        buyer: buyer
          ? {
              name: buyer.business_name ?? null,
              phone: buyer.phone_number ?? null,
              gstin: buyer.gst_number ?? null,
              address: addressText(buyer.address),
            }
          : null,
        settings: roll ? designs.roll : designs.page,
        paper: roll ? (designs.rollPaper || 'thermal80') : (designs.pagePaper || 'a4'),
      });
      opened = printRenderModel(model);
    } catch {
      opened = false;
    }
    recordPrintAttempt(sellerId, deviceId, job.id, opened, format);
    if (opened) markPrinted(sellerId, deviceId, job.id);
    else setError(`Bill ${job.invoiceNumber} is saved but did not print. Allow pop-ups for this site, then use Reprint.`);
    refreshPrints();
  };

  const handlePrint = async (format: InvoicePrintFormat) => {
    if (lastBill) await printBill(lastBill, format);
  };

  const openPayment = () => {
    if (cart.items.length === 0) return;
    setPaymentAmount(cart.grandTotal.toFixed(2));
    setPaymentDialogOpen(true);
  };

  // Keyboard: F2 product field, F4 hold, F8 payment. Off while a dialog is open.
  const anyDialogOpen =
    customerDialogOpen || paymentDialogOpen || registerOpen || heldOpen || repeatOpen || !!review || !!choices || !!creditError;
  const hotkeys = useRef({ hold: handleHold, pay: openPayment });
  hotkeys.current = { hold: handleHold, pay: openPayment };
  useEffect(() => {
    if (anyDialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        hotkeys.current.hold();
      } else if (e.key === 'F8') {
        e.preventDefault();
        hotkeys.current.pay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anyDialogOpen]);

  const visibleCustomers = useMemo(
    () => searchCachedCustomers(customers, customerSearch).slice(0, 25),
    [customers, customerSearch]
  );

  const received = parseFloat(paymentAmount || '0');
  // Credit / partial payment needs a named customer to owe the balance; a walk-in pays in full.
  const balanceDue = Math.max(0, Math.round((cart.grandTotal - (Number.isFinite(received) ? received : 0)) * 100) / 100);
  const canComplete =
    !billing &&
    cart.items.length > 0 &&
    Number.isFinite(received) &&
    received >= 0 &&
    (customer ? true : received >= cart.grandTotal);

  return (
    <Box sx={{ p: 3, maxWidth: 1400, mx: 'auto' }}>
      <CreditBlockDialog message={creditError} sellerId={sellerId || ''} customerId={customer?.id} onClose={() => setCreditError(null)} />
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 'bold', flexGrow: 1 }}>
          Quick Billing POS
        </Typography>
        {deviceId && (
          <Chip
            icon={<RegisterIcon />}
            color={session ? 'success' : 'default'}
            variant={session ? 'filled' : 'outlined'}
            label={session ? `Register ${deviceId} · open` : `Register ${deviceId} · not open`}
            onClick={() => setRegisterOpen(true)}
            aria-label="Register, cash and day end"
          />
        )}
        {!isOnline && (
          <Chip
            icon={<CloudOffIcon />}
            color="warning"
            label="Offline — bills are saved here and sync later"
          />
        )}
      </Stack>

      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {notice && (
        <Alert severity="info" onClose={() => setNotice(null)} sx={{ mb: 2 }}>
          {notice}
        </Alert>
      )}

      {pendingPrints.length > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          <Typography variant="body2" fontWeight={600} gutterBottom>
            Print pending. These bills are saved and paid; printing again does not charge again.
          </Typography>
          {pendingPrints.map((job) => (
            <Stack key={job.id} direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }} flexWrap="wrap" useFlexGap>
              <Typography variant="body2" sx={{ minWidth: 220 }}>
                {job.invoiceNumber} · {money(job.total)}
                {job.attempts > 0 ? ` · tried ${job.attempts}x` : ''}
              </Typography>
              <Button size="small" variant="outlined" startIcon={<PrintIcon />} onClick={() => printJob(job, 'thermal')}>
                Receipt
              </Button>
              <Button size="small" variant="outlined" startIcon={<PrintIcon />} onClick={() => printJob(job, 'a4')}>
                A4
              </Button>
              <Button
                size="small"
                onClick={() => {
                  if (sellerId && deviceId) markPrinted(sellerId, deviceId, job.id);
                  refreshPrints();
                }}
              >
                Printed / not needed
              </Button>
            </Stack>
          ))}
        </Alert>
      )}

      {billResult && (
        <Alert
          severity="success"
          onClose={() => {
            setBillResult(null);
            setLastBill(null);
          }}
          sx={{ mb: 2 }}
          action={
            <Stack direction="row" spacing={1}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<PrintIcon />}
                onClick={() => handlePrint('thermal')}
              >
                Receipt
              </Button>
              <Button
                size="small"
                variant="outlined"
                startIcon={<PrintIcon />}
                onClick={() => handlePrint('a4')}
              >
                A4 Invoice
              </Button>
            </Stack>
          }
        >
          Bill {billResult.invoiceNumber} created.
          {billResult.changeAmount > 0 && ` Change: ${money(billResult.changeAmount)}.`}
          {billResult.queued && ' Saved on this device — it will sync when back online.'}
          {billResult.stockAdjustments?.length > 0 &&
            ` ${billResult.stockAdjustments.length} stock shortfall(s) were auto-adjusted.`}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Left — customer and product search */}
        <Grid item xs={12} md={5}>
          <Card sx={{ mb: 2 }}>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                <PersonIcon fontSize="small" />
                <Typography variant="h6" sx={{ flexGrow: 1 }}>
                  Customer
                </Typography>
              </Stack>

              {customer ? (
                <Stack spacing={0.5}>
                  <Typography fontWeight="bold">{customer.business_name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {customer.phone_number}
                    {customer.gst_number ? ` · GSTIN ${customer.gst_number}` : ''}
                  </Typography>
                  {cart.isInterstate && (
                    <Chip size="small" color="info" label="Interstate — IGST applies" />
                  )}
                  <Button size="small" onClick={() => setCustomer(null)} sx={{ alignSelf: 'start' }}>
                    Bill as walk-in instead
                  </Button>
                </Stack>
              ) : (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Anonymous walk-in. Select a customer for a GST invoice or credit.
                  </Typography>
                  <Button
                    variant="outlined"
                    startIcon={<PersonAddIcon />}
                    onClick={() => setCustomerDialogOpen(true)}
                  >
                    Select or add customer
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Add Products
              </Typography>

              <TextField
                fullWidth
                label="Scan a barcode or search by name"
                helperText="12*code or 3 x name adds a quantity · F2 here · F4 hold · F8 payment"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleEnter();
                  }
                }}
                inputRef={searchInputRef}
                sx={{ mb: 2 }}
                // A barcode scanner is a keyboard: it types into whatever is focused and
                // submits with Enter. Without autofocus the operator has to click the
                // field before every scan, which defeats the point of a counter POS.
                // This is the field the page exists to serve, so focusing it on load does
                // not disorient a screen-reader user the way an arbitrary autofocus would.
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
              />

              <Button
                fullWidth
                variant="contained"
                size="large"
                onClick={() => void handleEnter()}
                sx={{ mb: 2, height: 56 }}
              >
                Search Products
              </Button>

              {pendingQty && searchResults.length > 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  Pick a product to add {pendingQty}.
                </Typography>
              )}

              {searchResults.map((product) => (
                <Card
                  key={product.id}
                  sx={{ mb: 1, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                  onClick={() => void handlePickResult(product.id)}
                >
                  <CardContent sx={{ py: 1 }}>
                    <Typography variant="body1" fontWeight="bold">
                      {product.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {money(Number(product.price ?? 0))}
                      {product.unit ? ` / ${product.unit}` : ''} · Stock:{' '}
                      {product.stock_available ?? 0}
                      {product.tax_rate != null ? ` · GST ${product.tax_rate}%` : ' · no GST rate'}
                    </Typography>
                  </CardContent>
                </Card>
              ))}
            </CardContent>
          </Card>
        </Grid>

        {/* Right — cart */}
        <Grid item xs={12} md={7}>
          <Card>
            <CardContent>
              <Box
                sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}
              >
                <Typography variant="h6">
                  <CartIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                  Cart ({cart.items.length} items)
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap justifyContent="flex-end">
                  <Button
                    variant="outlined"
                    startIcon={<HoldIcon />}
                    onClick={() => handleHold()}
                    disabled={cart.items.length === 0 || !scope}
                  >
                    Hold
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<ResumeIcon />}
                    onClick={() => setHeldOpen(true)}
                    disabled={held.length === 0}
                  >
                    Held bills ({held.length})
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<RepeatIcon />}
                    onClick={() => setRepeatOpen(true)}
                    disabled={cart.items.length > 0 || reviewBusy}
                    title={cart.items.length > 0 ? 'Hold or clear the current cart first' : undefined}
                  >
                    Repeat a bill
                  </Button>
                  <Button
                    variant="outlined"
                    color="error"
                    onClick={() => {
                      setCart(posInterfaceService.createEmptyCart());
                      setRepeatOf(null);
                    }}
                    disabled={cart.items.length === 0}
                  >
                    Clear Cart
                  </Button>
                </Stack>
              </Box>

              {repeatOf && (
                <Chip size="small" color="info" label={`Repeat of ${repeatOf} (today's prices)`} sx={{ mb: 1 }} onDelete={() => setRepeatOf(null)} />
              )}

              {cart.items.length === 0 ? (
                <Box sx={{ textAlign: 'center', py: 8 }}>
                  <Typography variant="h6" color="text.secondary">
                    Cart is empty
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Search and add products to start billing
                  </Typography>
                </Box>
              ) : (
                <>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Product</TableCell>
                        <TableCell align="center">Qty</TableCell>
                        <TableCell align="right">Rate</TableCell>
                        <TableCell align="right">Amount</TableCell>
                        <TableCell align="center" />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {cart.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            <Typography variant="body2" fontWeight="bold">
                              {item.productName}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              GST {item.taxRate}%
                              {item.hsnCode ? ` · HSN ${item.hsnCode}` : ''}
                              {(priceMode === 'inclusive' ||
                                (priceMode === 'auto' && item.taxInclusive))
                                ? ' · incl.'
                                : ''}
                            </Typography>
                            {item.stockAvailable != null &&
                              item.quantity > item.stockAvailable && (
                                <Typography variant="caption" color="warning.main" display="block">
                                  Only {item.stockAvailable} {item.unit ?? ''} in stock
                                </Typography>
                              )}
                          </TableCell>
                          <TableCell align="center">
                            {item.schemeRole === 'reward' ? (
                              <Typography variant="body2">{item.quantity}</Typography>
                            ) : (
                            <Box
                              sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                              <IconButton
                                size="small"
                                onClick={() => handleUpdateQuantity(item.id, -1)}
                              >
                                <RemoveIcon />
                              </IconButton>
                              <TextField
                                size="small"
                                type="number"
                                value={qtyDrafts[item.id] ?? String(item.quantity)}
                                onChange={(e) =>
                                  setQtyDrafts((d) => ({ ...d, [item.id]: e.target.value }))
                                }
                                onBlur={() => commitTypedQuantity(item.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitTypedQuantity(item.id);
                                }}
                                inputProps={{
                                  min: isMeasuredUnit(item.unit) ? 0.001 : 1,
                                  step: isMeasuredUnit(item.unit) ? 0.001 : 1,
                                  'aria-label': `Quantity of ${item.productName}`,
                                  style: { textAlign: 'center' },
                                }}
                                sx={{ mx: 0.5, width: 90 }}
                              />
                              <IconButton
                                size="small"
                                onClick={() => handleUpdateQuantity(item.id, 1)}
                              >
                                <AddIcon />
                              </IconButton>
                            </Box>
                            )}
                          </TableCell>
                          <TableCell align="right">
                            {item.schemeRole === 'reward' ? 'FREE' : money(item.rate)}
                            {item.schemeRole !== 'reward' && item.discount > 0 && (
                              <Typography variant="caption" color="success.main" sx={{ display: 'block' }}>
                                {item.discount}% off{item.schemeDiscount ? ' (offer)' : ''}
                              </Typography>
                            )}
                            {item.rateSource && item.rateSource !== 'catalogue' && item.rateSource !== 'scheme' && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {SOURCE_LABEL[item.rateSource as keyof typeof SOURCE_LABEL] ?? 'Price list'}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right">{money(item.amount)}</TableCell>
                          <TableCell align="center">
                            <IconButton
                              size="small"
                              color="error"
                              aria-label={item.schemeRole === 'reward' ? 'Turn this offer off for this bill' : `Remove ${item.productName}`}
                              onClick={() =>
                                item.schemeRole === 'reward' && item.schemeId
                                  ? offers.toggle(item.schemeId)
                                  : setCart(
                                      posInterfaceService.removeFromCart(cart, item.id, taxContext)
                                    )
                              }
                            >
                              <DeleteIcon />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <SchemeOffersPanel
                    dense
                    result={schemeResult}
                    declined={offers.declinedList}
                    onToggle={offers.toggle}
                    productName={productNameOf}
                  />
                  <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                      Prices:
                    </Typography>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={priceMode}
                      onChange={(_, value) => value !== null && setPriceMode(value)}
                    >
                      <ToggleButton value="auto">Per product</ToggleButton>
                      <ToggleButton value="exclusive">Excl. GST</ToggleButton>
                      <ToggleButton value="inclusive">Incl. GST</ToggleButton>
                    </ToggleButtonGroup>
                  </Box>

                  <Box sx={{ mt: 2, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                    <Row label="Subtotal" value={money(cart.subtotal)} />
                    {cart.totalDiscount > 0 && (
                      <Row
                        label="Discount"
                        value={`-${money(cart.totalDiscount)}`}
                        color="success.main"
                      />
                    )}
                    <Row label="Taxable value" value={money(cart.taxableAmount)} />

                    {/* Intrastate splits into CGST+SGST, interstate is all IGST. Shown
                        separately because a GST invoice must present them separately. */}
                    {cart.isInterstate ? (
                      <Row label="IGST" value={money(cart.igstAmount)} />
                    ) : (
                      <>
                        <Row label="CGST" value={money(cart.cgstAmount)} />
                        <Row label="SGST" value={money(cart.sgstAmount)} />
                      </>
                    )}

                    {cart.roundOff !== 0 && (
                      <Row label="Round off" value={money(cart.roundOff)} />
                    )}

                    <Divider sx={{ my: 1 }} />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Typography variant="h6" fontWeight="bold">
                        Total
                      </Typography>
                      <Typography variant="h6" fontWeight="bold">
                        {money(cart.grandTotal)}
                      </Typography>
                    </Box>
                  </Box>

                  <Button
                    fullWidth
                    variant="contained"
                    size="large"
                    color="success"
                    onClick={openPayment}
                    sx={{ mt: 2, height: 60, fontSize: '1.2rem' }}
                    startIcon={<PaymentIcon />}
                  >
                    Proceed to Payment
                  </Button>
                  <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                      Print after payment:
                    </Typography>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={autoPrint}
                      onChange={(_, value) => value !== null && setAutoPrint(value)}
                    >
                      <ToggleButton value="off">Off</ToggleButton>
                      <ToggleButton value="thermal">Receipt</ToggleButton>
                      <ToggleButton value="a4">A4</ToggleButton>
                    </ToggleButtonGroup>
                  </Box>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Customer picker */}
      <Dialog
        open={customerDialogOpen}
        onClose={() => setCustomerDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Select or add a customer</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            label="Search name, phone or GSTIN"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            sx={{ mb: 2, mt: 1 }}
          />

          <Box sx={{ maxHeight: 220, overflowY: 'auto', mb: 2 }}>
            {visibleCustomers.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No matching customer. Add one below.
              </Typography>
            ) : (
              visibleCustomers.map((row) => (
                <Card
                  key={row.id}
                  sx={{ mb: 1, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                  onClick={() => {
                    setCustomer(row);
                    setCustomerDialogOpen(false);
                  }}
                >
                  <CardContent sx={{ py: 1 }}>
                    <Typography fontWeight="bold">{row.business_name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {row.phone_number}
                      {row.gst_number ? ` · ${row.gst_number}` : ''}
                    </Typography>
                  </CardContent>
                </Card>
              ))
            )}
          </Box>

          <Divider sx={{ mb: 2 }}>or add new</Divider>

          <Stack spacing={2}>
            <TextField
              fullWidth
              label="Business name"
              required
              value={newCustomer.name}
              onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
            />
            <TextField
              fullWidth
              label="Phone number"
              required
              // Required because it is the identity key: erp_upsert_customer resolves an
              // existing customer by (seller_id, phone_number), which is what stops two
              // offline devices creating duplicates for the same person.
              helperText="Used to recognise this customer next time, including offline"
              value={newCustomer.phone}
              onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
            />
            <TextField
              fullWidth
              label="GSTIN (optional)"
              helperText="Adding a GSTIN makes this a B2B supply and sets the place of supply"
              value={newCustomer.gstin}
              onChange={(e) => setNewCustomer({ ...newCustomer, gstin: e.target.value })}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCustomerDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveCustomer} disabled={savingCustomer}>
            {savingCustomer ? 'Saving…' : 'Save and select'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Payment */}
      <Dialog
        open={paymentDialogOpen}
        onClose={() => setPaymentDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          <PaymentIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
          Process Payment
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Typography variant="h4" align="center" gutterBottom>
              {money(cart.grandTotal)}
            </Typography>
            <Typography variant="body2" align="center" color="text.secondary">
              {customer ? customer.business_name : 'Walk-in customer'}
              {deviceId ? ` · Register ${deviceId}` : ''}
              {repeatOf ? ` · repeat of ${repeatOf}` : ''}
            </Typography>
            {sessionKnown && !session && (
              <Alert severity="info" sx={{ mt: 1 }}>
                The register is not open, so this bill will not be in a day end. Open it from the Register button.
              </Alert>
            )}

            <Typography variant="subtitle1" gutterBottom sx={{ mt: 3 }}>
              Payment Method
            </Typography>
            <Grid container spacing={1} sx={{ mb: 3 }}>
              {(['CASH', 'UPI', 'CARD'] as const).map((method) => (
                <Grid item xs={4} key={method}>
                  <Button
                    fullWidth
                    variant={paymentMethod === method ? 'contained' : 'outlined'}
                    onClick={() => setPaymentMethod(method)}
                    sx={{ height: 60 }}
                  >
                    {method === 'CASH' ? 'Cash' : method === 'UPI' ? 'UPI' : 'Card'}
                  </Button>
                </Grid>
              ))}
            </Grid>

            <TextField
              fullWidth
              label="Amount Received"
              type="number"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              sx={{ mb: 2 }}
            />

            {received > cart.grandTotal && (
              <Alert severity="info">
                Change to return: {money(received - cart.grandTotal)}
              </Alert>
            )}

            {balanceDue > 0 && customer && (
              <Alert severity="warning">
                {money(balanceDue)} will be recorded as credit owed by {customer.business_name}.
              </Alert>
            )}

            {balanceDue > 0 && !customer && (
              <Alert severity="error">
                A walk-in sale must be paid in full. Select a customer to sell on credit.
              </Alert>
            )}

            {!isOnline && (
              <Alert severity="warning" sx={{ mt: 2 }}>
                Offline. The bill gets a number from this device and syncs later.
              </Alert>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPaymentDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleProcessPayment}
            disabled={!canComplete}
          >
            {billing
              ? 'Completing…'
              : balanceDue > 0 && customer
                ? 'Complete on Credit'
                : 'Complete Payment'}
          </Button>
        </DialogActions>
      </Dialog>
      {sellerId && deviceId && (
        <RegisterDialog
          open={registerOpen}
          onClose={() => {
            setRegisterOpen(false);
            focusSearch();
          }}
          sellerId={sellerId}
          deviceId={deviceId}
          heldCount={held.length}
          pendingPrints={pendingPrints.length}
          onSessionChange={onSessionChange}
        />
      )}

      {/* A code that means more than one product: never guess. */}
      <Dialog open={!!choices} onClose={() => setChoices(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Which product is {choices?.code}?</DialogTitle>
        <DialogContent>
          <Stack spacing={1} sx={{ pt: 1 }}>
            {choices?.matches.map((m) => (
              <Button
                key={`${m.productId}-${m.source}-${m.units}`}
                variant="outlined"
                sx={{ justifyContent: 'flex-start', textAlign: 'left' }}
                onClick={async () => {
                  const c = choices;
                  setChoices(null);
                  await addById(m.productId, unitsForScan(m.units, c?.qty ?? null));
                  focusSearch();
                }}
              >
                {m.productName}
                {m.units !== 1 ? ` · ${m.units} per scan` : ''}
                {m.label ? ` · ${m.label}` : ''}
              </Button>
            ))}
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Give the code to one product only (Products, Pack barcodes) to stop this question.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setChoices(null)}>Cancel</Button>
        </DialogActions>
      </Dialog>

      {/* Held bills on this register */}
      <Dialog open={heldOpen} onClose={() => setHeldOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Held bills</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Kept on this device for register {deviceId}. A held bill is not a sale: no number, no stock, no payment.
            {cart.items.length > 0 ? ' Resuming holds the current cart first.' : ''}
          </Typography>
          {held.length === 0 ? (
            <Typography variant="body2">Nothing on hold.</Typography>
          ) : (
            held.map((h) => (
              <Card key={h.id} variant="outlined" sx={{ mb: 1 }}>
                <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Box sx={{ flexGrow: 1 }}>
                      <Typography fontWeight="bold">{h.label}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {h.lines.length} item{h.lines.length === 1 ? '' : 's'} · {money(h.total)} · held{' '}
                        {new Date(h.heldAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </Typography>
                    </Box>
                    <Button variant="contained" size="small" disabled={reviewBusy} onClick={() => void handleResume(h)}>
                      Resume
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      onClick={() => {
                        if (!scope || !confirm(`Discard the held bill "${h.label}"?`)) return;
                        discardHeldCart(scope, h.id);
                        refreshHeld();
                      }}
                    >
                      Discard
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
            ))
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHeldOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {sellerId && (
        <RepeatBillDialog
          open={repeatOpen}
          sellerId={sellerId}
          customerId={customer?.id ?? null}
          customerName={customer?.business_name ?? null}
          onPick={(bill) => void handleRepeatPick(bill)}
          onClose={() => setRepeatOpen(false)}
        />
      )}

      {review && (
        <BasketReviewDialog
          open
          title={review.title}
          subtitle={review.subtitle}
          rows={review.rows}
          rateFor={review.rateFor}
          searchProducts={(term) => posInterfaceService.searchProducts(term, sellerId || '')}
          applyLabel={review.heldId ? 'Resume with these lines' : 'Add to cart as a new bill'}
          onApply={(rows) => applyReview(review, rows)}
          onCancel={() => setReview(null)}
        />
      )}
    </Box>
  );
}

function Row({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
      <Typography color={color}>{label}</Typography>
      <Typography color={color}>{value}</Typography>
    </Box>
  );
}
