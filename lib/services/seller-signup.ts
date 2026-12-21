/**
 * Seller sign-up (wholesalers and manufacturers).
 *
 * Wraps the two RPCs installed by
 * `supabase/migrations/20260915000000_seller_signup.sql`.
 *
 * WHY RPCs AND NOT DIRECT TABLE WRITES
 *   `profiles` and `seller_details` belong to the shared DukaaOn marketplace
 *   schema. Their RLS accepts SELECT from `anon` but rejects INSERT, and the two
 *   rows have to land together: every ERP command raises 42501 when the caller has
 *   no `seller_details` row (see 20260901000000_transactional_erp_commands.sql,
 *   lines 146-150). `seller_signup_submit` writes both in one transaction and
 *   derives identity from `auth.uid()`, so it takes no user id.
 *
 * ORDER OF OPERATIONS
 *   1. `checkPhoneStatus()`  — before spending an SMS.
 *   2. `sendPhoneOtp()` then `verifyPhoneOtp()` (lib/services/phone-otp.ts, MSG91 edge
 *      functions) — creates the `auth.users` row. Required first: `profiles.id` is a foreign key to
 *      `auth.users(id)`.
 *   3. `submitSellerSignup()` — writes `profiles` + `seller_details`.
 */

import { createClient } from '@/lib/supabase'

export type SellerType = 'wholesaler' | 'manufacturer'

/**
 * What `seller_signup_phone_status` reports for a number.
 *
 *  available          no profile yet — a fresh sign-up
 *  seller             already fully registered — send them to /login
 *  seller_incomplete  profile exists but seller_details is missing — resume at the
 *                     business-details step
 *  retailer           registered as a buyer in the DukaaOn app; the roles are not
 *                     interchangeable
 *  other              some other role — route to support
 */
export type PhoneStatus =
  | 'available'
  | 'seller'
  | 'seller_incomplete'
  | 'retailer'
  | 'other'

export interface SellerSignupInput {
  sellerType: SellerType
  businessName: string
  ownerName: string
  phoneNumber?: string
  gstNumber?: string
  registrationNumber?: string
  yearsInBusiness?: number | null
  description?: string
  /** Structured address stored on `seller_details.address` (jsonb). */
  address?: {
    street?: string
    city?: string
    state?: string
    pincode?: string
  }
  /** Flat, human-readable address stored on `seller_details.location_address`. */
  locationAddress?: string
  latitude?: number | null
  longitude?: number | null
}

export interface SellerSignupResult {
  user_id: string
  phone_number: string
  role: string
  seller_details_id: string
  seller_type: SellerType
  status: string | null
  profile_created: boolean
  details_created: boolean
}

/** Digits only, last 10 — the format every `profiles.phone_number` row uses. */
export function normalisePhone(input: string): string {
  const digits = (input || '').replace(/\D/g, '')
  return digits.length > 10 ? digits.slice(-10) : digits
}

/**
 * The 10-digit national number of an Indian mobile, or null when the input is not one.
 * Accepts `9876543210`, `09876543210`, `919876543210`, `+91 98765 43210`. Indian mobile
 * numbers start with 6, 7, 8 or 9.
 */
export function indianMobileDigits(input: string): string | null {
  let digits = (input || '').replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return /^[6-9]\d{9}$/.test(digits) ? digits : null
}

/** True for a valid Indian mobile number in any of the accepted input forms. */
export function isValidIndianMobile(input: string): boolean {
  return indianMobileDigits(input) !== null
}

/**
 * The phone string to pass to Supabase phone auth (signInWithOtp / verifyOtp).
 *
 * Every `auth.users.phone` in this project is the bare 10-digit number, because the
 * retailer app (which shares this auth instance) registers users that way and the
 * send-sms hook adds the country code itself. GoTrue matches phones literally, so
 * sending `+91XXXXXXXXXX` looks up `91XXXXXXXXXX`, finds no user, and login fails with
 * "Signups not allowed for otp"; sign-up would create a duplicate account for a number
 * that already has a retailer login. Do NOT switch this to E.164 unless the stored
 * phones are migrated together with the retailer app.
 *
 * Returns null when the input is not an Indian mobile.
 */
export function toAuthPhone(input: string): string | null {
  return indianMobileDigits(input)
}

/** Raised when the pre-OTP phone check cannot run. Carries a message fit for the user. */
export class PhoneCheckUnavailableError extends Error {
  userMessage: string
  constructor(cause?: string) {
    super(`seller_signup_phone_status failed: ${cause ?? 'unknown error'}`)
    this.name = 'PhoneCheckUnavailableError'
    this.userMessage =
      'We could not check this number right now. Please check your connection and try again.'
  }
}

/**
 * Turns a Postgres error into something worth showing a user.
 *
 * `seller_signup_submit` raises messages prefixed `SELLER_SIGNUP_<REASON>:`. That
 * prefix is the contract this mapping keys off; the text after it is already
 * human-readable, so it is passed through when there is nothing better to say.
 */
export function describeSignupError(error: unknown): string {
  const raw =
    (error as { message?: string })?.message ??
    (typeof error === 'string' ? error : '') ??
    ''

  const match = raw.match(/SELLER_SIGNUP_([A-Z_]+):\s*(.*)/)
  if (match) {
    const [, reason, detail] = match
    switch (reason) {
      case 'NOT_AUTHENTICATED':
        return 'Your verification expired. Please verify your phone number again.'
      case 'ROLE_CONFLICT':
        return detail || 'This number is already registered as a buyer account.'
      case 'PHONE_TAKEN':
        return 'That number already belongs to another account. Sign in with it instead, or use a different number.'
      case 'INVALID_GST':
        return 'That GSTIN does not look right. It should be 15 characters, e.g. 29ABCDE1234F1Z5.'
      case 'INVALID_PHONE':
        return 'We could not confirm your phone number. Please start again.'
      default:
        return detail || 'Please check the details you entered and try again.'
    }
  }

  // Postgres / PostgREST codes that can surface here.
  const code = (error as { code?: string })?.code
  if (code === '23505') return 'This account is already registered as a seller.'
  if (code === '23503') return 'Your phone verification is no longer valid. Please verify again.'
  if (code === '42501') return 'You do not have permission to complete this step. Please verify your phone number again.'
  if (code === 'PGRST202') {
    return 'Seller sign-up is not installed on this database yet. Run supabase/migrations/20260915000000_seller_signup.sql.'
  }

  return raw || 'Something went wrong. Please try again.'
}

/**
 * Checks a number before sending an OTP.
 *
 * Fails CLOSED: when the check itself cannot run it throws PhoneCheckUnavailableError
 * instead of reporting 'available'. Continuing would send an SMS — and create an auth
 * user — for a number that may belong to a retailer account or an existing seller.
 */
export async function checkPhoneStatus(phone: string): Promise<PhoneStatus> {
  const supabase = createClient()
  const normalised = normalisePhone(phone)

  const { data, error } = await supabase.rpc('seller_signup_phone_status', {
    p_phone_number: normalised,
  })

  if (error) {
    console.warn('[seller-signup] phone status check failed:', error.message)
    throw new PhoneCheckUnavailableError(error.message)
  }

  if (!data) throw new PhoneCheckUnavailableError('empty response')

  return data as PhoneStatus
}

/**
 * Writes `profiles` + `seller_details` for the currently authenticated user.
 * Requires a session: call it only after `verifyOtp` has succeeded.
 */
export async function submitSellerSignup(
  input: SellerSignupInput
): Promise<SellerSignupResult> {
  const supabase = createClient()

  const address = input.address ?? {}
  const hasAddress = Object.values(address).some(v => (v ?? '').toString().trim() !== '')

  const { data, error } = await supabase.rpc('seller_signup_submit', {
    p_seller_type: input.sellerType,
    p_business_name: input.businessName.trim(),
    p_owner_name: input.ownerName.trim(),
    p_phone_number: input.phoneNumber ? normalisePhone(input.phoneNumber) : null,
    p_gst_number: input.gstNumber?.trim().toUpperCase() || null,
    p_registration_number: input.registrationNumber?.trim() || null,
    p_years_in_business:
      input.yearsInBusiness === null || input.yearsInBusiness === undefined || Number.isNaN(input.yearsInBusiness)
        ? null
        : Math.trunc(input.yearsInBusiness),
    p_description: input.description?.trim() || null,
    p_address: hasAddress
      ? {
          street: address.street?.trim() || null,
          city: address.city?.trim() || null,
          state: address.state?.trim() || null,
          pincode: address.pincode?.trim() || null,
        }
      : null,
    p_location_address: input.locationAddress?.trim() || null,
    p_latitude: input.latitude ?? null,
    p_longitude: input.longitude ?? null,
  })

  if (error) throw error

  return data as unknown as SellerSignupResult
}

/**
 * How far along the signed-in user is, so the sign-up page can resume rather than
 * restart. Returns null when nobody is signed in.
 */
export async function getSignupProgress(): Promise<
  | null
  | {
      userId: string
      phone: string | null
      hasProfile: boolean
      role: string | null
      hasSellerDetails: boolean
    }
> {
  const supabase = createClient()

  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (!session?.user) return null

  const userId = session.user.id

  const [{ data: profile }, { data: details }] = await Promise.all([
    supabase.from('profiles').select('id, role').eq('id', userId).maybeSingle(),
    supabase.from('seller_details').select('id').eq('user_id', userId).maybeSingle(),
  ])

  return {
    userId,
    phone: session.user.phone ? normalisePhone(session.user.phone) : null,
    hasProfile: !!profile,
    role: (profile as { role?: string } | null)?.role ?? null,
    hasSellerDetails: !!details,
  }
}
