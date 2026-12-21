'use client';
/**
 * The marketplace's canonical product categories (`categories.is_active = true`).
 *
 * The retailer app filters products by the free-text `products.category`, matched
 * against these names (Dukaaon: 20260827000000_seed_canonical_taxonomy.sql). A product
 * saved with any other name, e.g. the console's old hardcoded "Grains & Cereals", lands
 * in no category and retailers cannot browse to it. Always pick from this list and
 * save both `category` and `category_id`.
 */
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';

export interface ProductCategory {
  id: string;
  name: string;
}

export function useProductCategories() {
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error: loadError } = await createClient()
        .from('categories')
        .select('id, name')
        .eq('is_active', true)
        .is('parent_id', null)
        .order('display_order', { ascending: true });
      if (cancelled) return;
      if (loadError) {
        console.error('Could not load categories:', loadError.message);
        setError('Could not load categories. Refresh to try again.');
      } else {
        setCategories((data || []) as ProductCategory[]);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { categories, loading, error };
}
