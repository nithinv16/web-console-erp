/**
 * Buyer lookup for marketplace `orders`.
 *
 * The buyer of an order is `orders.user_id` on almost every row; `retailer_id` is only
 * populated on a few legacy rows. There is no foreign key from either column to
 * `profiles`, so PostgREST cannot embed the buyer (`retailer:retailer_id(...)` fails the
 * whole query), and the columns those embeds asked for (business_name, owner_name,
 * contact_phone, address) do not exist on `profiles` anyway.
 *
 * Instead: fetch orders plainly, collect the distinct buyer ids, read the buyers'
 * `profiles` rows in one `.in()` query, and join in memory.
 */

/** Columns that exist on the shared `profiles` table and describe a buyer. */
export const BUYER_PROFILE_COLUMNS = 'id, phone_number, business_details, location_address';

export interface BuyerProfile {
  id: string;
  phone_number?: string | null;
  business_details?: Record<string, any> | null;
  location_address?: string | null;
}

/** COALESCE(user_id, retailer_id). */
export function buyerIdOf(order: { user_id?: string | null; retailer_id?: string | null } | null | undefined): string | null {
  return order?.user_id || order?.retailer_id || null;
}

/** Shop name, else owner name, else phone. */
export function buyerDisplayName(profile: BuyerProfile | null | undefined): string {
  const bd = (profile?.business_details ?? {}) as Record<string, any>;
  return bd.shopName || bd.ownerName || profile?.phone_number || 'Unknown customer';
}

export function buyerOwnerName(profile: BuyerProfile | null | undefined): string | null {
  const bd = (profile?.business_details ?? {}) as Record<string, any>;
  return bd.ownerName || null;
}

export function buyerAddress(profile: BuyerProfile | null | undefined): string | null {
  const bd = (profile?.business_details ?? {}) as Record<string, any>;
  if (profile?.location_address) return profile.location_address;
  if (typeof bd.address === 'string') return bd.address;
  if (bd.address && typeof bd.address === 'object') {
    const a = bd.address;
    return [a.street, a.city, a.state, a.pincode].filter(Boolean).join(', ') || null;
  }
  return null;
}

/**
 * Fetch buyer profiles for a set of orders. Never throws: a failed lookup leaves names
 * blank rather than hiding the orders.
 */
export async function fetchBuyerProfiles(
  supabase: any,
  orders: Array<{ user_id?: string | null; retailer_id?: string | null }>
): Promise<Map<string, BuyerProfile>> {
  const ids = Array.from(
    new Set(orders.map((o) => buyerIdOf(o)).filter((id): id is string => Boolean(id)))
  );
  const byId = new Map<string, BuyerProfile>();
  if (ids.length === 0) return byId;

  // PostgREST puts .in() values in the URL; chunk to stay well under URL limits.
  const CHUNK = 150;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await supabase
      .from('profiles')
      .select(BUYER_PROFILE_COLUMNS)
      .in('id', ids.slice(i, i + CHUNK));
    if (error) {
      console.error('[orders] Could not load buyer profiles:', error.message);
      continue;
    }
    for (const row of data || []) byId.set(row.id, row as BuyerProfile);
  }
  return byId;
}

/** Line items of a marketplace order (`orders.items` jsonb), tolerant of key variants. */
export function orderLineItems(order: any): Array<{ name: string; quantity: number; price: number | null }> {
  const raw = Array.isArray(order?.items)
    ? order.items
    : Array.isArray(order?.order_items)
      ? order.order_items
      : [];
  return raw.map((item: any) => ({
    name: String(item?.name ?? item?.product_name ?? item?.productName ?? item?.title ?? 'Item'),
    quantity: Number(item?.quantity ?? item?.qty ?? 0) || 0,
    price:
      item?.price != null ? Number(item.price) : item?.unit_price != null ? Number(item.unit_price) : null,
  }));
}

/** Digits for tel: / wa.me links; Indian 10-digit numbers get the 91 country code. */
export function phoneDigitsForLink(phone: string | null | undefined): string | null {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}
