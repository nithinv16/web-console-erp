/**
 * Data formatting utilities for the ERP system
 * Provides consistent formatting for currency, dates, numbers, and other data types
 */

/**
 * Format currency in Indian Rupees
 */
export function formatCurrency(
  amount: number,
  options?: {
    locale?: string
    currency?: string
    showSymbol?: boolean
    decimals?: number
  }
): string {
  const {
    locale = 'en-IN',
    currency = 'INR',
    showSymbol = true,
    decimals = 2,
  } = options || {}

  if (isNaN(amount)) {
    return '₹0.00'
  }

  if (showSymbol) {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount)
  }

  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount)
}

/**
 * Format number with Indian numbering system (lakhs, crores)
 */
export function formatIndianNumber(num: number): string {
  if (isNaN(num)) return '0'

  const numStr = Math.abs(num).toString()
  const [integerPart, decimalPart] = numStr.split('.')
  
  let lastThree = integerPart.substring(integerPart.length - 3)
  const otherNumbers = integerPart.substring(0, integerPart.length - 3)
  
  if (otherNumbers !== '') {
    lastThree = ',' + lastThree
  }
  
  const formatted = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree
  
  const result = decimalPart ? `${formatted}.${decimalPart}` : formatted
  return num < 0 ? `-${result}` : result
}

/**
 * Format date in various formats
 */
export function formatDate(
  date: Date | string | null | undefined,
  format: 'short' | 'long' | 'full' | 'iso' | 'time' | 'datetime' = 'short'
): string {
  if (!date) return ''

  const dateObj = typeof date === 'string' ? new Date(date) : date

  if (isNaN(dateObj.getTime())) {
    return ''
  }

  switch (format) {
    case 'short':
      // DD/MM/YYYY
      return dateObj.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })

    case 'long':
      // 15 January 2024
      return dateObj.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })

    case 'full':
      // Monday, 15 January 2024
      return dateObj.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })

    case 'iso':
      // 2024-01-15
      return dateObj.toISOString().split('T')[0]

    case 'time':
      // 14:30:00
      return dateObj.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })

    case 'datetime':
      // 15/01/2024 14:30
      return `${formatDate(dateObj, 'short')} ${dateObj.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })}`

    default:
      return dateObj.toLocaleDateString('en-IN')
  }
}

/**
 * Format date and time together
 */
export function formatDateTime(
  date: Date | string | null | undefined,
  options?: {
    dateFormat?: 'short' | 'long' | 'full'
    timeFormat?: '12h' | '24h'
    showSeconds?: boolean
  }
): string {
  if (!date) return ''

  const dateObj = typeof date === 'string' ? new Date(date) : date

  if (isNaN(dateObj.getTime())) {
    return ''
  }

  const {
    dateFormat = 'short',
    timeFormat = '24h',
    showSeconds = false,
  } = options || {}

  const datePart = formatDate(dateObj, dateFormat)
  const timePart = dateObj.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: showSeconds ? '2-digit' : undefined,
    hour12: timeFormat === '12h',
  })

  return `${datePart} ${timePart}`
}

/**
 * Format relative time (e.g., "2 hours ago", "in 3 days")
 */
export function formatRelativeTime(date: Date | string): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date
  const now = new Date()
  const diffMs = now.getTime() - dateObj.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  const diffMin = Math.floor(diffSec / 60)
  const diffHour = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHour / 24)
  const diffMonth = Math.floor(diffDay / 30)
  const diffYear = Math.floor(diffDay / 365)

  if (diffSec < 60) {
    return 'just now'
  } else if (diffMin < 60) {
    return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`
  } else if (diffHour < 24) {
    return `${diffHour} hour${diffHour > 1 ? 's' : ''} ago`
  } else if (diffDay < 30) {
    return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`
  } else if (diffMonth < 12) {
    return `${diffMonth} month${diffMonth > 1 ? 's' : ''} ago`
  } else {
    return `${diffYear} year${diffYear > 1 ? 's' : ''} ago`
  }
}

/**
 * Format percentage
 */
export function formatPercentage(
  value: number,
  decimals: number = 2,
  showSign: boolean = true
): string {
  if (isNaN(value)) return '0%'

  const formatted = value.toFixed(decimals)
  return showSign ? `${formatted}%` : formatted
}

/**
 * Format phone number (Indian format)
 */
export function formatPhoneNumber(phone: string): string {
  const cleaned = phone.replace(/\D/g, '')

  // Format as +91 XXXXX XXXXX
  if (cleaned.length === 10) {
    return `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`
  } else if (cleaned.length === 12 && cleaned.startsWith('91')) {
    return `+${cleaned.slice(0, 2)} ${cleaned.slice(2, 7)} ${cleaned.slice(7)}`
  }

  return phone
}

/**
 * Format file size
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'

  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`
}

/**
 * Format duration in milliseconds to human readable
 */
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) {
    return `${days}d ${hours % 24}h`
  } else if (hours > 0) {
    return `${hours}h ${minutes % 60}m`
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`
  } else {
    return `${seconds}s`
  }
}

/**
 * Truncate text with ellipsis
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength - 3) + '...'
}

/**
 * Format address as single line
 */
export function formatAddress(address: {
  street?: string
  city?: string
  state?: string
  postal_code?: string
  country?: string
}): string {
  const parts = [
    address.street,
    address.city,
    address.state,
    address.postal_code,
    address.country,
  ].filter(Boolean)

  return parts.join(', ')
}

/**
 * Format name (capitalize first letter of each word)
 */
export function formatName(name: string): string {
  return name
    .toLowerCase()
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

/**
 * Format GST number with hyphens
 */
export function formatGST(gst: string): string {
  const cleaned = gst.replace(/[^A-Z0-9]/g, '')
  if (cleaned.length !== 15) return gst

  // Format as 22-AAAAA-0000-A-1-Z-5
  return `${cleaned.slice(0, 2)}-${cleaned.slice(2, 7)}-${cleaned.slice(7, 11)}-${cleaned.slice(11, 12)}-${cleaned.slice(12, 13)}-${cleaned.slice(13, 14)}-${cleaned.slice(14)}`
}

/**
 * Format PAN number with hyphen
 */
export function formatPAN(pan: string): string {
  const cleaned = pan.replace(/[^A-Z0-9]/g, '')
  if (cleaned.length !== 10) return pan

  // Format as AAAAA-9999-A
  return `${cleaned.slice(0, 5)}-${cleaned.slice(5, 9)}-${cleaned.slice(9)}`
}

/**
 * Format account number (mask middle digits)
 */
export function formatAccountNumber(accountNumber: string, maskLength: number = 4): string {
  if (accountNumber.length <= maskLength * 2) return accountNumber

  const start = accountNumber.slice(0, maskLength)
  const end = accountNumber.slice(-maskLength)
  const middle = '*'.repeat(accountNumber.length - maskLength * 2)

  return `${start}${middle}${end}`
}

/**
 * Format quantity with unit
 */
export function formatQuantity(quantity: number, unit: string): string {
  return `${formatNumber(quantity)} ${unit}`
}

/**
 * Format number with thousand separators
 */
export function formatNumber(num: number, decimals?: number): string {
  if (isNaN(num)) return '0'

  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num)
}

/**
 * Format status badge text
 */
export function formatStatus(status: string): string {
  return status
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

/**
 * Parse currency string to number
 */
export function parseCurrency(currencyString: string): number {
  const cleaned = currencyString.replace(/[^0-9.-]/g, '')
  return parseFloat(cleaned) || 0
}

/**
 * Parse date string to Date object
 */
export function parseDate(dateString: string): Date | null {
  if (!dateString) return null

  const date = new Date(dateString)
  return isNaN(date.getTime()) ? null : date
}

/**
 * Format invoice number with padding
 */
export function formatInvoiceNumber(prefix: string, number: number, padding: number = 6): string {
  return `${prefix}${number.toString().padStart(padding, '0')}`
}

/**
 * Format tax rate
 */
export function formatTaxRate(rate: number): string {
  return `${rate}%`
}

/**
 * Format discount
 */
export function formatDiscount(amount: number, type: 'percentage' | 'fixed' = 'fixed'): string {
  if (type === 'percentage') {
    return `${amount}%`
  }
  return formatCurrency(amount)
}

/**
 * Format boolean as Yes/No
 */
export function formatBoolean(value: boolean): string {
  return value ? 'Yes' : 'No'
}

/**
 * Format array as comma-separated list
 */
export function formatList(items: string[], maxItems?: number): string {
  if (maxItems && items.length > maxItems) {
    const visible = items.slice(0, maxItems)
    const remaining = items.length - maxItems
    return `${visible.join(', ')} +${remaining} more`
  }
  return items.join(', ')
}

/**
 * Format credit/debit for accounting
 */
export function formatAccountingAmount(amount: number, type: 'debit' | 'credit'): string {
  const formatted = formatCurrency(Math.abs(amount))
  return type === 'debit' ? formatted : `(${formatted})`
}

/**
 * Format range
 */
export function formatRange(min: number, max: number, unit?: string): string {
  const unitStr = unit ? ` ${unit}` : ''
  return `${formatNumber(min)}${unitStr} - ${formatNumber(max)}${unitStr}`
}
