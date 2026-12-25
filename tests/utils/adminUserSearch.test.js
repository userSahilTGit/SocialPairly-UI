import { describe, expect, it } from 'vitest'
import {
  isSpecialAccessUser,
  matchesAdminUserSearch,
  matchesProfileFilter,
  matchesSubscriptionFilter,
} from '../../src/utils/adminUserSearch'

const member = {
  id: 24,
  firstName: 'Rahul',
  lastName: 'Seena',
  displayName: 'Rahul',
  email: 'seenarahul001@gmail.com',
  phoneNumber: '+919999887333',
  role: 'USER',
  employeeRole: null,
  profileCompleted: true,
  subscriptionDetails: 'Unsubscribed',
}

describe('isSpecialAccessUser', () => {
  it('treats ADMIN role and staff assignments as special access', () => {
    expect(isSpecialAccessUser({ role: 'ADMIN' })).toBe(true)
    expect(isSpecialAccessUser({ role: 'USER', employeeRole: 'TESTER' })).toBe(true)
    expect(isSpecialAccessUser(member)).toBe(false)
  })
})

describe('matchesAdminUserSearch', () => {
  it('matches email, user ID, full name, and phone', () => {
    expect(matchesAdminUserSearch(member, 'seenarahul001@gmail.com')).toBe(true)
    expect(matchesAdminUserSearch(member, '24')).toBe(true)
    expect(matchesAdminUserSearch({ ...member, id: 124, email: 'other@example.com', phoneNumber: '5550001111' }, '24')).toBe(false)
    expect(matchesAdminUserSearch(member, 'Rahul Seena')).toBe(true)
    expect(matchesAdminUserSearch(member, '9999887')).toBe(true)
    expect(matchesAdminUserSearch(member, '+91 99998 87333')).toBe(true)
  })

  it('rejects unrelated queries and allows empty search', () => {
    expect(matchesAdminUserSearch(member, '')).toBe(true)
    expect(matchesAdminUserSearch(member, 'nobody@elsewhere.test')).toBe(false)
    expect(matchesAdminUserSearch(member, 'Priya')).toBe(false)
    expect(matchesAdminUserSearch({
      ...member,
      email: 'other@example.com',
      phoneNumber: '+1-5554143001',
    }, 'seenarahul001@gmail.com')).toBe(false)
  })
})

describe('column filters', () => {
  it('filters by profile completion and subscription', () => {
    expect(matchesProfileFilter(member, 'complete')).toBe(true)
    expect(matchesProfileFilter(member, 'incomplete')).toBe(false)
    expect(matchesSubscriptionFilter(member, 'unsubscribed')).toBe(true)
    expect(matchesSubscriptionFilter(member, 'subscribed')).toBe(false)
  })
})
