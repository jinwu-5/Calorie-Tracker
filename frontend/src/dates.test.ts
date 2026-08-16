import { describe, expect, it } from 'vitest'
import { formatDayHeading, localDayOf, nowForInput, toLocalInput, toUtcIso } from './dates'

describe('localDayOf', () => {
  it('uses the local calendar day, not the UTC one', () => {
    // 02:20Z is the previous evening in any timezone behind UTC. Slicing the
    // ISO string would file this under the wrong day and the entry would not
    // match any of the day headings the API sent.
    const iso = '2026-08-07T02:20:00Z'
    const expected = new Date(iso)
    const day = localDayOf(iso)

    expect(day).toBe(
      `${expected.getFullYear()}-${String(expected.getMonth() + 1).padStart(2, '0')}-${String(
        expected.getDate(),
      ).padStart(2, '0')}`,
    )
  })

  it('pads single-digit months and days', () => {
    expect(localDayOf(new Date(2026, 0, 5, 12).toISOString())).toBe('2026-01-05')
  })
})

describe('datetime-local conversion', () => {
  it('round-trips a timestamp', () => {
    const iso = '2026-06-15T18:30:00Z'
    // Compare instants: toISOString() adds milliseconds.
    expect(new Date(toUtcIso(toLocalInput(iso))).getTime()).toBe(new Date(iso).getTime())
  })

  it('produces a value the input element accepts', () => {
    expect(toLocalInput('2026-06-15T18:30:00Z')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    expect(nowForInput()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  })

  it('interprets the input value as local time', () => {
    const local = '2026-06-15T09:00'
    expect(new Date(toUtcIso(local)).getHours()).toBe(9)
  })
})

describe('formatDayHeading', () => {
  const isoDay = (offsetDays: number) => {
    const d = new Date()
    d.setDate(d.getDate() - offsetDays)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`
  }

  it('names today and yesterday', () => {
    expect(formatDayHeading(isoDay(0))).toBe('Today')
    expect(formatDayHeading(isoDay(1))).toBe('Yesterday')
  })

  it('spells out older days', () => {
    const heading = formatDayHeading(isoDay(5))
    expect(heading).not.toBe('Today')
    expect(heading).not.toBe('Yesterday')
    expect(heading).toMatch(/day/i)
  })
})
