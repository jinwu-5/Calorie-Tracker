import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('calorie-tracker-token', 'test-token')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
