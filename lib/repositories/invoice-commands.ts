/**
 * Invoice commands that only make sense online: credit notes and cancellation.
 *
 * Both go through the app's API routes (app/api/erp/invoices/[id]/credit-notes and
 * DELETE app/api/erp/invoices/[id]), which call erp_create_credit_note /
 * erp_cancel_invoice with the authenticated seller id.
 */

import { callErpApi } from './erp-api-client';

export { ErpApiError } from './erp-api-client';

export interface CreditableInvoiceLine {
  invoice_item_id: string;
  product_id: string | null;
  description: string | null;
  unit: string | null;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  total_amount: number;
  credited_quantity: number;
  credited_amount: number;
  remaining_quantity: number;
  /** Trade offer on this line (20261225000001): 'reward' marks a free line. */
  scheme_id?: string | null;
  scheme_role?: 'qualifying' | 'reward' | null;
}

export interface InvoiceCreditNotes {
  invoice: {
    id: string;
    invoice_number: string;
    status: string;
    is_credit_note: boolean;
    total_amount: number;
    credited_amount: number;
  };
  lines: CreditableInvoiceLine[];
  credit_notes: any[];
}

export interface CreateCreditNoteInput {
  /** batch_number: the batch the units go back to (only one the bill sold). */
  lines: Array<{ invoice_item_id: string; quantity: number; batch_number?: string }>;
  reason: string;
  restock?: boolean;
  credit_date?: string | null;
}

export interface CreatedCreditNote {
  id: string;
  credit_note_number: string;
  reverses_invoice_id: string;
  taxable_amount: number;
  tax_amount: number;
  total_amount: number;
  applied_to_invoice: number;
  refund_due: number;
  restocked: boolean;
}

function invoicePath(invoiceId: string): string {
  return `/api/erp/invoices/${encodeURIComponent(invoiceId)}`;
}

/** Credit notes issued against an invoice, and what each line still allows. */
export function fetchInvoiceCreditNotes(invoiceId: string, signal?: AbortSignal): Promise<InvoiceCreditNotes> {
  return callErpApi<InvoiceCreditNotes>(`${invoicePath(invoiceId)}/credit-notes`, { signal });
}

/**
 * Issue a credit note. `idempotencyKey`: one per dialog session (user intent), reused if
 * the user resubmits after an error.
 */
export async function createCreditNote(
  invoiceId: string,
  input: CreateCreditNoteInput,
  idempotencyKey: string
): Promise<{ credit_note: CreatedCreditNote; idempotent_replay: boolean; message: string }> {
  return callErpApi(`${invoicePath(invoiceId)}/credit-notes`, {
    method: 'POST',
    body: input,
    idempotencyKey,
  });
}

/** Cancel an invoice that has no payments and no credit notes; reverses its stock. */
export async function cancelInvoice(
  invoiceId: string,
  reason: string | null,
  idempotencyKey: string
): Promise<{ success: boolean; message: string }> {
  return callErpApi(invoicePath(invoiceId), {
    method: 'DELETE',
    body: reason ? { reason } : {},
    idempotencyKey,
  });
}
