import { describe, it, expect } from 'vitest'
import { matchesIdentityDocSearch } from '../../src/pages/AdminIdentityDocuments'

const group = {
  userId: 42,
  displayName: 'Alex Rivera',
  firstName: 'Alex',
  lastName: 'Rivera',
  email: 'alex.rivera@example.com',
}

describe('matchesIdentityDocSearch', () => {
  it('matches by email (full, partial, email: prefix)', () => {
    expect(matchesIdentityDocSearch(group, 'alex.rivera@example.com')).toBe(true)
    expect(matchesIdentityDocSearch(group, 'rivera@example')).toBe(true)
    expect(matchesIdentityDocSearch(group, 'email:alex.rivera@example.com')).toBe(true)
    expect(matchesIdentityDocSearch(group, 'email: rivera@')).toBe(true)
  })

  it('matches by name and user id', () => {
    expect(matchesIdentityDocSearch(group, 'Alex')).toBe(true)
    expect(matchesIdentityDocSearch(group, '42')).toBe(true)
    expect(matchesIdentityDocSearch(group, 'id:42')).toBe(true)
  })

  it('rejects unrelated queries', () => {
    expect(matchesIdentityDocSearch(group, 'nobody@elsewhere.test')).toBe(false)
    expect(matchesIdentityDocSearch(group, '99')).toBe(false)
  })
})
