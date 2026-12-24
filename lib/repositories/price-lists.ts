/**
 * Price lists (20261225000000_seller_price_lists.sql): seller-private rates for
 * named customers, customer groups (customers.tags) or everyone, with quantity slabs.
 *
 * Reads are owner-only under RLS and also filtered by seller here. Every write goes
 * through the SECURITY DEFINER commands, which validate the whole list first and
 * replace lines and members in one transaction.
 */
import { createClient } from '@/lib/supabase';
import { newRequestId } from '@/lib/services/erp-rpc';
import { commandError } from '@/lib/repositories/erp-modules';
import { fetchAllRows } from '@/lib/utils/fetch-all';
import type { PriceCandidate } from '@/lib/services/price-lists/resolve';

const db = () => createClient() as any;

export type PriceListStatus = 'draft' | 'active' | 'archived';
export type PriceListAudience = 'everyone' | 'customers';

export interface PriceListSummary {
  id: string;
  name: string;
  description: string | null;
  audience: PriceListAudience;
  status: PriceListStatus;
  valid_from: string | null;
  valid_to: string | null;
  published_at: string | null;
  updated_at: string;
  item_count: number;
  member_count: number;
}

export interface PriceListItemInput {
  product_id: string;
  price: number;
  min_quantity?: number;
}

export type PriceListMemberInput = { customer_id: string } | { tag: string };

export interface PriceListDetail extends PriceListSummary {
  items: { id: string; product_id: string; min_quantity: number; price: number; sort_order: number }[];
  members: { id: string; customer_id: string | null; customer_tag: string | null }[];
}

export async function listPriceLists(sellerId: string): Promise<PriceListSummary[]> {
  const { data, error } = await db()
    .from('seller_price_lists')
    .select('id, name, description, audience, status, valid_from, valid_to, published_at, updated_at, items:seller_price_list_items(count), members:seller_price_list_members(count)')
    .eq('seller_id', sellerId)
    .order('status', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw commandError(error);
  return (data || []).map((r: any) => ({
    ...r,
    item_count: Number(r.items?.[0]?.count ?? 0),
    member_count: Number(r.members?.[0]?.count ?? 0),
  }));
}

export async function getPriceList(sellerId: string, id: string): Promise<PriceListDetail | null> {
  const { data, error } = await db()
    .from('seller_price_lists')
    .select('id, name, description, audience, status, valid_from, valid_to, published_at, updated_at')
    .eq('seller_id', sellerId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw commandError(error);
  if (!data) return null;
  const items = await fetchAllRows<any>(() => db()
    .from('seller_price_list_items')
    .select('id, product_id, min_quantity, price, sort_order')
    .eq('seller_id', sellerId)
    .eq('price_list_id', id)
    .order('sort_order')
    .order('id'));
  const { data: members, error: mErr } = await db()
    .from('seller_price_list_members')
    .select('id, customer_id, customer_tag')
    .eq('seller_id', sellerId)
    .eq('price_list_id', id);
  if (mErr) throw commandError(mErr);
  return {
    ...data,
    item_count: items.length,
    member_count: (members || []).length,
    items: items.map((i: any) => ({ ...i, min_quantity: Number(i.min_quantity), price: Number(i.price) })),
    members: members || [],
  };
}

export async function savePriceList(input: {
  sellerId: string;
  priceListId?: string | null;
  name: string;
  description?: string | null;
  audience: PriceListAudience;
  validFrom?: string | null;
  validTo?: string | null;
  items: PriceListItemInput[];
  members: PriceListMemberInput[];
  requestId?: string;
}): Promise<{ price_list_id: string; status: PriceListStatus }> {
  const { data, error } = await db().rpc('erp_save_price_list', {
    p_seller_id: input.sellerId,
    p_name: input.name,
    p_items: input.items,
    p_members: input.audience === 'everyone' ? [] : input.members,
    p_price_list_id: input.priceListId ?? null,
    p_audience: input.audience,
    p_description: input.description ?? null,
    p_valid_from: input.validFrom || null,
    p_valid_to: input.validTo || null,
    p_request_id: input.requestId ?? newRequestId(),
  });
  if (error) throw commandError(error);
  return data;
}

export async function setPriceListStatus(sellerId: string, id: string, status: PriceListStatus) {
  const { data, error } = await db().rpc('erp_set_price_list_status', {
    p_seller_id: sellerId, p_price_list_id: id, p_status: status,
  });
  if (error) throw commandError(error);
  return data;
}

export async function deletePriceList(sellerId: string, id: string) {
  const { error } = await db().rpc('erp_delete_price_list', { p_seller_id: sellerId, p_price_list_id: id });
  if (error) throw commandError(error);
}

/**
 * Every price-list line that could apply to this customer (null = walk-in / no
 * customer: lists for everyone only). Pick per line with pickPrice().
 */
export async function fetchCustomerPrices(
  sellerId: string,
  customerId: string | null,
  productIds?: string[] | null
): Promise<PriceCandidate[]> {
  const args = {
    p_seller_id: sellerId,
    p_customer_id: customerId,
    p_product_ids: productIds && productIds.length ? productIds : null,
  };
  try {
    // A set-returning RPC is capped at 1,000 rows per response like any read: page it.
    return await fetchAllRows<PriceCandidate>(() => db().rpc('erp_customer_prices', args)
      .order('product_id').order('rank').order('min_quantity').order('price_list_id'));
  } catch (error) {
    throw commandError(error);
  }
}

/** Distinct customer groups (customers.tags) used by this seller. */
export async function listCustomerGroups(sellerId: string): Promise<string[]> {
  const rows = await fetchAllRows<any>(() => db()
    .from('customers').select('id, tags').eq('seller_id', sellerId).not('tags', 'is', null).order('id'));
  const seen = new Map<string, string>();
  for (const r of rows) for (const t of r.tags || []) {
    const v = String(t).trim();
    if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

/** Set a customer's groups (customers.tags), trimmed and without case duplicates. */
export async function setCustomerGroups(sellerId: string, customerId: string, groups: string[]) {
  const seen = new Map<string, string>();
  for (const g of groups) {
    const v = g.trim().slice(0, 60);
    if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
  }
  const tags = Array.from(seen.values());
  const { error } = await db().from('customers')
    .update({ tags: tags.length ? tags : null })
    .eq('seller_id', sellerId).eq('id', customerId);
  if (error) throw commandError(error);
  return tags;
}
