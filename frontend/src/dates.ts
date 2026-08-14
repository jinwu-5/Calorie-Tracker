/**
 * Date helpers.
 *
 * The API sends and receives UTC ISO strings, but the form uses
 * `<input type="datetime-local">`, which works in the browser's local time and
 * has no timezone suffix. These convert between the two.
 */

/** UTC ISO string -> "YYYY-MM-DDTHH:mm" for a datetime-local input. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso)
  const offsetMs = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16)
}

/** "YYYY-MM-DDTHH:mm" from a datetime-local input -> UTC ISO string. */
export function toUtcIso(localValue: string): string {
  return new Date(localValue).toISOString()
}

/** Now, formatted for a datetime-local input. */
export function nowForInput(): string {
  return toLocalInput(new Date().toISOString())
}

/**
 * The local calendar day of a UTC instant, as "YYYY-MM-DD".
 *
 * Used to match entries to the day summaries the API returns. Slicing the ISO
 * string instead would use the UTC day, so a late dinner would land under
 * tomorrow's heading.
 */
export function localDayOf(iso: string): string {
  const date = new Date(iso)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** "2026-08-12" -> "Wednesday, 12 August". Today and yesterday are named. */
export function formatDayHeading(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  const target = new Date(year, month - 1, date)

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dayMs = 86_400_000
  const daysApart = Math.round((today.getTime() - target.getTime()) / dayMs)

  if (daysApart === 0) return 'Today'
  if (daysApart === 1) return 'Yesterday'

  return target.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}
