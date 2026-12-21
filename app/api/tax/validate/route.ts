/**
 * Tax Validation API
 * 
 * POST /api/tax/validate - Validate tax calculations for an invoice
 * 
 * Requirements: 3.2, 3.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxCalculationEngine } from '@/lib/services/tax-calculation-engine';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.line_items || !Array.isArray(body.line_items) || body.line_items.length === 0) {
      return NextResponse.json(
        { error: 'line_items array is required and must not be empty' },
        { status: 400 }
      );
    }

    if (!body.seller_state_code || !body.buyer_state_code) {
      return NextResponse.json(
        { error: 'seller_state_code and buyer_state_code are required' },
        { status: 400 }
      );
    }

    const validationResults = [];
    let totalCalculatedTax = 0;
    let hasErrors = false;

    // Validate each line item
    for (const item of body.line_items) {
      try {
        const calculatedTax = await taxCalculationEngine.calculateTax({
          taxable_amount: parseFloat(item.taxable_amount),
          hsn_code: item.hsn_code,
          seller_state_code: body.seller_state_code,
          buyer_state_code: body.buyer_state_code,
          is_reverse_charge: item.is_reverse_charge || false,
          is_sez: item.is_sez || false,
          transaction_date: body.transaction_date
        });

        const providedTax = {
          cgst: parseFloat(item.cgst_amount || 0),
          sgst: parseFloat(item.sgst_amount || 0),
          igst: parseFloat(item.igst_amount || 0),
          cess: parseFloat(item.cess_amount || 0)
        };

        const isValid = 
          Math.abs(calculatedTax.cgst_amount - providedTax.cgst) < 0.01 &&
          Math.abs(calculatedTax.sgst_amount - providedTax.sgst) < 0.01 &&
          Math.abs(calculatedTax.igst_amount - providedTax.igst) < 0.01 &&
          Math.abs(calculatedTax.cess_amount - providedTax.cess) < 0.01;

        if (!isValid) {
          hasErrors = true;
        }

        totalCalculatedTax += calculatedTax.total_tax_amount;

        validationResults.push({
          line_item_id: item.id || item.line_number,
          hsn_code: item.hsn_code,
          taxable_amount: item.taxable_amount,
          is_valid: isValid,
          provided: providedTax,
          calculated: {
            cgst: calculatedTax.cgst_amount,
            sgst: calculatedTax.sgst_amount,
            igst: calculatedTax.igst_amount,
            cess: calculatedTax.cess_amount
          },
          differences: isValid ? null : {
            cgst: calculatedTax.cgst_amount - providedTax.cgst,
            sgst: calculatedTax.sgst_amount - providedTax.sgst,
            igst: calculatedTax.igst_amount - providedTax.igst,
            cess: calculatedTax.cess_amount - providedTax.cess
          },
          supply_type: calculatedTax.supply_type,
          rates_used: {
            cgst_rate: calculatedTax.cgst_rate,
            sgst_rate: calculatedTax.sgst_rate,
            igst_rate: calculatedTax.igst_rate,
            cess_rate: calculatedTax.cess_rate
          }
        });
      } catch (error) {
        hasErrors = true;
        validationResults.push({
          line_item_id: item.id || item.line_number,
          hsn_code: item.hsn_code,
          is_valid: false,
          error: publicErrorMessage(error, 'Validation failed')
        });
      }
    }

    const providedTotalTax = parseFloat(body.total_tax || 0);
    const taxDifference = Math.abs(totalCalculatedTax - providedTotalTax);

    return NextResponse.json({
      success: true,
      data: {
        is_valid: !hasErrors && taxDifference < 0.01,
        line_items: validationResults,
        summary: {
          total_line_items: body.line_items.length,
          valid_items: validationResults.filter(r => r.is_valid).length,
          invalid_items: validationResults.filter(r => !r.is_valid).length,
          provided_total_tax: providedTotalTax,
          calculated_total_tax: totalCalculatedTax,
          difference: taxDifference,
          seller_state: body.seller_state_code,
          buyer_state: body.buyer_state_code,
          transaction_type: body.seller_state_code === body.buyer_state_code ? 'intrastate' : 'interstate'
        }
      }
    });
  } catch (error) {
    console.error('Tax validation error:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.code === ErrorCode.VALIDATION_ERROR ? 400 : 500 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to validate tax calculations' },
      { status: 500 }
    );
  }
}
