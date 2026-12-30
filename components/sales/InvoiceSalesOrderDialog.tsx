'use client';

/**
 * Confirm and raise the invoice for a sales order
 * (POST /api/erp/sales-orders/[id]/invoice → erp_convert_sales_order_to_invoice).
 *
 * The invoice takes the order's customer, lines, prices, discounts and GST rates and moves
 * the stock (a sales order reserves nothing). The customer's trade offers are worked out
 * here, as on the invoice screens (free goods added at ₹0, discount offers on their lines);
 * the seller can turn one off. One idempotency key per dialog session, so a resubmit after
 * a dropped response returns the same invoice.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import { ReceiptLong } from '@mui/icons-material';
import { newRequestId } from '@/lib/services/erp-rpc';
import {
  ConvertSalesOrderResult,
  ErpApiError,
  convertSalesOrderToInvoice,
  fetchSalesOrderById,
} from '@/lib/repositories/sales-orders-repository';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { schemeErrorMessage, useCustomerSchemes } from '@/hooks/useCustomerSchemes';
import { orderOffers, type OrderLine } from '@/lib/services/schemes/order-offers';
import SchemeOffersPanel from '@/components/erp/SchemeOffersPanel';

export interface InvoiceSalesOrderDialogProps {
  open: boolean;
  order: { id: string; so_number?: string | null } | null;
  onClose: () => void;
  /** Called once the order is linked to an invoice (new, replayed, or already existing). */
  onInvoiced?: (invoice: { id: string | null; invoice_number: string | null }) => void;
}

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Where an invoice number is shown in the ERP: the invoices list, filtered to it. */
export function invoiceHref(invoiceNumber: string): string {
  return `/erp/accounting/invoices?search=${encodeURIComponent(invoiceNumber)}`;
}

export default function InvoiceSalesOrderDialog({ open, order, onClose, onInvoiced }: InvoiceSalesOrderDialogProps) {
  const { user } = useAuth();
  const sellerId = user?.id || '';
  // The order's lines and customer, and the catalogue price / name of every product involved.
  const [detail, setDetail] = useState<{ customerId: string | null; items: OrderLine[] } | null>(null);
  const [products, setProducts] = useState<Map<string, { name: string; price: number }>>(new Map());
  const offersHook = useCustomerSchemes(sellerId, detail ? detail.customerId : undefined);
  const [invoiceDate, setInvoiceDate] = useState(localToday());
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConvertSalesOrderResult | null>(null);
  const requestKeyRef = useRef('');

  useEffect(() => {
    if (!open) return;
    requestKeyRef.current = newRequestId('convert_sales_order');
    setInvoiceDate(localToday());
    setDueDate('');
    setSubmitting(false);
    setError(null);
    setResult(null);
    setDetail(null);
    const orderId = order?.id;
    if (!orderId || !sellerId) return;
    let cancelled = false;
    fetchSalesOrderById(orderId, sellerId)
      .then((so) => {
        if (cancelled || !so) return;
        setDetail({ customerId: so.customer_id ?? null, items: (so.sales_order_items || []) as OrderLine[] });
      })
      .catch(() => { /* offers are optional: the bill can still be raised */ });
    return () => { cancelled = true; };
  }, [open, order?.id, sellerId]);

  // Names and prices for the order's products and any free products the offers give.
  useEffect(() => {
    if (!detail || !sellerId) return;
    const ids = new Set<string>();
    detail.items.forEach((i) => { if (i.product_id) ids.add(i.product_id); });
    offersHook.schemes.forEach((s) => { if (s.reward_product_id) ids.add(s.reward_product_id); });
    const missing = Array.from(ids).filter((id) => !products.has(id));
    if (missing.length === 0) return;
    let cancelled = false;
    (createClient() as any).from('products').select('id, name, price').eq('seller_id', sellerId).in('id', missing)
      .then(({ data }: { data: { id: string; name: string; price: number | string | null }[] | null }) => {
        if (cancelled || !data) return;
        setProducts((prev) => {
          const next = new Map(prev);
          data.forEach((p) => next.set(p.id, { name: p.name, price: Number(p.price) || 0 }));
          return next;
        });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, offersHook.schemes, sellerId]);

  const productName = (id: string) => products.get(id)?.name || 'Item';
  const offerCalc = useMemo(() => (detail
    ? orderOffers(detail.items, offersHook.schemes, (id) => products.get(id)?.price || 0, productName, offersHook.declined)
    : null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [detail, offersHook.schemes, offersHook.declined, products]);

  const handleSubmit = async () => {
    if (!order || submitting || result) return;
    if (dueDate && invoiceDate && dueDate < invoiceDate) {
      setError('Due date cannot be before the invoice date.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const offers = offerCalc && (offerCalc.offers.lines.length || offerCalc.offers.rewards.length) ? offerCalc.offers : null;
      const created = await convertSalesOrderToInvoice(order.id, requestKeyRef.current, {
        invoice_date: invoiceDate || null,
        due_date: dueDate || null,
        offers,
      });
      setResult(created);
      onInvoiced?.({ id: created.invoice?.id ?? null, invoice_number: created.invoice?.invoice_number ?? null });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create the invoice';
      const offerMessage = schemeErrorMessage(message);
      if (offerMessage) {
        // The offers changed (limit used, ended): reload them; a new key, as the bill differs.
        offersHook.refresh();
        requestKeyRef.current = newRequestId('convert_sales_order');
      }
      setError(offerMessage || message.replace(/^SCHEME_LINE_DISCOUNTED:\s*/, ''));
      if (err instanceof ErpApiError && err.status === 409) {
        // Already invoiced elsewhere (another tab or user): refresh the caller's view.
        onInvoiced?.({ id: null, invoice_number: null });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !submitting && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>Create invoice{order?.so_number ? ` from ${order.so_number}` : ''}</DialogTitle>
      <DialogContent dividers>
        {result ? (
          <Alert severity="success">
            Invoice{' '}
            <Link href={invoiceHref(result.invoice.invoice_number)}>
              <strong>{result.invoice.invoice_number}</strong>
            </Link>{' '}
            created{result.sales_order?.so_number ? ` from ${result.sales_order.so_number}` : ''}.
          </Alert>
        ) : (
          <>
            <Typography variant="body2" sx={{ mb: 2 }}>
              The invoice copies the order&apos;s customer, items, prices, discounts and GST rates
              and takes the goods out of stock now. The customer&apos;s offers are applied as on a new
              invoice. An order can be invoiced only once.
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <TextField
                type="date"
                label="Invoice date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                size="small"
                disabled={submitting}
              />
              <TextField
                type="date"
                label="Due date (optional)"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                size="small"
                disabled={submitting}
              />
            </Box>
            {offerCalc && (
              <SchemeOffersPanel result={offerCalc.result} declined={offersHook.declinedList} onToggle={(id) => {
                offersHook.toggle(id);
                // A different bill: a new key, so a retry does not replay the old one.
                requestKeyRef.current = newRequestId('convert_sales_order');
              }} productName={productName} dense />
            )}
            {offersHook.error && <Alert severity="warning" sx={{ mt: 1 }}>Offers could not be loaded: the bill is raised without them.</Alert>}
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions>
        {result ? (
          <Button variant="contained" onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button
              variant="contained"
              onClick={handleSubmit}
              disabled={submitting || !order}
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <ReceiptLong />}
            >
              {submitting ? 'Creating…' : 'Create invoice'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
