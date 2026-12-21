/**
 * Encryption key management status (administrators only).
 *
 * lib/utils/key-management is server-only (service-role client + node:crypto), so the
 * settings page reads it through this route instead of importing it.
 *
 *   GET  -> { environment, rotation, setupInstructions }
 *   POST { action: 'cleanup' } -> { cleaned }
 *   POST { action: 'rotate' }  -> 501 (see below)
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/api/route-guard'
import {
  generateSetupInstructions,
  keyManagementService,
  validateEncryptionEnvironment,
} from '@/lib/utils/key-management'

export const dynamic = 'force-dynamic'

/** Responses carry a freshly generated example master key; never cache them. */
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET() {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response

  try {
    const environment = validateEncryptionEnvironment()
    const rotation = await keyManagementService.getRotationStatus()
    return NextResponse.json(
      { environment, rotation, setupInstructions: generateSetupInstructions() },
      { headers: NO_STORE }
    )
  } catch (error) {
    console.error('[admin/encryption/status] GET failed:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { error: 'Failed to load encryption status', code: 'INTERNAL_ERROR' },
      { status: 500, headers: NO_STORE }
    )
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response

  let action: unknown
  try {
    action = (await request.json())?.action
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  if (action === 'cleanup') {
    try {
      const cleaned = await keyManagementService.cleanupExpiredKeys()
      return NextResponse.json({ cleaned }, { headers: NO_STORE })
    } catch (error) {
      console.error('[admin/encryption/status] cleanup failed:', error instanceof Error ? error.message : error)
      return NextResponse.json(
        { error: 'Failed to clean up expired keys', code: 'INTERNAL_ERROR' },
        { status: 500, headers: NO_STORE }
      )
    }
  }

  if (action === 'rotate') {
    // KeyManagementService.rotateKey only rewrites encryption_keys metadata; the actual
    // key material is ENCRYPTION_KEY and existing ciphertext is not re-encrypted.
    // Reporting that as a successful rotation would be false, so it is not offered here.
    return NextResponse.json(
      {
        error:
          'Key rotation is not available from the console. Rotate ENCRYPTION_KEY and re-encrypt data through the documented operational procedure.',
        code: 'NOT_IMPLEMENTED',
      },
      { status: 501, headers: NO_STORE }
    )
  }

  return NextResponse.json(
    { error: "action must be 'cleanup' or 'rotate'", code: 'VALIDATION_ERROR' },
    { status: 400 }
  )
}
