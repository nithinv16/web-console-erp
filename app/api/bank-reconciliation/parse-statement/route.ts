/**
 * Bank Statement Parsing API
 * 
 * Parses bank statements in CSV, Excel, and PDF formats
 * Supports major Indian banks with auto-detection
 * 
 * Requirements: 23.1
 */

import { NextRequest, NextResponse } from 'next/server';
import { bankStatementParser } from '@/lib/services/migration/bank-statement-parser';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';
import { UPLOAD_MAX_FILE_BYTES, checkDeclaredBodySize, checkFiles } from '@/lib/middleware/upload-limits';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const limited = await enforceRateLimit('bank-statement-parse', auth.context.userId, {
      capacity: 10,
      refillPerMinute: 10,
      supabase: auth.context.supabase,
    });
    if (limited) return limited;
    // One statement file: reject an oversized body before buffering it.
    const sizeError = checkDeclaredBodySize(request, UPLOAD_MAX_FILE_BYTES + 1024 * 1024);
    if (sizeError) return sizeError;
    const formData = await request.formData();
    const checked = checkFiles(formData.getAll('file'), { maxFiles: 1 });
    if (!checked.ok) return checked.response;
    const file = checked.files[0];
    const rawBankName = formData.get('bankName');
    const bankName = typeof rawBankName === 'string' ? rawBankName.slice(0, 100) : null;

    // Get file buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Parse based on file type
    const result = await bankStatementParser.parseAuto(
      buffer,
      file.name,
      bankName || undefined
    );

    // Return parsed result
    return NextResponse.json({
      success: result.errors.length === 0,
      data: {
        bankName: result.bankName,
        accountNumber: result.accountNumber,
        accountHolderName: result.accountHolderName,
        statementPeriod: result.statementPeriod,
        openingBalance: result.openingBalance,
        closingBalance: result.closingBalance,
        transactionCount: result.transactions.length,
        transactions: result.transactions.map(txn => ({
          date: txn.date.toISOString(),
          description: txn.description,
          narration: txn.narration,
          chequeNumber: txn.chequeNumber,
          debit: txn.debit,
          credit: txn.credit,
          balance: txn.balance,
          valueDate: txn.valueDate?.toISOString(),
          referenceNumber: txn.referenceNumber,
        })),
        summary: {
          totalDebits: result.transactions.reduce((sum, t) => sum + (t.debit || 0), 0),
          totalCredits: result.transactions.reduce((sum, t) => sum + (t.credit || 0), 0),
          debitCount: result.transactions.filter(t => t.debit).length,
          creditCount: result.transactions.filter(t => t.credit).length,
        },
      },
      errors: result.errors,
      warnings: result.warnings,
    });
  } catch (error) {
    console.error('Bank statement parsing error:', error);
    return NextResponse.json(
      { 
        error: 'Failed to parse bank statement',
        details: undefined
      },
      { status: 500 }
    );
  }
}

/**
 * GET - Get supported banks and formats
 */
export async function GET() {
  return NextResponse.json({
    supportedBanks: bankStatementParser.getSupportedBanks(),
    supportedFormats: bankStatementParser.getSupportedFormats(),
    instructions: {
      csv: 'Upload CSV file exported from your bank\'s net banking portal',
      excel: 'Upload XLSX or XLS file exported from your bank',
      pdf: 'Upload PDF statement downloaded from your bank (text-based PDFs work best)',
    },
    tips: [
      'For best results, use CSV or Excel format',
      'PDF parsing works best with text-based PDFs, not scanned images',
      'If bank is not auto-detected, specify the bank name',
      'Ensure the statement includes transaction date, description, amount, and balance columns',
    ],
  });
}
