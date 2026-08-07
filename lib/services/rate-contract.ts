// @ts-nocheck
/**
 * Rate Contract Service
 * 
 * Manages party-wise rate contracts for wholesalers and distributors.
 * Supports validity periods, minimum order quantities, and payment terms.
 * 
 * @module services/rate-contract
 */

import { supabase } from '@/lib/supabase';
import { BaseService } from './base';

export interface RateContract {
  id: string;
  contract_number: string;
  customer_id: string;
  valid_from: string;
  valid_to: string;
  minimum_order_quantity?: number;
  minimum_order_value?: number;
  payment_terms?: number;
  payment_terms_description?: string;
  credit_limit?: number;
  status: 'draft' | 'active' | 'expired' | 'cancelled';
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
  company_id: string;
}

export interface RateContractItem {
  id: string;
  rate_contract_id: string;
  product_id: string;
  rate: number;
  minimum_quantity?: number;
  maximum_quantity?: number;
  discount_percentage?: number;
  created_at: string;
  updated_at: string;
}

export interface CreateRateContractInput {
  customer_id: string;
  valid_from: string;
  valid_to: string;
  minimum_order_quantity?: number;
  minimum_order_value?: number;
  payment_terms?: number;
  payment_terms_description?: string;
  credit_limit?: number;
  status?: 'draft' | 'active';
  notes?: string;
  items: Array<{
    product_id: string;
    rate: number;
    minimum_quantity?: number;
    maximum_quantity?: number;
    discount_percentage?: number;
  }>;
}

export interface UpdateRateContractInput {
  valid_from?: string;
  valid_to?: string;
  minimum_order_quantity?: number;
  minimum_order_value?: number;
  payment_terms?: number;
  payment_terms_description?: string;
  credit_limit?: number;
  status?: 'draft' | 'active' | 'expired' | 'cancelled';
  notes?: string;
}

export interface RateContractWithDetails extends RateContract {
  customer?: {
    id: string;
    name: string;
    email?: string;
    phone?: string;
  };
  items?: Array<RateContractItem & {
    product?: {
      id: string;
      name: string;
      sku?: string;
    };
  }>;
}

export class RateContractService extends BaseService {
  /**
   * Generate next contract number
   */
  private async generateContractNumber(): Promise<string> {
    const { data, error } = await supabase
      .from('rate_contracts')
      .select('contract_number')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw this.handleError(error);
    }

    if (!data) {
      return 'RC-0001';
    }

    const lastNumber = parseInt(data.contract_number.split('-')[1] || '0');
    return `RC-${String(lastNumber + 1).padStart(4, '0')}`;
  }

  /**
   * Create a new rate contract
   */
  async createRateContract(input: CreateRateContractInput): Promise<RateContract> {
    try {
      const contractNumber = await this.generateContractNumber();

      // Create contract
      const { data: contract, error: contractError } = await supabase
        .from('rate_contracts')
        .insert({
          contract_number: contractNumber,
          customer_id: input.customer_id,
          valid_from: input.valid_from,
          valid_to: input.valid_to,
          minimum_order_quantity: input.minimum_order_quantity,
          minimum_order_value: input.minimum_order_value,
          payment_terms: input.payment_terms,
          payment_terms_description: input.payment_terms_description,
          credit_limit: input.credit_limit,
          status: input.status || 'draft',
          notes: input.notes,
        })
        .select()
        .single();

      if (contractError) throw this.handleError(contractError);

      // Create contract items
      if (input.items && input.items.length > 0) {
        const items = input.items.map(item => ({
          rate_contract_id: contract.id,
          product_id: item.product_id,
          rate: item.rate,
          minimum_quantity: item.minimum_quantity,
          maximum_quantity: item.maximum_quantity,
          discount_percentage: item.discount_percentage,
        }));

        const { error: itemsError } = await supabase
          .from('rate_contract_items')
          .insert(items);

        if (itemsError) throw this.handleError(itemsError);
      }

      return contract;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get rate contract by ID with details
   */
  async getRateContract(id: string): Promise<RateContractWithDetails | null> {
    try {
      const { data: contract, error: contractError } = await supabase
        .from('rate_contracts')
        .select(`
          *,
          customer:customers(id, name, email, phone)
        `)
        .eq('id', id)
        .single();

      if (contractError) {
        if (contractError.code === 'PGRST116') return null;
        throw this.handleError(contractError);
      }

      // Get contract items
      const { data: items, error: itemsError } = await supabase
        .from('rate_contract_items')
        .select(`
          *,
          product:products(id, name, sku)
        `)
        .eq('rate_contract_id', id);

      if (itemsError) throw this.handleError(itemsError);

      return {
        ...contract,
        items: items || [],
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get all rate contracts with filters
   */
  async getRateContracts(filters?: {
    customer_id?: string;
    status?: string;
    valid_on?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: RateContractWithDetails[]; total: number }> {
    try {
      let query = supabase
        .from('rate_contracts')
        .select(`
          *,
          customer:customers(id, name, email, phone)
        `, { count: 'exact' });

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.valid_on) {
        query = query
          .lte('valid_from', filters.valid_on)
          .gte('valid_to', filters.valid_on);
      }

      const page = filters?.page || 1;
      const limit = filters?.limit || 50;
      const from = (page - 1) * limit;
      const to = from + limit - 1;

      query = query
        .order('created_at', { ascending: false })
        .range(from, to);

      const { data, error, count } = await query;

      if (error) throw this.handleError(error);

      return {
        data: data || [],
        total: count || 0,
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Update rate contract
   */
  async updateRateContract(
    id: string,
    input: UpdateRateContractInput
  ): Promise<RateContract> {
    try {
      const { data, error } = await supabase
        .from('rate_contracts')
        .update(input)
        .eq('id', id)
        .select()
        .single();

      if (error) throw this.handleError(error);

      return data;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Add items to rate contract
   */
  async addContractItems(
    contractId: string,
    items: Array<{
      product_id: string;
      rate: number;
      minimum_quantity?: number;
      maximum_quantity?: number;
      discount_percentage?: number;
    }>
  ): Promise<RateContractItem[]> {
    try {
      const itemsToInsert = items.map(item => ({
        rate_contract_id: contractId,
        product_id: item.product_id,
        rate: item.rate,
        minimum_quantity: item.minimum_quantity,
        maximum_quantity: item.maximum_quantity,
        discount_percentage: item.discount_percentage,
      }));

      const { data, error } = await supabase
        .from('rate_contract_items')
        .insert(itemsToInsert)
        .select();

      if (error) throw this.handleError(error);

      return data;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Update contract item
   */
  async updateContractItem(
    itemId: string,
    updates: {
      rate?: number;
      minimum_quantity?: number;
      maximum_quantity?: number;
      discount_percentage?: number;
    }
  ): Promise<RateContractItem> {
    try {
      const { data, error } = await supabase
        .from('rate_contract_items')
        .update(updates)
        .eq('id', itemId)
        .select()
        .single();

      if (error) throw this.handleError(error);

      return data;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Delete contract item
   */
  async deleteContractItem(itemId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('rate_contract_items')
        .delete()
        .eq('id', itemId);

      if (error) throw this.handleError(error);
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get active rate contract for customer
   */
  async getActiveContract(
    customerId: string,
    checkDate?: string
  ): Promise<RateContractWithDetails | null> {
    try {
      const date = checkDate || new Date().toISOString().split('T')[0];

      const { data: contract, error: contractError } = await supabase
        .from('rate_contracts')
        .select(`
          *,
          customer:customers(id, name, email, phone)
        `)
        .eq('customer_id', customerId)
        .eq('status', 'active')
        .lte('valid_from', date)
        .gte('valid_to', date)
        .order('valid_from', { ascending: false })
        .limit(1)
        .single();

      if (contractError) {
        if (contractError.code === 'PGRST116') return null;
        throw this.handleError(contractError);
      }

      // Get contract items
      const { data: items, error: itemsError } = await supabase
        .from('rate_contract_items')
        .select(`
          *,
          product:products(id, name, sku)
        `)
        .eq('rate_contract_id', contract.id);

      if (itemsError) throw this.handleError(itemsError);

      return {
        ...contract,
        items: items || [],
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get contract rate for a product
   */
  async getContractRate(
    contractId: string,
    productId: string,
    quantity: number = 1
  ): Promise<number | null> {
    try {
      const { data, error } = await supabase
        .from('rate_contract_items')
        .select('rate')
        .eq('rate_contract_id', contractId)
        .eq('product_id', productId)
        .or(`minimum_quantity.is.null,minimum_quantity.lte.${quantity}`)
        .or(`maximum_quantity.is.null,maximum_quantity.gte.${quantity}`)
        .order('rate', { ascending: true })
        .limit(1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw this.handleError(error);
      }

      return data.rate;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Activate rate contract
   */
  async activateContract(id: string): Promise<RateContract> {
    try {
      return await this.updateRateContract(id, { status: 'active' });
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Cancel rate contract
   */
  async cancelContract(id: string): Promise<RateContract> {
    try {
      return await this.updateRateContract(id, { status: 'cancelled' });
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Check if contract is valid
   */
  async isContractValid(
    contractId: string,
    checkDate?: string
  ): Promise<boolean> {
    try {
      const date = checkDate || new Date().toISOString().split('T')[0];

      const { data, error } = await supabase
        .from('rate_contracts')
        .select('id')
        .eq('id', contractId)
        .eq('status', 'active')
        .lte('valid_from', date)
        .gte('valid_to', date)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return false;
        throw this.handleError(error);
      }

      return !!data;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get expiring contracts (within specified days)
   */
  async getExpiringContracts(days: number = 30): Promise<RateContractWithDetails[]> {
    try {
      const today = new Date();
      const futureDate = new Date();
      futureDate.setDate(today.getDate() + days);

      const { data, error } = await supabase
        .from('rate_contracts')
        .select(`
          *,
          customer:customers(id, name, email, phone)
        `)
        .eq('status', 'active')
        .gte('valid_to', today.toISOString().split('T')[0])
        .lte('valid_to', futureDate.toISOString().split('T')[0])
        .order('valid_to', { ascending: true });

      if (error) throw this.handleError(error);

      return data || [];
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Delete rate contract
   */
  async deleteRateContract(id: string): Promise<void> {
    try {
      // Delete contract items first (cascade should handle this, but being explicit)
      await supabase
        .from('rate_contract_items')
        .delete()
        .eq('rate_contract_id', id);

      // Delete contract
      const { error } = await supabase
        .from('rate_contracts')
        .delete()
        .eq('id', id);

      if (error) throw this.handleError(error);
    } catch (error) {
      throw this.handleError(error);
    }
  }
}

export const rateContractService = new RateContractService();
