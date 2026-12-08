import { describe, it, expect } from 'vitest'
import { matchesUserSearch } from '../../src/utils/mediaModerationSearch'

const item = { userId: 42, userName: 'Priya Sharma', userEmail: 'Priya.Sharma@Example.com' }

describe('matchesUserSearch', () => {
  it('matches everything on an empty query', () => {
    expect(matchesUserSearch(item, '')).toBe(true)
    expect(matchesUserSearch(item, '   ')).toBe(true)
    expect(matchesUserSearch(item, undefined)).toBe(true)
  })

  it('matches by name (case-insensitive)', () => {
    expect(matchesUserSearch(item, 'priya')).toBe(true)
    expect(matchesUserSearch(item, 'SHARMA')).toBe(true)
    expect(matchesUserSearch(item, 'rahul')).toBe(false)
  })

  it('matches by full or partial email, case-insensitive', () => {
    expect(matchesUserSearch(item, 'priya.sharma@example.com')).toBe(true)
    expect(matchesUserSearch(item, 'PRIYA.SHARMA@EXAMPLE.COM')).toBe(true)
    expect(matchesUserSearch(item, '@example.com')).toBe(true)
    expect(matchesUserSearch(item, 'email: priya.sharma@example.com')).toBe(true)
    expect(matchesUserSearch(item, 'other@example.com')).toBe(false)
  })

  it('does not break emails that start with the words "id" or "user"', () => {
    const idUser = { userId: 7, userName: 'Idris', userEmail: 'idris@example.com' }
    const userUser = { userId: 8, userName: 'Sam', userEmail: 'user.one@example.com' }
    expect(matchesUserSearch(idUser, 'idris@example.com')).toBe(true)
    expect(matchesUserSearch(userUser, 'user.one@example.com')).toBe(true)
  })

  it('matches by user ID with optional prefixes', () => {
    expect(matchesUserSearch(item, '42')).toBe(true)
    expect(matchesUserSearch(item, '#42')).toBe(true)
    expect(matchesUserSearch(item, 'id: 42')).toBe(true)
    expect(matchesUserSearch(item, 'user 42')).toBe(true)
    expect(matchesUserSearch(item, '99')).toBe(false)
  })

  it('handles rows without an email', () => {
    expect(matchesUserSearch({ userId: 1, userName: 'No Mail' }, 'a@b.com')).toBe(false)
    expect(matchesUserSearch({ userId: 1, userName: 'No Mail' }, 'no mail')).toBe(true)
  })
})
