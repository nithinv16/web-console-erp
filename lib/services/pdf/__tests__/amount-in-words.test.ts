import { amountInWords, integerToIndianWords } from '../amount-in-words'

describe('amountInWords (Indian numbering)', () => {
  it.each([
    [0, 'Rupees Zero Only'],
    [1, 'Rupees One Only'],
    [15, 'Rupees Fifteen Only'],
    [21, 'Rupees Twenty-One Only'],
    [100, 'Rupees One Hundred Only'],
    [1000, 'Rupees One Thousand Only'],
    [99999, 'Rupees Ninety-Nine Thousand Nine Hundred Ninety-Nine Only'],
    [100000, 'Rupees One Lakh Only'],
    [1050000, 'Rupees Ten Lakh Fifty Thousand Only'],
    [10000000, 'Rupees One Crore Only'],
    [
      123456789,
      'Rupees Twelve Crore Thirty-Four Lakh Fifty-Six Thousand Seven Hundred Eighty-Nine Only',
    ],
    [1000000000, 'Rupees One Hundred Crore Only'],
  ])('%s -> %s', (amount, words) => {
    expect(amountInWords(amount)).toBe(words)
  })

  it('spells rupees and paise', () => {
    expect(amountInWords(123456.78)).toBe(
      'Rupees One Lakh Twenty-Three Thousand Four Hundred Fifty-Six and Seventy-Eight Paise Only'
    )
    expect(amountInWords(10.5)).toBe('Rupees Ten and Fifty Paise Only')
  })

  it('handles paise-only and float noise', () => {
    expect(amountInWords(0.05)).toBe('Five Paise Only')
    // 0.1 + 0.2 is 0.30000000000000004 in floating point; it must still read as thirty paise.
    expect(amountInWords(0.1 + 0.2)).toBe('Thirty Paise Only')
  })

  it('handles negatives (credit notes) and bad input', () => {
    expect(amountInWords(-250)).toBe('Minus Rupees Two Hundred Fifty Only')
    expect(amountInWords('1180')).toBe('Rupees One Thousand One Hundred Eighty Only')
    expect(amountInWords(NaN)).toBe('Rupees Zero Only')
    expect(amountInWords(null)).toBe('Rupees Zero Only')
  })

  it('integerToIndianWords returns empty for zero', () => {
    expect(integerToIndianWords(0)).toBe('')
  })
})
