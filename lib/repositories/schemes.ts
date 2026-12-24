/**
 * Trade schemes (20261225000001_trade_schemes.sql): free goods and discount offers on
 * the seller's bills. Reads are owner-only under RLS and filtered by seller here; every
 * write goes through the SECURITY DEFINER commands.
 */
import { createClient } from '@/lib/supabase';
import { newRequestId } from '@/lib/services/erp-rpc';
import { commandError } from '@/lib/repositories/erp-modules';
import type { SchemeDef } from '@/lib/services/schemes/evaluate';

const db = () => createClient() as any;

export type SchemeStatus = 'draft' | 'active' | 'paused' | 'archived';
export type SchemeKind = 'free_goods' | 'discount';

export interface SchemeRow {
  id: string;
  name: string;
  description: string | null;
  kind: SchemeKind;
  status: SchemeStatus;
  audience: 'everyone' | 'customers';
  valid_from: string | null;
  valid_to: string | null;
  buy_quantity: number | null;
  free_quantity: number | null;
  reward_product_id: string | null;
  min_amount: number | null;
  discount_percent: number | null;
  max_redemptions: number | null;
  sponsor_supplier_id: string | null;
  sponsor_value: number | null;
  updated_at: string;
  products?: { product_id: string }[];
  members?: { customer_id: string | null; customer_tag: string | null }[];
}

export interface SchemeUsage {
  scheme_id: string;
  bills: number;
  paid_units: number;
  paid_value: number;
  free_units: number;
  free_goods_cost: number;
  discount_given: number;
  supplier_share: number;
}

const COLUMNS = 'id, name, description, kind, status, audience, valid_from, valid_to, buy_quantity, free_quantity, reward_product_id, min_amount, discount_percent, max_redemptions, sponsor_supplier_id, sponsor_value, updated_at';

export async function listSchemes(sellerId: string): Promise<SchemeRow[]> {
  const { data, error } = await db()
    .from('seller_schemes')
    .select(`${COLUMNS}, products:seller_scheme_products(product_id)`)
    .eq('seller_id', sellerId)
    .order('status')
    .order('name');
  if (error) throw commandError(error);
  return (data || []) as SchemeRow[];
}

export async function getScheme(sellerId: string, id: string): Promise<SchemeRow | null> {
  const { data, error } = await db()
    .from('seller_schemes')
    .select(`${COLUMNS}, products:seller_scheme_products(product_id), members:seller_scheme_members(customer_id, customer_tag)`)
    .eq('seller_id', sellerId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw commandError(error);
  return data as SchemeRow | null;
}

export async function saveScheme(input: {
  sellerId: string;
  schemeId?: string | null;
  fields: Record<string, unknown>;
  productIds: string[];
  members: ({ customer_id: string } | { tag: string })[];
  requestId?: string;
}): Promise<{ scheme_id: string; status: SchemeStatus }> {
  const { data, error } = await db().rpc('erp_save_scheme', {
    p_seller_id: input.sellerId,
    p_fields: input.fields,
    p_product_ids: input.productIds,
    p_members: input.fields.audience === 'everyone' ? [] : input.members,
    p_scheme_id: input.schemeId ?? null,
    p_request_id: input.requestId ?? newRequestId('save_scheme'),
  });
  if (error) throw commandError(error);
  return data;
}

export async function setSchemeStatus(sellerId: string, id: string, status: SchemeStatus) {
  const { data, error } = await db().rpc('erp_set_scheme_status', { p_seller_id: sellerId, p_scheme_id: id, p_status: status });
  if (error) throw commandError(error);
  return data;
}

export async function deleteScheme(sellerId: string, id: string) {
  const { error } = await db().rpc('erp_delete_scheme', { p_seller_id: sellerId, p_scheme_id: id });
  if (error) throw commandError(error);
}

export async function fetchSchemeUsage(sellerId: string): Promise<Map<string, SchemeUsage>> {
  const { data, error } = await db().rpc('erp_scheme_usage', { p_seller_id: sellerId });
  if (error) throw commandError(error);
  return new Map(((data || []) as any[]).map((u) => [u.scheme_id, {
    scheme_id: u.scheme_id, bills: Number(u.bills) || 0, paid_units: Number(u.paid_units) || 0,
    paid_value: Number(u.paid_value) || 0, free_units: Number(u.free_units) || 0,
    free_goods_cost: Number(u.free_goods_cost) || 0, discount_given: Number(u.discount_given) || 0,
    supplier_share: Number(u.supplier_share) || 0,
  }]));
}

/** Offers this customer (null = walk-in) can get today. */
export async function fetchCustomerSchemes(sellerId: string, customerId: string | null): Promise<SchemeDef[]> {
  const { data, error } = await db().rpc('erp_customer_schemes', { p_seller_id: sellerId, p_customer_id: customerId });
  if (error) throw commandError(error);
  return (data || []) as SchemeDef[];
}
