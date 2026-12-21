/**
 * GSTR-2A / GSTR-2B upload
 *
 * POST /api/gst-reconciliation/gstr-upload[?gstr_type=GSTR2A|GSTR2B]
 *   Body (≤ 10 MB), either:
 *     - multipart/form-data with the downloaded file in field `file` (and optionally
 *       `gstr_type`), or
 *     - application/json: the downloaded file's contents, unchanged.
 *   Parses the JSON the GST portal lets taxpayers download (lib/services/reconciliation/
 *   gstr-json-parser.ts) and upserts it into gstr_cache for the caller
 *   (company_id = auth user id, tax_period = YYYY-MM-01 of the file's return period,
 *   source 'upload'), replacing an earlier upload for the same return and period.
 *
 * GET /api/gst-reconciliation/gstr-upload
 *   The caller's uploads (type, period, document count, when), newest first.
 *
 * There is no GSP integration; this is how purchase-side GST data reaches reconciliation.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { GstrParseError, parseGstrJson } from '@/lib/services/reconciliation/gstr-json-parser';
import type { GSTRType } from '@/lib/services/reconciliation/gst-reconciliation';

const MAX_BYTES = 10 * 1024 * 1024;

function badRequest(message: string) {
    return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

function tooLarge() {
    return NextResponse.json(
        { error: 'File is larger than 10 MB', code: 'PAYLOAD_TOO_LARGE' },
        { status: 413 }
    );
}

function parseType(value: unknown): GSTRType | null | undefined {
    if (value === null || value === undefined || value === '') return null;
    const v = String(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (v === 'GSTR2A' || v === 'GSTR2B') return v;
    return undefined;
}

/** Read the body without ever buffering more than MAX_BYTES (+1 to detect overflow). */
async function readLimited(request: NextRequest): Promise<Uint8Array | null> {
    if (!request.body) return new Uint8Array();
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BYTES) {
            await reader.cancel().catch(() => undefined);
            return null;
        }
        chunks.push(value);
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out;
}

export async function POST(request: NextRequest) {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const declared = Number(request.headers.get('content-length') || '0');
        if (Number.isFinite(declared) && declared > MAX_BYTES + 64 * 1024) return tooLarge();

        let expected = parseType(request.nextUrl.searchParams.get('gstr_type'));
        if (expected === undefined) return badRequest('gstr_type must be GSTR2A or GSTR2B');

        const bytes = await readLimited(request);
        if (bytes === null) return tooLarge();
        if (bytes.byteLength === 0) return badRequest('Upload the GSTR-2A/2B JSON file');

        const contentType = request.headers.get('content-type') || '';
        let jsonText: string;

        if (contentType.toLowerCase().startsWith('multipart/form-data')) {
            let form: FormData;
            try {
                form = await new Response(bytes as BodyInit, { headers: { 'content-type': contentType } }).formData();
            } catch {
                return badRequest('Could not read the uploaded form');
            }
            const file = form.get('file');
            if (!file || typeof file === 'string') return badRequest('Attach the JSON file in the "file" field');
            if (file.size > MAX_BYTES) return tooLarge();
            const formType = parseType(form.get('gstr_type'));
            if (formType === undefined) return badRequest('gstr_type must be GSTR2A or GSTR2B');
            expected = expected ?? formType;
            jsonText = await file.text();
        } else {
            jsonText = new TextDecoder('utf-8').decode(bytes);
        }

        let json: unknown;
        try {
            json = JSON.parse(jsonText.replace(/^\uFEFF/, ''));
        } catch {
            return badRequest('The file is not valid JSON. Upload the JSON downloaded from gst.gov.in (not the Excel/PDF).');
        }

        let parsed;
        try {
            parsed = parseGstrJson(json, expected ?? undefined);
        } catch (error) {
            if (error instanceof GstrParseError) return badRequest(error.message);
            throw error;
        }

        // A file generated for another business must not land in this seller's books.
        const { data: seller, error: sellerError } = await supabase
            .from('seller_details')
            .select('gst_number')
            .eq('user_id', userId)
            .maybeSingle();
        if (sellerError) {
            console.error('[gst-reconciliation/gstr-upload] seller lookup failed:', sellerError.code || sellerError.message);
        }
        const sellerGstin = String(seller?.gst_number || '').trim().toUpperCase();
        if (sellerGstin && sellerGstin !== parsed.gstin) {
            return badRequest(
                `This file is for GSTIN ${parsed.gstin}, but your business GSTIN is ${sellerGstin}.`
            );
        }

        const { error } = await supabase
            .from('gstr_cache')
            .upsert(
                {
                    company_id: userId,
                    gstr_type: parsed.gstrType,
                    tax_period: parsed.taxPeriod,
                    entries: parsed.entries,
                    source: 'upload',
                    fetched_at: new Date().toISOString(),
                },
                { onConflict: 'company_id,gstr_type,tax_period' }
            );

        if (error) {
            console.error('[gst-reconciliation/gstr-upload] upsert failed:', error.code || error.message);
            return NextResponse.json({ error: 'Failed to save the GSTR data', code: 'DATABASE_ERROR' }, { status: 500 });
        }

        const label = parsed.gstrType === 'GSTR2A' ? 'GSTR-2A' : 'GSTR-2B';
        return NextResponse.json({
            success: true,
            gstr_type: parsed.gstrType,
            tax_period: parsed.taxPeriod,
            return_period: parsed.returnPeriod,
            gstin: parsed.gstin,
            counts: { ...parsed.counts, total: parsed.entries.length },
            message: `${label} for ${parsed.returnPeriod.slice(0, 2)}/${parsed.returnPeriod.slice(2)} uploaded: ` +
                `${parsed.counts.invoices} invoices, ${parsed.counts.creditNotes} credit notes, ` +
                `${parsed.counts.debitNotes} debit notes.`,
        });
    } catch (error) {
        console.error('Error uploading GSTR data:', error);
        return NextResponse.json({ error: 'Failed to upload GSTR data' }, { status: 500 });
    }
}

export async function GET() {
    try {
        const auth = await requireUser();
        if (!auth.ok) return auth.response;
        const { supabase, userId } = auth.context;

        const { data, error } = await supabase
            .from('gstr_cache')
            .select('id, gstr_type, tax_period, source, fetched_at')
            .eq('company_id', userId)
            .order('tax_period', { ascending: false })
            .limit(36);

        if (error) {
            console.error('[gst-reconciliation/gstr-upload GET] query failed:', error.code || error.message);
            return NextResponse.json({ error: 'Failed to list uploads' }, { status: 500 });
        }

        return NextResponse.json({ success: true, uploads: data || [] });
    } catch (error) {
        console.error('Error listing GSTR uploads:', error);
        return NextResponse.json({ error: 'Failed to list uploads' }, { status: 500 });
    }
}
