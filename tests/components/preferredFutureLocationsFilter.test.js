import { describe, it, expect } from 'vitest'
import { filterLocationOptions } from '../../src/components/onboarding/PreferredFutureLocations'

describe('filterLocationOptions', () => {
  const cities = ['Austin', 'Dallas', 'Houston', 'San Antonio']

  it('prefix-filters while typing', () => {
    expect(filterLocationOptions(cities, 'Ho')).toEqual(['Houston', 'Others'])
  })

  it('shows the full list when the query exactly matches a selected city', () => {
    expect(filterLocationOptions(cities, 'Austin')).toEqual([
      'Austin',
      'Dallas',
      'Houston',
      'San Antonio',
      'Others',
    ])
  })

  it('is case-insensitive for exact-match browse mode', () => {
    expect(filterLocationOptions(cities, 'austin').length).toBe(cities.length + 1)
  })
})
