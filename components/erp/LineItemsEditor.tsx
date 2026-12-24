'use client';
/**
 * Line items for ERP documents (quotations, purchase orders, RFQs).
 *
 * Pick a catalogue product (fills description, unit, price and GST rate) or type a
 * free-text line. With `pricesIncludeTax` (quotations) a price contains GST and the GST is
 * taken out of it; otherwise GST is added on top. Totals shown here are a preview: the server recomputes every figure
 * when the document is saved (erp_resolve_lines), so what is stored never depends on
 * this arithmetic.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { Add, Delete } from '@mui/icons-material';
import { fetchProductsOnline } from '@/lib/repositories/products-repository';
import { useCustomerPrices } from '@/hooks/useCustomerPrices';
import { SOURCE_LABEL } from '@/lib/services/price-lists/resolve';

export interface EditableLine {
  key: string;
  product_id: string | null;
  description: string;
  unit: string;
  quantity: string;
  unit_price: string;
  discount_percentage: string;
  tax_rate: string;
  /**
   * Quotations only: the line's price contains GST. Set from the product when one is
   * picked; undefined on a typed line, which then follows the document's switch.
   */
  tax_inclusive?: boolean;
  /**
   * The rate was filled in from the catalogue / price lists (not typed), so it follows
   * the customer and quantity until someone edits it. Saved lines load as FALSE: a
   * document keeps the price it was made with.
   */
  auto_price?: boolean;
}

export const emptyLine = (): EditableLine => ({
  key: Math.random().toString(36).slice(2),
  product_id: null,
  description: '',
  unit: '',
  quantity: '1',
  unit_price: '',
  discount_percentage: '0',
  tax_rate: '',
});

export function lineFromRow(row: any): EditableLine {
  return {
    key: row.id || Math.random().toString(36).slice(2),
    product_id: row.product_id ?? null,
    description: row.description ?? '',
    unit: row.unit ?? '',
    quantity: String(row.quantity ?? 1),
    unit_price: row.unit_price != null ? String(row.unit_price) : '',
    discount_percentage: String(row.discount_percentage ?? 0),
    tax_rate: row.tax_rate != null ? String(row.tax_rate) : '',
    tax_inclusive: typeof row.price_includes_tax === 'boolean' ? row.price_includes_tax : undefined,
  };
}

/**
 * Lines ready for the server: blank rows dropped, numbers parsed. `taxInclusive`, when
 * given (quotations), is the default for lines without their own setting; omitted for
 * purchase orders.
 */
export function toDocLines(lines: EditableLine[], withPrices = true, taxInclusive?: boolean) {
  return lines
    .filter((l) => (l.product_id || l.description.trim()) && Number(l.quantity) > 0)
    .map((l) => ({
      product_id: l.product_id,
      description: l.description.trim() || null,
      unit: l.unit.trim() || null,
      quantity: Number(l.quantity),
      ...(withPrices
        ? {
            unit_price: l.unit_price === '' ? null : Number(l.unit_price),
            discount_percentage: Number(l.discount_percentage) || 0,
            tax_rate: l.tax_rate === '' ? null : Number(l.tax_rate),
            ...(taxInclusive === undefined ? {} : { tax_inclusive: l.tax_inclusive ?? taxInclusive }),
          }
        : {}),
    }));
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Same arithmetic as erp_resolve_lines. */
function preview(l: EditableLine, inclusive = false) {
  const gross = r2((Number(l.quantity) || 0) * (Number(l.unit_price) || 0));
  const net = r2(gross - r2((gross * (Number(l.discount_percentage) || 0)) / 100));
  const rate = Number(l.tax_rate) || 0;
  if (inclusive && rate > 0) {
    const taxable = r2((net * 100) / (100 + rate));
    return { taxable, tax: r2(net - taxable), total: net };
  }
  const tax = r2((net * rate) / 100);
  return { taxable: net, tax, total: r2(net + tax) };
}

const money = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function LineItemsEditor({
  sellerId,
  lines,
  onChange,
  showPrices = true,
  readOnly = false,
  priceLabel,
  pricesIncludeTax,
  customerId,
}: {
  sellerId: string;
  lines: EditableLine[];
  onChange: (lines: EditableLine[]) => void;
  showPrices?: boolean;
  readOnly?: boolean;
  priceLabel?: string;
  /**
   * Quotations: default for typed lines (products use their own setting, each line can be
   * changed). Undefined for purchase orders, whose prices are before GST.
   */
  pricesIncludeTax?: boolean;
  /**
   * Selling documents: the customer whose price-list rates fill product lines (null =
   * no customer: lists for everyone). Undefined turns price lists off (purchases).
   */
  customerId?: string | null;
}) {
  const [products, setProducts] = useState<any[]>([]);
  const rates = useCustomerPrices(sellerId, customerId);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const rateOf = (productId: string, qty: string) => {
    const p = productById.get(productId);
    return rates.priceFor(productId, Number(qty) || 1, Number(p?.price) || 0);
  };
  // New rates (customer changed, lists loaded): refresh every line whose price was filled in.
  const linesRef = useRef(lines);
  linesRef.current = lines;
  useEffect(() => {
    if (!rates.enabled || readOnly || products.length === 0) return;
    let changed = false;
    const next = linesRef.current.map((l) => {
      if (!l.auto_price || !l.product_id || !productById.has(l.product_id)) return l;
      const price = String(rateOf(l.product_id, l.quantity).price);
      if (price === l.unit_price) return l;
      changed = true;
      return { ...l, unit_price: price };
    });
    if (changed) onChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rates.version, products.length]);
  useEffect(() => {
    if (!sellerId) return;
    fetchProductsOnline(sellerId).then(setProducts).catch(() => setProducts([]));
  }, [sellerId]);

  const update = (key: string, patch: Partial<EditableLine>) =>
    onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  /** Whether a line's rate contains GST (quotations); always FALSE for purchase orders. */
  const inclusiveOf = (l: EditableLine) => (pricesIncludeTax === undefined ? false : l.tax_inclusive ?? pricesIncludeTax);
  const totals = useMemo(
    () =>
      lines.reduce(
        (acc, l) => {
          const p = preview(l, inclusiveOf(l));
          return { taxable: acc.taxable + p.taxable, tax: acc.tax + p.tax, total: acc.total + p.total };
        },
        { taxable: 0, tax: 0, total: 0 }
      ),
    [lines, pricesIncludeTax]
  );
  const perLine = pricesIncludeTax !== undefined;
  const label = priceLabel ?? (perLine ? 'Rate' : 'Rate (excl. GST)');

  return (
    <Box>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell sx={{ minWidth: 260 }}>Item</TableCell>
            <TableCell sx={{ width: 110 }}>Qty</TableCell>
            <TableCell sx={{ width: 90 }}>Unit</TableCell>
            {showPrices && (
              <>
                <TableCell sx={{ width: 130 }}>{label}</TableCell>
                <TableCell sx={{ width: 90 }}>Disc %</TableCell>
                <TableCell sx={{ width: 90 }}>GST %</TableCell>
                <TableCell align="right" sx={{ width: 110 }}>GST</TableCell>
                <TableCell align="right" sx={{ width: 130 }}>Amount</TableCell>
              </>
            )}
            {!readOnly && <TableCell sx={{ width: 48 }} />}
          </TableRow>
        </TableHead>
        <TableBody>
          {lines.map((l) => (
            <TableRow key={l.key}>
              <TableCell>
                {readOnly ? (
                  l.description
                ) : (
                  <Autocomplete
                    freeSolo
                    size="small"
                    options={products}
                    getOptionLabel={(o: any) => (typeof o === 'string' ? o : o.name)}
                    value={l.product_id ? products.find((p) => p.id === l.product_id) || l.description : l.description}
                    onChange={(_, v: any) => {
                      if (v && typeof v === 'object') {
                        const rate = rates.enabled ? rates.priceFor(v.id, Number(l.quantity) || 1, Number(v.price) || 0) : null;
                        update(l.key, {
                          product_id: v.id,
                          description: v.name,
                          unit: v.unit || '',
                          unit_price: rate ? String(rate.price) : v.price != null ? String(v.price) : '',
                          auto_price: true,
                          tax_rate: v.tax_rate != null ? String(v.tax_rate) : '',
                          tax_inclusive: v.tax_inclusive !== false,
                        });
                      } else {
                        update(l.key, { product_id: null, description: v || '', tax_inclusive: undefined });
                      }
                    }}
                    onInputChange={(_, v, reason) => {
                      if (reason === 'input') update(l.key, { product_id: null, description: v, tax_inclusive: undefined });
                    }}
                    renderInput={(params) => <TextField {...params} placeholder="Product or description" />}
                  />
                )}
              </TableCell>
              <TableCell>
                <TextField size="small" type="number" value={l.quantity} disabled={readOnly}
                  inputProps={{ min: 0, step: 'any' }} onChange={(e) => update(l.key, {
                    quantity: e.target.value,
                    // A filled-in rate follows quantity slabs.
                    ...(l.auto_price && l.product_id && rates.enabled && productById.has(l.product_id)
                      ? { unit_price: String(rateOf(l.product_id, e.target.value).price) } : {}),
                  })} />
              </TableCell>
              <TableCell>
                <TextField size="small" value={l.unit} disabled={readOnly} onChange={(e) => update(l.key, { unit: e.target.value })} />
              </TableCell>
              {showPrices && (
                <>
                  <TableCell>
                    <TextField size="small" type="number" value={l.unit_price} disabled={readOnly}
                      inputProps={{ min: 0, step: 'any' }} onChange={(e) => update(l.key, { unit_price: e.target.value, auto_price: false })} />
                    {rates.enabled && l.auto_price && l.product_id && productById.has(l.product_id) && (() => {
                      const r = rateOf(l.product_id, l.quantity);
                      if (r.source === 'catalogue' && !r.nextSlab) return null;
                      return (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>
                          {r.source !== 'catalogue' ? SOURCE_LABEL[r.source] : ''}
                          {r.nextSlab ? `${r.source !== 'catalogue' ? ' · ' : ''}₹${r.nextSlab.price} from ${r.nextSlab.minQuantity}` : ''}
                        </Typography>
                      );
                    })()}
                    {perLine && (
                      <FormControlLabel
                        sx={{ mr: 0, '& .MuiFormControlLabel-label': { fontSize: 12 } }}
                        control={<Checkbox size="small" disabled={readOnly} checked={inclusiveOf(l)} onChange={(e) => update(l.key, { tax_inclusive: e.target.checked })} />}
                        label="incl. GST"
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <TextField size="small" type="number" value={l.discount_percentage} disabled={readOnly}
                      inputProps={{ min: 0, max: 100 }} onChange={(e) => update(l.key, { discount_percentage: e.target.value })} />
                  </TableCell>
                  <TableCell>
                    <TextField size="small" type="number" value={l.tax_rate} disabled={readOnly} placeholder="auto"
                      inputProps={{ min: 0, max: 40 }} onChange={(e) => update(l.key, { tax_rate: e.target.value })} />
                  </TableCell>
                  <TableCell align="right">{money(preview(l, inclusiveOf(l)).tax)}</TableCell>
                  <TableCell align="right">{money(preview(l, inclusiveOf(l)).total)}</TableCell>
                </>
              )}
              {!readOnly && (
                <TableCell>
                  <IconButton size="small" aria-label="Remove line" disabled={lines.length === 1}
                    onClick={() => onChange(lines.filter((x) => x.key !== l.key))}>
                    <Delete fontSize="small" />
                  </IconButton>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mt: 2 }}>
        {!readOnly ? (
          <Button startIcon={<Add />} onClick={() => onChange([...lines, emptyLine()])}>Add line</Button>
        ) : <span />}
        {showPrices && (
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="body2" color="text.secondary">Taxable: {money(totals.taxable)}</Typography>
            <Typography variant="body2" color="text.secondary">GST: {money(totals.tax)}</Typography>
            <Typography variant="subtitle1" fontWeight={600}>Total: {money(totals.total)}</Typography>
          </Box>
        )}
      </Box>
    </Box>
  );
}
