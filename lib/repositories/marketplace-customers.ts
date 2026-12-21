/**
 * One customer list for both channels.
 *
 * ERP customers live in `customers` (seller-scoped). Buyers who order through the
 * DukaaOn retailer app are `profiles` rows referenced by `orders.user_id`. This links
 * each marketplace buyer to a `customers` row (customer_type 'retailer',
 * retailer_profile_id = buyer), so the same shop shows up once in ERP Customers, can be
 * invoiced, and gets credit/ledger history, whether the sale came from the app, POS or
 * a manual invoice. Sellers who never use the marketplace simply have only 'manual'
 * customers.
 *
 * Matching order: an existing row with this retailer_profile_id, else an existing row
 * with the same phone (erp_upsert_customer normalises phones), else a new row. A
 * match by phone is linked rather than duplicated, so a shop the seller already added
 * by hand keeps its history.
 */
import { buyerAddress, buyerDisplayName, buyerIdOf, buyerOwnerName, fetchBuyerProfiles } from './order-buyers';

type Client = { from: (t: string) => any; rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };

export interface LinkResult {
  /** buyer profile id -> customers.id */
  customerIdByBuyer: Map<string, string>;
  created: number;
  linked: number;
}

/**
 * Ensure every given buyer profile has a linked customers row. Never throws for a
 * single buyer; failures are logged and that buyer is left unlinked.
 */
export async function linkMarketplaceBuyers(
  supabase: Client,
  sellerId: string,
  buyerIds: string[]
): Promise<LinkResult> {
  const result: LinkResult = { customerIdByBuyer: new Map(), created: 0, linked: 0 };
  const ids = Array.from(new Set(buyerIds.filter(Boolean)));
  if (ids.length === 0) return result;

  const { data: existing, error } = await supabase
    .from('customers')
    .select('id, retailer_profile_id')
    .eq('seller_id', sellerId)
    .in('retailer_profile_id', ids);
  if (error) {
    console.error('[marketplace-customers] could not read customers:', error.message);
    return result;
  }
  for (const row of existing || []) {
    if (row.retailer_profile_id) result.customerIdByBuyer.set(row.retailer_profile_id, row.id);
  }

  const missing = ids.filter((id) => !result.customerIdByBuyer.has(id));
  if (missing.length === 0) return result;

  const profiles = await fetchBuyerProfiles(
    supabase,
    missing.map((id) => ({ user_id: id }))
  );

  for (const buyerId of missing) {
    const profile = profiles.get(buyerId);
    if (!profile) continue;
    try {
      // Upsert by phone: returns the existing row when the seller already has this
      // shop as a manual customer, otherwise creates one.
      const { data, error: upsertError } = await supabase.rpc('erp_upsert_customer', {
        p_seller_id: sellerId,
        // erp_upsert_customer wants a client-generated id; it returns the existing row's
        // id instead when the phone already belongs to one of this seller's customers.
        p_customer_id: crypto.randomUUID(),
        p_business_name: buyerDisplayName(profile),
        p_phone_number: profile.phone_number || null,
        p_owner_name: buyerOwnerName(profile),
        // No address here: on a phone match the RPC would overwrite the seller's own.
        p_address: null,
        p_customer_type: 'retailer',
        p_request_id: `link-buyer:${sellerId}:${buyerId}`,
      });
      if (upsertError) throw upsertError;
      const customerId: string | undefined = (data as any)?.customer_id;
      if (!customerId) continue;
      const matchedExisting = (data as any)?.resolved_by_phone === true;
      const address = buyerAddress(profile);
      const { error: linkError } = await supabase
        .from('customers')
        .update({
          retailer_profile_id: buyerId,
          customer_type: 'retailer',
          ...(!matchedExisting && address ? { address: { street: address }, location_address: profile.location_address ?? null } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', customerId)
        .eq('seller_id', sellerId);
      if (linkError) throw linkError;
      result.customerIdByBuyer.set(buyerId, customerId);
      if (matchedExisting) result.linked++;
      else result.created++;
    } catch (e: any) {
      console.error('[marketplace-customers] could not link buyer:', e?.message || e);
    }
  }
  return result;
}

/** Link every buyer who has ever ordered from this seller on the marketplace. */
export async function syncMarketplaceCustomers(supabase: Client, sellerId: string): Promise<LinkResult> {
  const { data: orders, error } = await supabase
    .from('orders')
    .select('user_id, retailer_id')
    .eq('seller_id', sellerId);
  if (error) {
    console.error('[marketplace-customers] could not read orders:', error.message);
    return { customerIdByBuyer: new Map(), created: 0, linked: 0 };
  }
  const buyerIds = (orders || []).map((o: any) => buyerIdOf(o)).filter(Boolean) as string[];
  return linkMarketplaceBuyers(supabase, sellerId, buyerIds);
}
