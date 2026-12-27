/**
 * GET /api/invoices/[id]/download — the same PDF as /api/invoices/[id]/pdf (kept for old
 * links). It used a company model that does not exist and failed on every call.
 */
export { GET } from '../pdf/route';
