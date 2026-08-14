/** Mirrors the backend's response schemas. */

export type Role = 'user' | 'admin'

export type User = {
  id: number
  name: string
  email: string
  role: Role
  daily_calorie_limit: number
}

export type FoodEntry = {
  id: number
  user_id: number
  name: string
  calories: number
  consumed_at: string
}

export type DailySummary = {
  day: string
  total_calories: number
  entry_count: number
  limit: number
  over_limit: boolean
}

export type EntryList = {
  entries: FoodEntry[]
  daily_summaries: DailySummary[]
  daily_calorie_limit: number
}

export type FoodSuggestion = {
  name: string
  calories: number | null
  brand: string | null
  serving_description: string | null
  data_type: string | null
}

export type FoodSearch = {
  results: FoodSuggestion[]
  source: 'fdc' | 'unavailable'
  message: string | null
}

export type AdminEntry = FoodEntry & { user: User }

export type AdminEntryList = {
  entries: AdminEntry[]
  total: number
  limit: number
  offset: number
}

export type Report = {
  window_days: number
  period_start: string
  period_end: string
  entry_counts: {
    last_7_days: number
    previous_7_days: number
    difference: number
    percent_change: number | null
  }
  average_calories_per_user: number
  average_calories_per_user_per_day: number
  per_user: {
    user_id: number
    user_name: string
    total_calories: number
    entry_count: number
    average_calories_per_day: number
  }[]
}
