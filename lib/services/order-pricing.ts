// @ts-nocheck
/**
 * Order Pricing Service
 * 
 * Automatically applies rate contracts and schemes when orders are placed.
 * Checks for active rate contracts and applicable schemes for customers.
 * 
 * @module services/order-pricing
 */

import { supabase } from '@/lib/supabase';
import { BaseService } from './base';
import { rateContractService } from './rate-contract';
import { SchemeEngine } from './scheme-engine';
import { escapeOrValue } from '@/lib/utils/postgrest';

export interface OrderLineItem {
  product_id: string;
  quantity: number;
  rate?: number;
  discount_percentage?: number;
  discount_amount?: number;
  tax_rate?: number;
  amount?: number;
}

export interface PricingResult {
  line_items: Array<OrderLineItem & {
    original_rate?: number;
    contract_rate?: number;
    scheme_discount?: number;
    final_rate: number;
    final_amount: number;
    pricing_source: 'contract' | 'scheme' | 'default' | 'manual';
  }>;
  subtotal: number;
  total_discount: number;
  tax_amount: number;
  total_amount: number;
  applied_contract?: {
    id: string;
    contract_number: string;
  };
  applied_schemes?: Array<{
    id: string;
    name: string;
    discount_amount: number;
  }>;
}

export interface ApplyPricingInput {
  customer_id: string;
  line_items: OrderLineItem[];
  order_date?: string;
}

export class OrderPricingService extends BaseService {
  /**
   * Apply automatic pricing (rate contracts + schemes) to order
   */
  async applyAutomaticPricing(input: ApplyPricingInput): Promise<PricingResult> {
    try {
      const orderDate = input.order_date || new Date().toISOString().split('T')[0];
      
      // Step 1: Check for active rate contract
      const activeContract = await rateContractService.getActiveContract(
        input.customer_id,
        orderDate
      );

      // Step 2: Get default product prices
      const productIds = input.line_items.map(item => item.product_id);
      const { data: products, error: productsError } = await supabase
        .from('products')
        .select('id, selling_price')
        .in('id', productIds);

      if (productsError) throw this.handleError(productsError);

      const productPriceMap = new Map(
        products?.map(p => [p.id, p.selling_price]) || []
      );

      // Step 3: Apply contract rates or default prices
      const pricedItems = await Promise.all(
        input.line_items.map(async (item) => {
          let finalRate = item.rate; // Use manual rate if provided
          let pricingSource: 'contract' | 'scheme' | 'default' | 'manual' = 'manual';
          let contractRate: number | undefined;
          let originalRate: number | undefined;

          if (!finalRate) {
            // Try to get contract rate
            if (activeContract) {
              contractRate = await rateContractService.getContractRate(
                activeContract.id,
                item.product_id,
                item.quantity
              );
            }

            if (contractRate) {
              finalRate = contractRate;
              pricingSource = 'contract';
            } else {
              // Fall back to default product price
              finalRate = productPriceMap.get(item.product_id) || 0;
              pricingSource = 'default';
            }

            originalRate = productPriceMap.get(item.product_id);
          }

          const amount = finalRate * item.quantity;

          return {
            ...item,
            original_rate: originalRate,
            contract_rate: contractRate,
            final_rate: finalRate,
            rate: finalRate,
            amount,
            final_amount: amount,
            pricing_source: pricingSource,
          };
        })
      );

      // Step 4: Apply schemes
      // applySchemes is a static method on SchemeEngine; there is no instance
      // singleton exported from './scheme-engine'.
      const schemeResult = await SchemeEngine.applySchemes({
        customer_id: input.customer_id,
        line_items: pricedItems.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity,
          rate: item.final_rate,
          amount: item.final_amount,
        })),
      });

      // Step 5: Merge scheme discounts with priced items
      const finalItems = pricedItems.map((item, index) => {
        const schemeItem = schemeResult.line_items[index];
        const schemeDiscount = schemeItem.discount_amount || 0;
        const finalAmount = item.final_amount - schemeDiscount;

        return {
          ...item,
          scheme_discount: schemeDiscount,
          discount_amount: schemeDiscount,
          final_amount: finalAmount,
          amount: finalAmount,
          pricing_source: schemeDiscount > 0 ? 'scheme' as const : item.pricing_source,
        };
      });

      // Step 6: Calculate totals
      const subtotal = finalItems.reduce((sum, item) => sum + (item.final_rate * item.quantity), 0);
      const totalDiscount = finalItems.reduce((sum, item) => sum + (item.scheme_discount || 0), 0);
      const taxAmount = finalItems.reduce((sum, item) => {
        const taxRate = item.tax_rate || 0;
        return sum + (item.final_amount * taxRate / 100);
      }, 0);
      const totalAmount = finalItems.reduce((sum, item) => sum + item.final_amount, 0) + taxAmount;

      return {
        line_items: finalItems,
        subtotal,
        total_discount: totalDiscount,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        applied_contract: activeContract ? {
          id: activeContract.id,
          contract_number: activeContract.contract_number,
        } : undefined,
        applied_schemes: schemeResult.applied_schemes,
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get applicable rate for a customer and product
   */
  async getApplicableRate(
    customerId: string,
    productId: string,
    quantity: number = 1,
    orderDate?: string
  ): Promise<{
    rate: number;
    source: 'contract' | 'default';
    contract?: {
      id: string;
      contract_number: string;
    };
  }> {
    try {
      const date = orderDate || new Date().toISOString().split('T')[0];

      // Check for active contract
      const activeContract = await rateContractService.getActiveContract(customerId, date);

      if (activeContract) {
        const contractRate = await rateContractService.getContractRate(
          activeContract.id,
          productId,
          quantity
        );

        if (contractRate) {
          return {
            rate: contractRate,
            source: 'contract',
            contract: {
              id: activeContract.id,
              contract_number: activeContract.contract_number,
            },
          };
        }
      }

      // Fall back to default product price
      const { data: product, error } = await supabase
        .from('products')
        .select('selling_price')
        .eq('id', productId)
        .single();

      if (error) throw this.handleError(error);

      return {
        rate: product.selling_price || 0,
        source: 'default',
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Validate order against rate contract terms
   */
  async validateOrderAgainstContract(
    customerId: string,
    lineItems: OrderLineItem[],
    orderDate?: string
  ): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    try {
      const errors: string[] = [];
      const warnings: string[] = [];

      const date = orderDate || new Date().toISOString().split('T')[0];
      const activeContract = await rateContractService.getActiveContract(customerId, date);

      if (!activeContract) {
        warnings.push('No active rate contract found for this customer');
        return { valid: true, errors, warnings };
      }

      // Check minimum order quantity
      if (activeContract.minimum_order_quantity) {
        const totalQuantity = lineItems.reduce((sum, item) => sum + item.quantity, 0);
        if (totalQuantity < activeContract.minimum_order_quantity) {
          errors.push(
            `Order quantity (${totalQuantity}) is below minimum required (${activeContract.minimum_order_quantity})`
          );
        }
      }

      // Check minimum order value
      if (activeContract.minimum_order_value) {
        const totalValue = lineItems.reduce((sum, item) => {
          const rate = item.rate || 0;
          return sum + (rate * item.quantity);
        }, 0);

        if (totalValue < activeContract.minimum_order_value) {
          errors.push(
            `Order value (${totalValue}) is below minimum required (${activeContract.minimum_order_value})`
          );
        }
      }

      // Check if products are in contract
      const contractProductIds = new Set(
        activeContract.items?.map(item => item.product_id) || []
      );

      lineItems.forEach(item => {
        if (!contractProductIds.has(item.product_id)) {
          warnings.push(
            `Product ${item.product_id} is not included in the rate contract`
          );
        }
      });

      return {
        valid: errors.length === 0,
        errors,
        warnings,
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Get pricing summary for customer
   */
  async getPricingSummary(customerId: string): Promise<{
    has_active_contract: boolean;
    contract?: {
      id: string;
      contract_number: string;
      valid_from: string;
      valid_to: string;
      payment_terms?: number;
    };
    active_schemes: Array<{
      id: string;
      name: string;
      type: string;
      end_date: string;
    }>;
  }> {
    try {
      const activeContract = await rateContractService.getActiveContract(customerId);

      // Get active schemes for customer
      const { data: schemes, error: schemesError } = await supabase
        .from('schemes')
        .select('id, name, type, end_date')
        .eq('is_active', true)
        .gte('end_date', new Date().toISOString().split('T')[0])
        .or(`applicable_customers.cs.{${escapeOrValue(customerId)}},applicable_customers.is.null`);

      if (schemesError) throw this.handleError(schemesError);

      return {
        has_active_contract: !!activeContract,
        contract: activeContract ? {
          id: activeContract.id,
          contract_number: activeContract.contract_number,
          valid_from: activeContract.valid_from,
          valid_to: activeContract.valid_to,
          payment_terms: activeContract.payment_terms,
        } : undefined,
        active_schemes: schemes || [],
      };
    } catch (error) {
      throw this.handleError(error);
    }
  }
}

export const orderPricingService = new OrderPricingService();
