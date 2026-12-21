'use client';
/**
 * Orders placed through the DukaaOn retailer app (`orders`), shown inside the ERP next
 * to the seller's own sales orders (`sales_orders`). Both are sales; they live in
 * different tables because the marketplace order belongs to the retailer app. Each row
 * links to the order page, where the seller accepts it, fulfils it from ERP stock and
 * raises the GST invoice.
 */
import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Link as MuiLink,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import NextLink from 'next/link';
import { createClient } from '@/lib/supabase';
import { buyerDisplayName, buyerIdOf, fetchBuyerProfiles } from '@/lib/repositories/order-buyers';

interface Row {
  id: string;
  order_number: string | null;
  created_at: string;
  status: string;
  total_amount: number;
  buyer: string;
  invoice_number: string | null;
  fulfilment: string | null;
}

const STATUS_COLOR: Record<string, 'default' | 'info' | 'primary' | 'success' | 'error' | 'warning'> = {
  pending: 'warning',
  confirmed: 'info',
  processing: 'info',
  shipped: 'primary',
  delivered: 'success',
  cancelled: 'error',
  rejected: 'error',
};

export default function MarketplaceOrdersTable({ sellerId }: { sellerId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const supabase = createClient();
        const { data: orders, error: ordersError } = await supabase
          .from('orders')
          .select('id, order_number, created_at, status, total_amount, user_id, retailer_id, erp_fulfillment_status')
          .eq('seller_id', sellerId)
          .order('created_at', { ascending: false })
          .limit(200);
        if (ordersError) throw ordersError;
        const list = orders || [];
        const [buyers, invoices] = await Promise.all([
          fetchBuyerProfiles(supabase, list),
          list.length
            ? supabase
                .from('invoices')
                .select('source_order_id, invoice_number')
                .eq('seller_id', sellerId)
                .is('reverses_invoice_id', null)
                .in('source_order_id', list.map((o: any) => o.id))
            : Promise.resolve({ data: [] as any[] }),
        ]);
        const invoiceByOrder = new Map(((invoices as any).data || []).map((i: any) => [i.source_order_id, i.invoice_number]));
        if (cancelled) return;
        setRows(
          list.map((o: any) => ({
            id: o.id,
            order_number: o.order_number,
            created_at: o.created_at,
            status: o.status,
            total_amount: Number(o.total_amount) || 0,
            buyer: buyerDisplayName(buyers.get(buyerIdOf(o) || '')),
            invoice_number: (invoiceByOrder.get(o.id) as string) || null,
            fulfilment: o.erp_fulfillment_status,
          }))
        );
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Could not load DukaaOn orders');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sellerId]);

  return (
    <Card>
      <CardContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Orders retailers placed with you on the DukaaOn app. Open one to accept it, fulfil it from
          your ERP stock and raise its GST invoice.
        </Typography>
        {loading && <LinearProgress sx={{ mb: 2 }} />}
        {error && <Alert severity="error">{error}</Alert>}
        {!loading && !error && rows.length === 0 && (
          <Alert severity="info">No DukaaOn app orders yet.</Alert>
        )}
        {rows.length > 0 && (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Order #</TableCell>
                  <TableCell>Retailer</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Invoice</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell>
                      <MuiLink component={NextLink} href={`/wholesaler/orders/${r.id}`}>
                        {r.order_number || r.id.slice(-8)}
                      </MuiLink>
                    </TableCell>
                    <TableCell>{r.buyer}</TableCell>
                    <TableCell>{new Date(r.created_at).toLocaleDateString('en-IN')}</TableCell>
                    <TableCell align="right">₹{r.total_amount.toLocaleString('en-IN')}</TableCell>
                    <TableCell>
                      <Chip size="small" label={r.status} color={STATUS_COLOR[r.status] || 'default'} sx={{ textTransform: 'capitalize' }} />
                    </TableCell>
                    <TableCell>
                      {r.invoice_number ? (
                        r.invoice_number
                      ) : (
                        <Box component="span" sx={{ color: 'text.secondary' }}>—</Box>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  );
}
