/**
 * Masking helpers for personal data that must not appear in logs.
 */

/** 'ABCDE1234F' -> 'ABCDE****F'. Non-PAN input is fully masked. */
export function maskPAN(pan: string | null | undefined): string {
  const value = String(pan ?? '').toUpperCase().trim()
  if (/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(value)) {
    return `${value.slice(0, 5)}****${value.slice(9)}`
  }
  return value ? '*'.repeat(Math.min(value.length, 10)) : ''
}

/** 'ravi.kumar@example.com' -> 'r***@example.com' */
export function maskEmail(email: string | null | undefined): string {
  const value = String(email ?? '').trim()
  const at = value.lastIndexOf('@')
  if (at < 1) return value ? '***' : ''
  return `${value[0]}***${value.slice(at)}`
}

/** '+919876543210' -> '******3210' */
export function maskPhone(phone: string | null | undefined): string {
  const digits = String(phone ?? '').replace(/\D/g, '')
  if (digits.length < 4) return digits ? '****' : ''
  return `******${digits.slice(-4)}`
}
