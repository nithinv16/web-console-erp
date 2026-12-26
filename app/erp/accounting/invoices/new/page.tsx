'use client'

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  TextField,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Card,
  CardContent,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Switch,
  FormControlLabel,
  Checkbox,
  Divider,
  Autocomplete,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions
} from '@mui/material'
import {
  ArrowBack,
  Add,
  Delete,
  PersonAdd
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import {
  CachedCustomer,
  cacheCustomers,
  fetchCustomersOnline,
  getCachedCustomers,
  upsertCustomer,
} from '@/lib/repositories/customers-repository'
import { createInvoice } from '@/lib/repositories/invoices-repository'
import { fetchProductsOnline, getCachedProducts } from '@/lib/repositories/products-repository'
import { localDate } from '@/lib/services/print-document'
import { usePricesIncludeGst } from '@/hooks/usePricesIncludeGst'
import { useCustomerPrices } from '@/hooks/useCustomerPrices'
import { useCustomerSchemes, schemeErrorMessage } from '@/hooks/useCustomerSchemes'
import { rewardLines, schemeLineTags } from '@/lib/services/schemes/evaluate'
import SchemeOffersPanel from '@/components/erp/SchemeOffersPanel'
import CreditBlockDialog from '@/components/erp/CreditBlockDialog'
import { parseCreditError } from '@/lib/repositories/credit'
import { SOURCE_LABEL } from '@/lib/services/price-lists/resolve'
import {
  computeInvoiceTotals,
  isInterstateSupply,
  stateCodeFromGstin,
  type InvoiceTotals,
} from '@/lib/services/invoice-totals'
import { newRequestId } from '@/lib/services/erp-rpc'
import toast from 'react-hot-toast'
import BatchPicker from '@/components/erp/BatchPicker'
import { useSaleableLots } from '@/hooks/useSaleableLots'

interface InvoiceItem {
  id: string
  description: string
  quantity: number
  unitPrice: number
  taxRate: number
  cgst: number
  sgst: number
  total: number
  /** Set when the line is a catalogue product: it then moves stock and carries HSN. */
  productId?: string | null
  hsnCode?: string | null
  unit?: string | null
  /** The product's own GST rate, so a deliberate override is recorded as 'manual'. */
  productTaxRate?: number | null
  /**
   * TRUE when this line's price already contains GST. A product line takes it from the
   * product (as the POS does); a typed line from the bill's "Prices include GST" switch.
   * Each line can be changed on its own, so one bill can mix both.
   */
  taxInclusive?: boolean
  /** The price was filled in (catalogue / price list): it follows customer and quantity until edited. */
  autoPrice?: boolean
  /** Batch chosen for a product that tracks batches; empty = earliest expiry first. */
  batchNumber?: string | null
}

/** The fields of the seller's products that a sales line needs. */
interface ProductOption {
  id: string
  name: string
  price: number
  unit: string | null
  hsn_code: string | null
  tax_rate: number | null
  tax_inclusive: boolean
  stock_available: number | null
}

// The deployed `customers` columns: business_name / phone_number, not name / phone.
// Reuses the repository's type so the two cannot drift.
type Customer = CachedCustomer

/** GST brackets offered on a line or for the bill (all accepted by erp_create_invoice). */
const GST_BRACKETS = [0, 0.25, 3, 5, 12, 18, 28, 40]

export default function NewInvoicePage() {
  const router = useRouter()
  const { user, sellerDetails } = useAuth()
  
  const [invoiceData, setInvoiceData] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    customerAddress: {
      street: '',
      city: '',
      state: '',
      pincode: '',
      country: 'India'
    },
    invoiceNumber: '',
    // Local date: toISOString() is UTC, which is still "yesterday" in India before 05:30.
    invoiceDate: localDate(),
    dueDate: '',
    notes: ''
  })
  
  const [items, setItems] = useState<InvoiceItem[]>([
    { id: '1', description: '', quantity: 1, unitPrice: 0, taxRate: 18, cgst: 9, sgst: 9, total: 0 }
  ])
  
  const [customers, setCustomers] = useState<Customer[]>([])
  const [products, setProducts] = useState<ProductOption[]>([])
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  // Line mode (default): each line has its own GST bracket, a product line starting at
  // the product's rate (its HSN rate). Bill mode: one bracket for the lines WITHOUT a
  // product; product lines always keep their own rate, because GST is set by HSN and a
  // bill may legally mix rates (as Tally / Zoho / ERPNext do).
  const [taxMode, setTaxMode] = useState<'line' | 'bill'>('line')
  const [globalTaxRate, setGlobalTaxRate] = useState(18)
  // Prices are GST-inclusive (the catalogue convention): the GST is taken out of the
  // price and shown separately, so the customer pays the price. Off = GST added on top.
  // Starts from the seller's default in ERP Settings.
  const [pricesIncludeGst, setPricesIncludeGst] = usePricesIncludeGst(user?.id)
  const [loading, setLoading] = useState(false)
  // Re-entry guard: `loading` state only updates on the next render, so two clicks in
  // the same frame would both pass a state check.
  const savingRef = useRef(false)
  // One idempotency key per form session. Reused when the operator retries after an
  // error (so a first attempt that actually committed is returned, not duplicated), and
  // regenerated as soon as the form content changes or a save succeeds.
  const requestIdRef = useRef<string>(newRequestId('create_invoice'))
  const [addCustomerOpen, setAddCustomerOpen] = useState(false)
  const [newCustomerData, setNewCustomerData] = useState({
    customer_code: '',
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    address: {
      street: '',
      city: '',
      state: '',
      pincode: '',
      country: 'India'
    },
    gst_number: '',
    pan_number: '',
    customer_type: 'regular',
    credit_limit: '',
    payment_terms: '',
    status: 'active'
  })

  /**
   * Load this seller's customers, cache-first so the page works offline.
   *
   * WHAT THIS REPLACED
   *
   * The previous version fetched `companies` with `.limit(1)` and NO ownership filter,
   * then used whatever row came back as "the" company. On a shared table that is a
   * cross-tenant read: the first company in the table, belonging to anyone. It then
   * filtered customers by `company_id`, a column `customers` does not have, and selected
   * `name`/`phone`, whose real names are `business_name`/`phone_number` — so the query
   * failed with 42703 and the customer list was always empty.
   *
   * There is no company concept in the deployed schema. The tenant is the seller, and
   * seller_id = auth.uid().
   */
  const fetchCustomers = useCallback(async () => {
    if (!user?.id) return

    // Local, not state: whether a cached list was painted is only needed for the decision
    // below, and reading `customers` here would force it into the dependency list — where
    // it would re-create this callback on every load and loop the effect.
    let paintedFromCache = false

    try {
      const cached = await getCachedCustomers(user.id)
      if (cached.length > 0) {
        setCustomers(cached)
        paintedFromCache = true
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) return

      const rows = await fetchCustomersOnline(user.id)
      await cacheCustomers(rows)
      setCustomers(await getCachedCustomers(user.id))
    } catch (error) {
      console.error('Error fetching customers:', error)
      // Stay quiet when a cached list is already usable — offline is an expected state
      // here, not an error worth interrupting the operator for.
      if (!paintedFromCache) toast.error('Failed to load customers')
    }
  }, [user?.id])

  // Keyed on the callback identity rather than `user`, so the dependency is honest and
  // the effect re-runs exactly when the seller changes.
  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  // The seller's own sellable products, so a line can bill catalogue stock (moves stock,
  // uses the product's GST rate and HSN) instead of only free-text service lines.
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    const toOption = (p: any): ProductOption => ({
      id: p.id,
      name: p.name,
      price: Number(p.price) || 0,
      unit: p.unit ?? null,
      hsn_code: p.hsn_code ?? null,
      tax_rate: p.tax_rate == null ? null : Number(p.tax_rate),
      tax_inclusive: p.tax_inclusive !== false,
      stock_available: p.stock_available == null ? null : Number(p.stock_available),
    })
    const sellable = (p: any) =>
      p && p.is_active !== false && !['inactive', 'discontinued'].includes(String(p.status || '').toLowerCase())
    ;(async () => {
      try {
        const rows = typeof navigator !== 'undefined' && navigator.onLine === false
          ? await getCachedProducts(user.id)
          : await fetchProductsOnline(user.id)
        if (!cancelled) setProducts(rows.filter(sellable).map(toOption).sort((a, b) => a.name.localeCompare(b.name)))
      } catch (error) {
        console.error('Error loading products:', error)
        try {
          const cached = await getCachedProducts(user.id)
          if (!cancelled) setProducts(cached.filter(sellable).map(toOption))
        } catch { /* free-text lines still work */ }
      }
    })()
    return () => { cancelled = true }
  }, [user?.id])

  /**
   * Effective GST rate of a line. A product line keeps its own rate (the product's, or a
   * bracket the seller picked on that line, which is recorded as 'manual'). Other lines
   * use their own bracket in line mode and the bill's bracket in bill mode.
   */
  const rateOf = (item: InvoiceItem) =>
    item.productId || taxMode === 'line' ? item.taxRate : globalTaxRate
  /** Whether this line's price contains GST (the line's own setting, else the bill default). */
  const inclusiveOf = (item: InvoiceItem) => item.taxInclusive ?? pricesIncludeGst

  // Price lists: the selected customer's rates (no customer = lists for everyone).
  const rates = useCustomerPrices(user?.id || '', selectedCustomer?.id ?? null)
  const catalogue = (productId: string) => Number(products.find((p) => p.id === productId)?.price) || 0
  const lineRate = (item: InvoiceItem, qty = item.quantity) =>
    rates.priceFor(item.productId as string, Number(qty) || 1, catalogue(item.productId as string))
  useEffect(() => {
    if (!rates.enabled) return
    setItems((current) => {
      let changed = false
      const next = current.map((item) => {
        if (!item.autoPrice || !item.productId) return item
        const price = lineRate(item).price
        if (price === item.unitPrice) return item
        changed = true
        return { ...item, unitPrice: price, total: item.quantity * price * (1 + item.taxRate / 100) }
      })
      return changed ? next : current
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rates.version, products.length])

  // Trade offers for this customer (walk-in = offers for everyone) on the current lines.
  const offers = useCustomerSchemes(user?.id || '', selectedCustomer?.id ?? null)
  const [creditError, setCreditError] = useState<string | null>(null)
  const productName = (productId: string) => products.find((p) => p.id === productId)?.name || 'Item'
  const schemeResult = useMemo(
    () => offers.evaluate(
      items.filter((i) => i.productId).map((i) => ({ key: i.id, product_id: i.productId, quantity: Number(i.quantity) || 0, unit_price: Number(i.unitPrice) || 0 })),
      catalogue),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, offers.evaluate, products])
  const schemeTags = useMemo(() => schemeLineTags(schemeResult), [schemeResult])

  const selectProduct = (id: string, product: ProductOption | string | null) => {
    setItems((prev) => prev.map((item) => {
      if (item.id !== id) return item
      if (product === null) {
        return { ...item, productId: null, hsnCode: null, unit: null, productTaxRate: null, taxInclusive: undefined, batchNumber: null }
      }
      if (typeof product === 'string') {
        // Typed text that is not a catalogue product: a free-text service line.
        return { ...item, description: product, productId: null, hsnCode: null, unit: null, productTaxRate: null, taxInclusive: undefined, batchNumber: null }
      }
      const rate = product.tax_rate ?? (taxMode === 'line' ? item.taxRate : globalTaxRate)
      return {
        ...item,
        productId: product.id,
        description: product.name,
        unitPrice: rates.priceFor(product.id, Number(item.quantity) || 1, Number(product.price) || 0).price,
        autoPrice: true,
        hsnCode: product.hsn_code,
        unit: product.unit,
        taxRate: rate,
        productTaxRate: product.tax_rate,
        taxInclusive: product.tax_inclusive,
        batchNumber: null,
        cgst: rate / 2,
        sgst: rate / 2,
      }
    }))
  }
  const lotsByProduct = useSaleableLots(user?.id || '', items.map((i) => i.productId))

  const addItem = () => {
    const newItem: InvoiceItem = {
      id: Date.now().toString(),
      description: '',
      quantity: 1,
      unitPrice: 0,
      taxRate: taxMode === 'line' ? 18 : globalTaxRate,
      cgst: taxMode === 'line' ? 9 : globalTaxRate / 2,
      sgst: taxMode === 'line' ? 9 : globalTaxRate / 2,
      total: 0
    }
    setItems([...items, newItem])
  }

  const removeItem = (id: string) => {
    setItems(items.filter(item => item.id !== id))
  }

  const updateItem = (id: string, field: keyof InvoiceItem, value: any) => {
    setItems(items.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value }
        // A typed price stays; a filled-in one follows quantity slabs.
        if (field === 'unitPrice') updatedItem.autoPrice = false
        if (field === 'quantity' && updatedItem.autoPrice && updatedItem.productId) {
          updatedItem.unitPrice = lineRate(updatedItem, value).price
        }

        // Update tax rates when tax rate changes
        if (field === 'taxRate') {
          updatedItem.cgst = value / 2
          updatedItem.sgst = value / 2
        }
        
        // Recalculate total when quantity, unitPrice, or taxRate changes
        if (field === 'quantity' || field === 'unitPrice' || field === 'taxRate') {
          const subtotal = updatedItem.quantity * updatedItem.unitPrice
          const taxAmount = (subtotal * updatedItem.taxRate) / 100
          updatedItem.total = subtotal + taxAmount
        }
        
        return updatedItem
      }
      return item
    }))
  }

  const handleCustomerSelect = (customer: Customer | string | null) => {
    if (typeof customer === 'string') {
      setSelectedCustomer(null)
      setInvoiceData(prev => ({ ...prev, customerName: customer }))
    } else {
      setSelectedCustomer(customer)
      if (customer) {
        setInvoiceData(prev => ({
          ...prev,
          // Deployed column names: business_name and phone_number.
          customerName: customer.business_name,
          customerEmail: customer.email ?? '',
          customerPhone: customer.phone_number,
          // customers.address is jsonb, so its keys are not guaranteed. Normalised into
          // the shape this form's fields bind to, rather than assigned wholesale — a row
          // saved elsewhere with a different key set would otherwise leave the address
          // inputs rendering `undefined`.
          customerAddress: {
            street: customer.address?.street ?? '',
            city: customer.address?.city ?? '',
            state: customer.address?.state ?? '',
            pincode: customer.address?.pincode ?? '',
            country: customer.address?.country ?? 'India',
          }
        }))
      }
    }
  }

  // generateCustomerCode() was removed along with the Customer Code field: `customers`
  // has no customer_code column, so the value it produced could never be stored.


  /**
   * Save a customer through erp_upsert_customer.
   *
   * The previous insert set `company_id`, `customer_code`, `name`, `contact_person`,
   * `phone` and `pan_number` — of which only `pan_number` exists (added by
   * 20260916000000). The deployed columns are `business_name` and `phone_number`, and
   * there is no company_id, customer_code or contact_person. So this always failed.
   *
   * Going through the command also means it works offline and resolves an existing
   * customer by (seller_id, phone_number) instead of creating a duplicate.
   */
  const handleAddCustomer = async () => {
    if (!user?.id) {
      toast.error('Not signed in')
      return
    }

    if (!newCustomerData.name.trim()) {
      toast.error('Please fill in customer name')
      return
    }

    // Required because the phone is the identity key the command de-duplicates on, and
    // customers.phone_number is NOT NULL.
    if (!newCustomerData.phone.trim()) {
      toast.error('Phone number is required to save a customer')
      return
    }

    try {
      const { customer: newCustomer, queued } = await upsertCustomer({
        seller_id: user.id,
        business_name: newCustomerData.name,
        phone_number: newCustomerData.phone,
        owner_name: newCustomerData.contact_person || null,
        email: newCustomerData.email || null,
        gst_number: newCustomerData.gst_number || null,
        address: newCustomerData.address,
      })

      if (queued) {
        toast.success('Customer saved on this device; it will sync when back online')
      }

      // Add to customers list
      setCustomers(prev => [...prev, newCustomer])
      
      // Select the new customer
      handleCustomerSelect(newCustomer)
      
      // Reset form and close modal
      setNewCustomerData({
        customer_code: '',
        name: '',
        contact_person: '',
        email: '',
        phone: '',
        address: {
          street: '',
          city: '',
          state: '',
          pincode: '',
          country: 'India'
        },
        gst_number: '',
        pan_number: '',
        customer_type: 'regular',
        credit_limit: '',
        payment_terms: '',
        status: 'active'
      })
      setAddCustomerOpen(false)
      
      toast.success('Customer added successfully!')
    } catch (error) {
      console.error('Error adding customer:', error)
      toast.error('Failed to add customer')
    }
  }

  const applyGlobalTaxRate = (rate: number = globalTaxRate) => {
    setItems(items.map(item => {
      // Catalogue products keep their own GST rate (set per HSN on the product); the
      // bill-level bracket is for lines without a product.
      if (item.productId) return item
      const updatedItem = {
        ...item,
        taxRate: rate,
        cgst: rate / 2,
        sgst: rate / 2
      }
      const subtotal = updatedItem.quantity * updatedItem.unitPrice
      const taxAmount = (subtotal * updatedItem.taxRate) / 100
      updatedItem.total = subtotal + taxAmount
      return updatedItem
    }))
  }

  // Place of supply decides CGST+SGST (same state) vs IGST (different state), exactly as
  // the server derives it: seller GSTIN state vs the customer's state code / GSTIN state.
  const sellerState = stateCodeFromGstin(sellerDetails?.gst_number)
  const placeOfSupply =
    selectedCustomer?.state_code ??
    stateCodeFromGstin(selectedCustomer?.gst_number) ??
    sellerState
  const interstate = isInterstateSupply(sellerState, placeOfSupply)

  /**
   * On-screen estimate, computed by lib/services/invoice-totals.ts — the same rounding the
   * server applies — rather than ad-hoc float sums. The server still recomputes on save.
   */
  const preview = useMemo((): {
    totals: InvoiceTotals | null
    lineTotals: Record<string, number>
    lineTaxable: Record<string, number>
    lineTax: Record<string, number>
  } => {
    const priced = items.filter((item) => (item.quantity || 0) > 0)
    if (priced.length === 0) return { totals: null, lineTotals: {}, lineTaxable: {}, lineTax: {} }
    try {
      const totals = computeInvoiceTotals(
        priced.map((item) => ({
          product_id: item.productId ?? null,
          // Placeholder only so a line still being typed can be previewed.
          description: item.description.trim() || 'Item',
          quantity: item.quantity,
          unit_price: item.unitPrice || 0,
          discount_percentage: schemeTags.get(item.id)?.discount_percentage ?? 0,
          tax_rate: rateOf(item),
          tax_inclusive: inclusiveOf(item),
        })),
        interstate
      )
      const lineTotals: Record<string, number> = {}
      const lineTaxable: Record<string, number> = {}
      const lineTax: Record<string, number> = {}
      priced.forEach((item, index) => {
        lineTotals[item.id] = totals.lines[index]?.total_amount ?? 0
        lineTaxable[item.id] = totals.lines[index]?.taxable_amount ?? 0
        lineTax[item.id] = totals.lines[index]?.tax_amount ?? 0
      })
      return { totals, lineTotals, lineTaxable, lineTax }
    } catch {
      return { totals: null, lineTotals: {}, lineTaxable: {}, lineTax: {} }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rateOf only reads taxMode/globalTaxRate
  }, [items, taxMode, globalTaxRate, interstate, pricesIncludeGst, schemeTags])

  const totals = {
    subtotal: preview.totals?.taxable_amount ?? 0,
    tax: preview.totals?.tax_amount ?? 0,
    cgst: preview.totals?.cgst_amount ?? 0,
    sgst: preview.totals?.sgst_amount ?? 0,
    igst: preview.totals?.igst_amount ?? 0,
    roundOff: preview.totals?.round_off ?? 0,
    total: preview.totals?.total_amount ?? 0,
  }

  // Any edit to the form is a new intent and gets a new idempotency key. Skips the first
  // render so the initial key is not thrown away for nothing.
  const formTouchedRef = useRef(false)
  useEffect(() => {
    if (!formTouchedRef.current) {
      formTouchedRef.current = true
      return
    }
    requestIdRef.current = newRequestId('create_invoice')
  }, [items, selectedCustomer, invoiceData, taxMode, globalTaxRate, pricesIncludeGst])

  /**
   * Save the invoice through erp_create_invoice.
   *
   * WHAT THIS REPLACED
   *
   * Three sequential writes with no transaction — customer, invoice header, then lines —
   * so a failure between them left an orphaned invoice or a customer with no invoice. And
   * each one was individually impossible against the deployed schema: the customer insert
   * used `company_id`/`name`/`phone`, and the invoice insert used `company_id`, none of
   * which exist. It also trusted a hand-typed invoice number.
   *
   * The lines here are free-text descriptions with no product behind them, which is why
   * migration 20260916000005 taught erp_create_invoice to accept SERVICE lines: a null
   * product_id, an explicit description and tax rate, and no stock movement.
   *
   * Tax is no longer computed here. The `taxMode`/`globalTaxRate` UI decides the RATE per
   * line; the CGST/SGST versus IGST split is derived server-side from the seller's GSTIN
   * state against the place of supply. The old code hardcoded cgst = sgst = rate/2, so an
   * interstate sale was silently billed as intrastate.
   */
  const handleSave = async () => {
    if (savingRef.current) return
    if (!user?.id) {
      toast.error('Not signed in')
      return
    }

    if (!selectedCustomer && !invoiceData.customerName) {
      toast.error('Select a customer, or add one first')
      return
    }

    const usableItems = items.filter(
      (item) => item.description.trim() && item.quantity > 0
    )

    if (usableItems.length === 0) {
      toast.error('Add at least one line with a description and quantity')
      return
    }

    if (!selectedCustomer) {
      // erp_create_invoice needs a customer that already exists, and creating one requires
      // a phone number. Sending the operator to the Add Customer dialog is clearer than
      // silently inserting a half-populated record.
      toast.error('Save the customer first using "Add Customer", then select them')
      return
    }

    savingRef.current = true
    setLoading(true)
    try {
      const { invoice, queued } = await createInvoice({
        // Same key for a retry of this unchanged form; see requestIdRef.
        request_id: requestIdRef.current,
        seller_id: user.id,
        customer_id: selectedCustomer.id,
        invoice_type: 'sales',
        invoice_date: invoiceData.invoiceDate,
        due_date: invoiceData.dueDate || null,
        notes: invoiceData.notes || null,
        // Product lines move stock and take HSN from the catalogue; free-text lines are
        // service lines carrying their own description and rate.
        lines: [...usableItems.map((item) => {
          const rate = rateOf(item)
          const tag = schemeTags.get(item.id)
          return {
            product_id: item.productId ?? null,
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unitPrice,
            // Trade offer: the paid line it qualified, and its discount if it is a discount offer.
            ...(tag ? { scheme_id: tag.scheme_id, scheme_role: 'qualifying' as const, discount_percentage: tag.discount_percentage ?? 0 } : {}),
            ...(item.productId && item.batchNumber ? { batch_number: item.batchNumber } : {}),
            tax_rate: rate,
            // Per line, sent explicitly so the saved invoice, the offline copy and this
            // preview all make the same inclusive/exclusive choice as the POS.
            tax_inclusive: inclusiveOf(item),
            hsn_code: item.hsnCode ?? null,
            unit: item.unit ?? null,
            tax_rate_source: (item.productId && item.productTaxRate != null && rate === item.productTaxRate
              ? 'product'
              : 'manual') as 'product' | 'manual',
          }
        }),
        // Free goods from offers: ₹0 lines that still leave stock.
        ...rewardLines(schemeResult, productName)],
        // Only used for the offline optimistic copy; the server recomputes everything.
        seller_gstin: sellerDetails?.gst_number ?? null,
        customer_gstin: selectedCustomer.gst_number ?? null,
        customer_state_code: selectedCustomer.state_code ?? null,
      })

      // Saved: the next submission is a different invoice.
      requestIdRef.current = newRequestId('create_invoice')
      toast.success(
        queued
          ? `Invoice ${invoice.invoice_number} saved on this device; it will sync when back online`
          : `Invoice ${invoice.invoice_number} created`
      )
      router.push('/erp/accounting/invoices')
    } catch (error: any) {
      console.error('Error saving invoice:', error)
      // Surface the real reason. The command raises named errors for a missing GSTIN
      // (42501), an unknown customer (P0002) and a rejected value (22023), all of which
      // are actionable — unlike a generic failure message.
      const offerMessage = schemeErrorMessage(String(error?.message || ''))
      if (offerMessage) offers.refresh()
      if (parseCreditError(String(error?.message || ''))) setCreditError(String(error.message))
      else toast.error(offerMessage || error?.message || 'Failed to save invoice')
    } finally {
      savingRef.current = false
      setLoading(false)
    }
  }

  return (
    <Box sx={{ p: 3 }}>
      <CreditBlockDialog message={creditError} sellerId={user?.id || ''} customerId={selectedCustomer?.id} onClose={() => setCreditError(null)} />
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <IconButton onClick={() => router.back()} sx={{ mr: 2 }}>
          <ArrowBack />
        </IconButton>
        <Typography variant="h4">Create New Invoice</Typography>
      </Box>

      <Grid container spacing={3}>
        {/* Tax Mode Selection */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                <Typography variant="h6">Tax Configuration</Typography>
                <FormControlLabel
                  control={
                    <Switch
                      checked={taxMode === 'line'}
                      onChange={(e) => setTaxMode(e.target.checked ? 'line' : 'bill')}
                    />
                  }
                  label={taxMode === 'line' ? 'GST bracket per line' : 'One GST bracket for the bill'}
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={pricesIncludeGst}
                      onChange={(e) => setPricesIncludeGst(e.target.checked)}
                    />
                  }
                  label={pricesIncludeGst ? 'Prices include GST' : 'GST is added on top of the price'}
                />
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: taxMode === 'bill' ? 2 : 0 }}>
                {pricesIncludeGst
                  ? 'Lines you type: the customer pays the price shown and the GST in it is shown separately (₹118 at 18% = ₹100 + ₹18 GST).'
                  : 'Lines you type: GST is added to the price (₹100 at 18% = ₹118).'}
                {' '}Products follow their own setting. Tick or untick &ldquo;incl. GST&rdquo; on any line to change it.
              </Typography>
              
              {taxMode === 'bill' && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <FormControl size="small" sx={{ width: 170 }}>
                    <InputLabel>GST bracket</InputLabel>
                    <Select
                      label="GST bracket"
                      value={globalTaxRate}
                      onChange={(e) => {
                        const rate = Number(e.target.value)
                        setGlobalTaxRate(rate)
                        applyGlobalTaxRate(rate)
                      }}
                    >
                      {GST_BRACKETS.map((r) => <MenuItem key={r} value={r}>{r}%</MenuItem>)}
                    </Select>
                  </FormControl>
                  <Typography variant="body2" color="text.secondary">
                    For lines without a product. Products keep their own GST rate.
                  </Typography>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Invoice Details */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Invoice Details
              </Typography>
              <Grid container spacing={2}>
                {/*
                  The invoice number is no longer typed or generated in the browser.
                  It was a free-text field, and the "Generate" button built
                  `INV-{yymmdd}-{COM}-{random}` from a random 3-digit token — which can
                  repeat, is not sequential, and belongs to no GST series. Two operators
                  could also simply type the same number.

                  erp_next_document_number now allocates it inside the same transaction
                  that writes the invoice: an atomic upsert on erp_document_sequences,
                  keyed (seller_id, doc_type, period), with a per-device doc_type so
                  offline counters cannot collide either.
                */}
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Invoice Number"
                    value="Assigned automatically on save"
                    disabled
                    helperText="Numbered in sequence by the system so it cannot repeat"
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="Invoice Date"
                    type="date"
                    value={invoiceData.invoiceDate}
                    onChange={(e) => setInvoiceData({ ...invoiceData, invoiceDate: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="Due Date"
                    type="date"
                    value={invoiceData.dueDate}
                    onChange={(e) => setInvoiceData({ ...invoiceData, dueDate: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* Customer Details */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Typography variant="h6">
                  Customer Details
                </Typography>
                <Button
                  variant="outlined"
                  startIcon={<PersonAdd />}
                  onClick={() => setAddCustomerOpen(true)}
                  size="small"
                >
                  Add Customer
                </Button>
              </Box>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <Autocomplete
                    options={customers}
                    getOptionLabel={(option) => {
                      if (typeof option === 'string') return option;
                      // Phone included because it is the identity key, and two customers
                      // can legitimately share a business name.
                      return option?.business_name
                        ? `${option.business_name}${option.phone_number ? ` · ${option.phone_number}` : ''}`
                        : '';
                    }}
                    value={selectedCustomer}
                    onChange={(_, newValue) => handleCustomerSelect(newValue)}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Select Customer"
                        placeholder="Choose existing customer or type new name"
                      />
                    )}
                    freeSolo
                    onInputChange={(_, newInputValue) => {
                      if (!selectedCustomer) {
                        setInvoiceData(prev => ({ ...prev, customerName: newInputValue }))
                      }
                    }}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Customer Name"
                    value={invoiceData.customerName}
                    onChange={(e) => setInvoiceData({ ...invoiceData, customerName: e.target.value })}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="Customer Email"
                    type="email"
                    value={invoiceData.customerEmail}
                    onChange={(e) => setInvoiceData({ ...invoiceData, customerEmail: e.target.value })}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="Customer Phone"
                    value={invoiceData.customerPhone}
                    onChange={(e) => setInvoiceData({ ...invoiceData, customerPhone: e.target.value })}
                  />
                </Grid>
                
                <Grid item xs={12}>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>Customer Address</Typography>
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Street Address"
                    value={invoiceData.customerAddress.street}
                    onChange={(e) => setInvoiceData({
                      ...invoiceData,
                      customerAddress: { ...invoiceData.customerAddress, street: e.target.value }
                    })}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="City"
                    value={invoiceData.customerAddress.city}
                    onChange={(e) => setInvoiceData({
                      ...invoiceData,
                      customerAddress: { ...invoiceData.customerAddress, city: e.target.value }
                    })}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="State"
                    value={invoiceData.customerAddress.state}
                    onChange={(e) => setInvoiceData({
                      ...invoiceData,
                      customerAddress: { ...invoiceData.customerAddress, state: e.target.value }
                    })}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="Pincode"
                    value={invoiceData.customerAddress.pincode}
                    onChange={(e) => setInvoiceData({
                      ...invoiceData,
                      customerAddress: { ...invoiceData.customerAddress, pincode: e.target.value }
                    })}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="Country"
                    value={invoiceData.customerAddress.country}
                    onChange={(e) => setInvoiceData({
                      ...invoiceData,
                      customerAddress: { ...invoiceData.customerAddress, country: e.target.value }
                    })}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* Invoice Items */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">
                  Invoice Items
                </Typography>
                <Button
                  variant="outlined"
                  startIcon={<Add />}
                  onClick={addItem}
                >
                  Add Item
                </Button>
              </Box>
              
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Description</TableCell>
                      <TableCell align="right">Qty</TableCell>
                      <TableCell align="right">Price</TableCell>
                      {taxMode === 'line' && (
                        <>
                          <TableCell align="right">GST bracket</TableCell>
                          {interstate ? (
                            <TableCell align="right">IGST %</TableCell>
                          ) : (
                            <>
                              <TableCell align="right">CGST %</TableCell>
                              <TableCell align="right">SGST %</TableCell>
                            </>
                          )}
                        </>
                      )}
                      <TableCell align="right">Taxable</TableCell>
                      <TableCell align="right">GST</TableCell>
                      <TableCell align="right">Total</TableCell>
                      <TableCell align="center">Action</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell sx={{ minWidth: 240 }}>
                          <Autocomplete
                            freeSolo
                            size="small"
                            options={products}
                            value={item.productId ? products.find((p) => p.id === item.productId) ?? item.description : item.description}
                            getOptionLabel={(o) => (typeof o === 'string' ? o : o.name)}
                            renderOption={(props, o) => (
                              <li {...props} key={o.id}>
                                <Box>
                                  <Typography variant="body2">{o.name}</Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    ₹{o.price} / {o.unit || 'unit'}
                                    {o.stock_available != null ? ` · ${o.stock_available} in stock` : ''}
                                    {o.tax_rate != null ? ` · GST ${o.tax_rate}%` : ''}
                                  </Typography>
                                </Box>
                              </li>
                            )}
                            onChange={(_, v) => selectProduct(item.id, v as ProductOption | string | null)}
                            onInputChange={(_, v, reason) => {
                              // Typing over a chosen product turns the line back into free text.
                              if (reason === 'input') {
                                setItems((prev) => prev.map((x) => (x.id === item.id
                                  ? { ...x, description: v, ...(x.productId && v !== x.description ? { productId: null, hsnCode: null, unit: null, productTaxRate: null } : {}) }
                                  : x)))
                              }
                            }}
                            renderInput={(params) => (
                              <TextField {...params} placeholder="Product or item description" />
                            )}
                          />
                          {item.productId && (
                            <Typography variant="caption" color="text.secondary">
                              {[item.hsnCode && `HSN ${item.hsnCode}`, item.productTaxRate != null && `product GST ${item.productTaxRate}%`, 'stock will be reduced'].filter(Boolean).join(' · ')}
                            </Typography>
                          )}
                          {item.productId && (
                            <BatchPicker lots={lotsByProduct[item.productId]} value={item.batchNumber} quantity={Number(item.quantity) || 0}
                              onChange={(b) => setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, batchNumber: b } : x)))} />
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <TextField
                            size="small"
                            type="number"
                            value={item.quantity}
                            onChange={(e) => updateItem(item.id, 'quantity', Number(e.target.value))}
                            sx={{ width: 70 }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <TextField
                            size="small"
                            type="number"
                            value={item.unitPrice}
                            onChange={(e) => updateItem(item.id, 'unitPrice', Number(e.target.value))}
                            sx={{ width: 90 }}
                          />
                          {item.autoPrice && item.productId && (() => {
                            const r = lineRate(item)
                            if (r.source === 'catalogue' && !r.nextSlab) return null
                            return (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'right', lineHeight: 1.3 }}>
                                {r.source !== 'catalogue' ? SOURCE_LABEL[r.source] : ''}
                                {r.nextSlab ? `${r.source !== 'catalogue' ? ' · ' : ''}₹${r.nextSlab.price} from ${r.nextSlab.minQuantity}` : ''}
                              </Typography>
                            )
                          })()}
                          <FormControlLabel
                            sx={{ display: 'flex', justifyContent: 'flex-end', mr: 0, '& .MuiFormControlLabel-label': { fontSize: 12 } }}
                            control={
                              <Checkbox
                                size="small"
                                checked={inclusiveOf(item)}
                                onChange={(e) => updateItem(item.id, 'taxInclusive', e.target.checked)}
                              />
                            }
                            label="incl. GST"
                          />
                        </TableCell>
                        {taxMode === 'line' && (
                          <>
                            <TableCell align="right">
                              <FormControl size="small" sx={{ width: 80 }}>
                                <Select
                                  value={item.taxRate}
                                  onChange={(e) => updateItem(item.id, 'taxRate', Number(e.target.value))}
                                >
                                  {GST_BRACKETS.map((r) => <MenuItem key={r} value={r}>{r}%</MenuItem>)}
                                </Select>
                              </FormControl>
                            </TableCell>
                            {interstate ? (
                              <TableCell align="right">
                                <Typography variant="body2">{item.taxRate}%</Typography>
                              </TableCell>
                            ) : (
                              <>
                                <TableCell align="right">
                                  <Typography variant="body2">{item.taxRate / 2}%</Typography>
                                </TableCell>
                                <TableCell align="right">
                                  <Typography variant="body2">{item.taxRate / 2}%</Typography>
                                </TableCell>
                              </>
                            )}
                          </>
                        )}
                        <TableCell align="right">
                          <Typography variant="body2">₹{(preview.lineTaxable[item.id] ?? 0).toFixed(2)}</Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2">₹{(preview.lineTax[item.id] ?? 0).toFixed(2)}</Typography>
                          <Typography variant="caption" color="text.secondary">@ {rateOf(item)}%</Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight="bold">
                            ₹{(preview.lineTotals[item.id] ?? 0).toFixed(2)}
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          <IconButton
                            size="small"
                            onClick={() => removeItem(item.id)}
                            disabled={items.length === 1}
                          >
                            <Delete />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <SchemeOffersPanel
                result={schemeResult}
                declined={offers.declinedList}
                onToggle={offers.toggle}
                productName={productName}
              />
            </CardContent>
          </Card>
        </Grid>
        {/* Invoice Summary */}
        <Grid item xs={12} md={6} sx={{ ml: 'auto' }}>
          <Card>
            <CardContent>
              <Typography variant="h6">
                Invoice Summary
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                Estimate — final tax computed on save
              </Typography>
              {(preview.totals?.discount_amount ?? 0) > 0 && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography color="success.main">Offer discount:</Typography>
                  <Typography color="success.main">−₹{(preview.totals?.discount_amount ?? 0).toFixed(2)}</Typography>
                </Box>
              )}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography>Taxable value:</Typography>
                <Typography>₹{(totals?.subtotal || 0).toFixed(2)}</Typography>
              </Box>
              
              {/* Tax Section - Editable */}
              <Box sx={{ mb: 2 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                  {taxMode === 'line'
                    ? 'GST per line, at the bracket on each line.'
                    : items.some((i) => i.productId)
                      ? 'Products use their own GST rate; the bracket below applies to the other lines.'
                      : 'One GST bracket for every line.'}
                  {(() => {
                    const lines = items.filter((i) => i.description.trim())
                    const incl = lines.filter((i) => inclusiveOf(i)).length
                    return incl === 0 ? ' GST added on top of the prices.' : incl === lines.length ? ' Prices include GST.' : ' Some prices include GST, some have GST added.'
                  })()}
                </Typography>
                {taxMode === 'bill' ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <Typography sx={{ minWidth: 60 }}>Tax:</Typography>
                    <FormControl size="small" sx={{ minWidth: 80 }}>
                      <Select
                        value={globalTaxRate}
                        onChange={(e) => {
                          const rate = Number(e.target.value);
                          setGlobalTaxRate(rate);
                          applyGlobalTaxRate(rate);
                        }}
                      >
                        {GST_BRACKETS.map((r) => <MenuItem key={r} value={r}>{r}%</MenuItem>)}
                      </Select>
                    </FormControl>
                    <Typography sx={{ ml: 'auto' }}>₹{(totals?.tax || 0).toFixed(2)}</Typography>
                  </Box>
                ) : (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                    <Typography>Tax (Line-wise):</Typography>
                    <Typography>₹{(totals?.tax || 0).toFixed(2)}</Typography>
                  </Box>
                )}
                
                {/* IGST for an interstate supply, CGST + SGST within the seller's state */}
                {interstate && (totals?.igst || 0) > 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1, pl: 2 }}>
                    <Typography variant="body2" color="text.secondary">IGST:</Typography>
                    <Typography variant="body2">₹{(totals?.igst || 0).toFixed(2)}</Typography>
                  </Box>
                )}
                {!interstate && (totals?.cgst || 0) > 0 && (
                  <>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5, pl: 2 }}>
                      <Typography variant="body2" color="text.secondary">CGST:</Typography>
                      <Typography variant="body2">₹{(totals?.cgst || 0).toFixed(2)}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1, pl: 2 }}>
                      <Typography variant="body2" color="text.secondary">SGST:</Typography>
                      <Typography variant="body2">₹{(totals?.sgst || 0).toFixed(2)}</Typography>
                    </Box>
                  </>
                )}
              </Box>
              
              {totals.roundOff !== 0 && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2" color="text.secondary">Round off:</Typography>
                  <Typography variant="body2">₹{totals.roundOff.toFixed(2)}</Typography>
                </Box>
              )}
              <Divider sx={{ my: 1 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="h6">Total:</Typography>
                <Typography variant="h6">₹{(totals?.total || 0).toFixed(2)}</Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Notes */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Notes
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={3}
                value={invoiceData.notes}
                onChange={(e) => setInvoiceData({ ...invoiceData, notes: e.target.value })}
                placeholder="Additional notes or terms..."
              />
            </CardContent>
          </Card>
        </Grid>

        {/* Actions */}
        <Grid item xs={12}>
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
            <Button
              variant="outlined"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={handleSave}
              // The invoice number is allocated by the server, so it is not required here.
              disabled={loading || (!selectedCustomer && !invoiceData.customerName)}
            >
              {loading ? 'Saving…' : 'Save Invoice'}
            </Button>
          </Box>
        </Grid>
      </Grid>

      {/* Add Customer Modal */}
      <Dialog open={addCustomerOpen} onClose={() => setAddCustomerOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Add New Customer</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            {/*
              The "Customer Code" field was removed. `customers` has no customer_code
              column, so whatever the operator typed was discarded — a field that looks
              like it saves something and does not is worse than no field. A customer is
              identified by (seller_id, phone_number), which is what the unique index and
              erp_upsert_customer's de-duplication both use.
            */}
            <Grid item xs={6}>
              <TextField
                fullWidth
                required
                label="Customer Name"
                value={newCustomerData.name}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, name: e.target.value })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                required
                label="Phone Number"
                value={newCustomerData.phone}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, phone: e.target.value })}
                helperText="Identifies this customer; also used to avoid duplicates offline"
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Contact Person"
                value={newCustomerData.contact_person}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, contact_person: e.target.value })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Email"
                type="email"
                value={newCustomerData.email}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, email: e.target.value })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Phone"
                value={newCustomerData.phone}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, phone: e.target.value })}
              />
            </Grid>
            <Grid item xs={6}>
              <FormControl fullWidth>
                <InputLabel>Customer Type</InputLabel>
                <Select
                  value={newCustomerData.customer_type}
                  label="Customer Type"
                  onChange={(e) => setNewCustomerData({ ...newCustomerData, customer_type: e.target.value })}
                >
                  <MenuItem value="regular">Regular</MenuItem>
                  <MenuItem value="wholesale">Wholesale</MenuItem>
                  <MenuItem value="retail">Retail</MenuItem>
                  <MenuItem value="corporate">Corporate</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Address</Typography>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Street Address"
                value={newCustomerData.address.street}
                onChange={(e) => setNewCustomerData({
                  ...newCustomerData,
                  address: { ...newCustomerData.address, street: e.target.value }
                })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="City"
                value={newCustomerData.address.city}
                onChange={(e) => setNewCustomerData({
                  ...newCustomerData,
                  address: { ...newCustomerData.address, city: e.target.value }
                })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="State"
                value={newCustomerData.address.state}
                onChange={(e) => setNewCustomerData({
                  ...newCustomerData,
                  address: { ...newCustomerData.address, state: e.target.value }
                })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Pincode"
                value={newCustomerData.address.pincode}
                onChange={(e) => setNewCustomerData({
                  ...newCustomerData,
                  address: { ...newCustomerData.address, pincode: e.target.value }
                })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Country"
                value={newCustomerData.address.country}
                onChange={(e) => setNewCustomerData({
                  ...newCustomerData,
                  address: { ...newCustomerData.address, country: e.target.value }
                })}
              />
            </Grid>
            <Grid item xs={12}>
              <Typography variant="subtitle2" sx={{ mb: 1, mt: 2 }}>Business Information</Typography>
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="GST Number"
                value={newCustomerData.gst_number}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, gst_number: e.target.value })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="PAN Number"
                value={newCustomerData.pan_number}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, pan_number: e.target.value })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Credit Limit"
                type="number"
                value={newCustomerData.credit_limit}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, credit_limit: e.target.value })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                fullWidth
                label="Payment Terms"
                value={newCustomerData.payment_terms}
                onChange={(e) => setNewCustomerData({ ...newCustomerData, payment_terms: e.target.value })}
                placeholder="e.g., Net 30, Cash on Delivery"
              />
            </Grid>
            <Grid item xs={6}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={newCustomerData.status}
                  label="Status"
                  onChange={(e) => setNewCustomerData({ ...newCustomerData, status: e.target.value })}
                >
                  <MenuItem value="active">Active</MenuItem>
                  <MenuItem value="inactive">Inactive</MenuItem>
                  <MenuItem value="suspended">Suspended</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddCustomerOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleAddCustomer} 
            variant="contained"
            disabled={!newCustomerData.name.trim()}
          >
            Add Customer
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}