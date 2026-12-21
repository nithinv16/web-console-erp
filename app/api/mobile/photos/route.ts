/**
 * POST /api/mobile/photos  (multipart/form-data)
 *
 * Fields (syncService.ts): file (required), visit_id (required: field_visits uuid or the
 * device visit id), type?, caption?, client_photo_id?, taken_at?, latitude?, longitude?.
 * order_id is accepted and ignored (photos hang off visits).
 *
 * - Max 5 MB; JPEG / PNG / WebP only, detected from the file's magic bytes (the declared
 *   type is ignored). The body is read with a hard cap, so a missing / false
 *   Content-Length cannot make the server buffer more.
 * - Stored in the private Storage bucket 'visit-photos' at
 *   `<seller_id>/<visit_id>/<uuid>.<ext>` using the caller's own bearer (storage RLS limits
 *   users to their own prefix), then recorded in visit_photos.
 * - Idempotent per client_photo_id: a retried upload returns the existing photo.
 */
import { randomUUID } from 'crypto'
import { NextRequest } from 'next/server'
import { requireMobileUser } from '@/lib/services/mobile/auth'
import {
  PHOTO_LIMIT,
  dbErrorResponse,
  isClientId,
  limitMobile,
  mobileError,
  mobileJson,
} from '@/lib/services/mobile/http'
import { MAX_PHOTO_BYTES, sniffImage } from '@/lib/services/mobile/image'
import { findVisit } from '@/lib/services/mobile/lookup'
import { toIsoTimestamp } from '@/lib/services/mobile/mapping'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const BUCKET = 'visit-photos'
const MAX_BODY_BYTES = MAX_PHOTO_BYTES + 256 * 1024 // file + multipart framing and fields
const PHOTO_COLUMNS = 'id, visit_id, client_photo_id, storage_path, content_type, size_bytes, photo_type, caption, taken_at, lat, lng, created_at'

/** Read the body, refusing as soon as it exceeds `max` bytes. */
async function readCapped(request: Request, max: number): Promise<Uint8Array | 'too_large' | null> {
  const declared = Number(request.headers.get('content-length') || '0')
  if (declared > max) return 'too_large'
  if (!request.body) return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel().catch(() => undefined)
      return 'too_large'
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

function field(form: FormData, name: string, max = 1000): string | null {
  const value = form.get(name)
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed && trimmed.length <= max ? trimmed : null
}

function coordinate(form: FormData, name: string, bound: number): number | null {
  const raw = field(form, name, 32)
  if (raw === null) return null
  const n = Number(raw)
  return Number.isFinite(n) && Math.abs(n) <= bound ? Math.round(n * 1e6) / 1e6 : null
}

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:photos', userId, PHOTO_LIMIT, supabase)
  if (limited) return limited

  const contentType = request.headers.get('content-type') || ''
  if (!/^multipart\/form-data;\s*boundary=/i.test(contentType)) {
    return mobileError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the photo as multipart/form-data')
  }

  const body = await readCapped(request, MAX_BODY_BYTES)
  if (body === 'too_large') return mobileError(413, 'PAYLOAD_TOO_LARGE', 'Photos must be 5 MB or smaller')
  if (!body) return mobileError(400, 'INVALID_REQUEST', 'No photo was sent')

  let form: FormData
  try {
    // readCapped allocates a fresh, exactly-sized buffer, so .buffer is the whole body.
    form = await new Response(body.buffer as ArrayBuffer, {
      headers: { 'content-type': contentType },
    }).formData()
  } catch {
    return mobileError(400, 'INVALID_REQUEST', 'The upload could not be read')
  }

  const file = form.get('file')
  if (!file || typeof file === 'string') return mobileError(400, 'VALIDATION_ERROR', 'file is required')
  if (file.size === 0) return mobileError(400, 'VALIDATION_ERROR', 'The photo is empty')
  if (file.size > MAX_PHOTO_BYTES) return mobileError(413, 'PAYLOAD_TOO_LARGE', 'Photos must be 5 MB or smaller')

  const bytes = new Uint8Array(await file.arrayBuffer())
  const image = sniffImage(bytes)
  if (!image) return mobileError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG or WebP photos are accepted')

  const visitRef = field(form, 'visit_id', 128)
  if (!visitRef || !isClientId(visitRef)) {
    return mobileError(422, 'VISIT_REQUIRED', 'Photos must be attached to a visit (visit_id)')
  }
  const clientPhotoIdRaw = field(form, 'client_photo_id', 128)
  const clientPhotoId = clientPhotoIdRaw && isClientId(clientPhotoIdRaw) ? clientPhotoIdRaw : null

  const { data: visit, error: visitError } = await findVisit<{ id: string }>(supabase, userId, visitRef, 'id')
  if (visitError) return dbErrorResponse('mobile/photos', visitError, 'Photo')
  // 404 (retryable): the visit may still be waiting in the device's sync queue.
  if (!visit) return mobileError(404, 'VISIT_NOT_FOUND', 'Visit not found')

  if (clientPhotoId) {
    const { data: existing, error } = await supabase
      .from('visit_photos')
      .select(PHOTO_COLUMNS)
      .eq('seller_id', userId)
      .eq('client_photo_id', clientPhotoId)
      .maybeSingle()
    if (error) return dbErrorResponse('mobile/photos', error, 'Photo')
    if (existing) return mobileJson({ ...existing, url: null, idempotent_replay: true })
  }

  const storagePath = `${userId}/${visit.id}/${randomUUID()}.${image.ext}`

  // Row first, then the object: if the upload fails the row is removed again, so a row
  // always means a stored file (the caller has no delete right on storage objects).
  const { data: row, error: insertError } = await supabase
    .from('visit_photos')
    .insert({
      seller_id: userId,
      visit_id: visit.id,
      client_photo_id: clientPhotoId,
      storage_path: storagePath,
      content_type: image.contentType,
      size_bytes: bytes.byteLength,
      photo_type: field(form, 'type', 50),
      caption: field(form, 'caption', 1000),
      taken_at: toIsoTimestamp(field(form, 'taken_at', 40)),
      lat: coordinate(form, 'latitude', 90),
      lng: coordinate(form, 'longitude', 180),
    })
    .select(PHOTO_COLUMNS)
    .single()
  if (insertError) {
    if (insertError.code === '23505' && clientPhotoId) {
      const { data: existing } = await supabase
        .from('visit_photos')
        .select(PHOTO_COLUMNS)
        .eq('seller_id', userId)
        .eq('client_photo_id', clientPhotoId)
        .maybeSingle()
      if (existing) return mobileJson({ ...existing, url: null, idempotent_replay: true })
    }
    return dbErrorResponse('mobile/photos', insertError, 'Photo')
  }

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, bytes, { contentType: image.contentType, upsert: false })
  if (uploadError) {
    console.error('[mobile/photos] storage upload failed:', (uploadError as { statusCode?: string }).statusCode || uploadError.name)
    const { error: cleanupError } = await supabase.from('visit_photos').delete().eq('id', (row as { id: string }).id)
    if (cleanupError) console.error('[mobile/photos] cleanup failed:', cleanupError.code)
    return mobileError(502, 'UPLOAD_FAILED', 'The photo could not be stored. Please try again.')
  }

  // The bucket is private: the app keeps its local copy; the console reads via signed URLs.
  return mobileJson({ ...(row as Record<string, unknown>), url: null }, 201)
}
