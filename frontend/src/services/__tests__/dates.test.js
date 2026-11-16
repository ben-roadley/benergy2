import { describe, expect, it } from 'vitest'
import { parseLocalDate, formatLocalDate } from '../dates'

describe('profile calendar dates', () => {
  it('serializes the selected local day without converting to UTC', () => {
    expect(formatLocalDate(new Date(1990, 0, 15))).toBe('1990-01-15')
    expect(formatLocalDate(new Date(2024, 1, 29))).toBe('2024-02-29')
  })

  it('loads API dates at local midnight and round-trips the same day', () => {
    const date = parseLocalDate('1990-01-15')
    expect(date.getFullYear()).toBe(1990)
    expect(date.getMonth()).toBe(0)
    expect(date.getDate()).toBe(15)
    expect(date.getHours()).toBe(0)
    expect(formatLocalDate(date)).toBe('1990-01-15')
  })

  it('keeps an unset date nullable', () => {
    expect(parseLocalDate(null)).toBeNull()
    expect(formatLocalDate(null)).toBeNull()
  })
})
