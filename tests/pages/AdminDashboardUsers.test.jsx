import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { apiGetMock, useAuthMock } = vi.hoisted(() => ({
  apiGetMock: vi.fn(),
  useAuthMock: vi.fn(),
}))

vi.mock('../../src/api/axios', () => ({
  default: {
    get: (...args) => apiGetMock(...args),
    post: vi.fn(),
    patch: vi.fn(),
  },
}))

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => useAuthMock(),
}))

vi.mock('../../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, toggleTheme: vi.fn() }),
}))

import AdminDashboard from '../../src/pages/AdminDashboard'

const stats = {
  totalUsers: 4,
  completedProfiles: 2,
  incompleteProfiles: 2,
  newUsersLast7Days: 1,
  totalQuestions: 5,
  totalAdmins: 1,
  registrationsByDay: [],
  profileCompletion: [],
  usersByRole: [],
  answerDistribution: {},
}

const users = [
  {
    id: 24,
    firstName: 'Rahul',
    lastName: 'Seena',
    email: 'seenarahul001@gmail.com',
    phoneNumber: '+919999887333',
    role: 'USER',
    employeeRole: null,
    profileCompleted: true,
    subscriptionDetails: 'Unsubscribed',
    createdAt: '2026-08-14T00:00:00',
  },
  {
    id: 6,
    firstName: 'Subham',
    lastName: 'Shaw',
    email: 'subhu789123@gmail.com',
    phoneNumber: '5812388732',
    role: 'USER',
    employeeRole: null,
    profileCompleted: false,
    subscriptionDetails: 'Unsubscribed',
    createdAt: '2026-07-09T00:00:00',
  },
  {
    id: 1,
    firstName: 'System',
    lastName: 'Admin',
    email: 'admin@socialpairly.com',
    phoneNumber: '0000000000',
    role: 'ADMIN',
    employeeRole: 'SUPER_ADMIN',
    profileCompleted: true,
    subscriptionDetails: 'Unsubscribed',
    createdAt: '2026-07-06T00:00:00',
  },
  {
    id: 12,
    firstName: 'Rohan',
    lastName: 'Tomar',
    email: 'romerrohan001@gmail.com',
    phoneNumber: '+919999888822',
    role: 'USER',
    employeeRole: null,
    profileCompleted: true,
    subscriptionDetails: 'Subscribed',
    createdAt: '2026-07-19T00:00:00',
  },
]

describe('Admin dashboard users table', () => {
  beforeEach(() => {
    localStorage.clear()
    apiGetMock.mockReset()
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    useAuthMock.mockReturnValue({
      user: {
        id: 1,
        email: 'admin@socialpairly.com',
        role: 'ADMIN',
        employeeRole: 'SUPER_ADMIN',
        allowedDashboards: ['DASHBOARD'],
      },
      logout: vi.fn(),
    })
    apiGetMock.mockImplementation((url) => {
      if (url === '/admin/stats') return Promise.resolve({ data: stats })
      if (url === '/admin/users') return Promise.resolve({ data: users })
      if (url === '/admin/users/24/profile') {
        return Promise.resolve({
          data: {
            userId: 24,
            displayName: 'Rahul Seena',
            email: 'seenarahul001@gmail.com',
            phoneNumber: '+919999887333',
            photos: [],
            sections: [],
            subscription: { subscribed: false },
            userTokens: 6543,
          },
        })
      }
      return Promise.resolve({ data: {} })
    })
  })

  async function renderDashboard() {
    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: /members \(3\)/i })).toBeInTheDocument()
  }

  it('keeps members separate from employees and searches both tables', async () => {
    const user = userEvent.setup()
    await renderDashboard()

    expect(screen.getByText('Rahul Seena')).toBeInTheDocument()
    expect(screen.queryByText('System Admin')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('admin-users-toggle-staff'))
    expect(await screen.findByRole('heading', { name: /employees & special access \(1\)/i })).toBeInTheDocument()
    expect(screen.getByText('System Admin')).toBeInTheDocument()
    expect(screen.queryByText('Rahul Seena')).not.toBeInTheDocument()

    await user.type(screen.getByTestId('admin-users-search'), 'admin@socialpairly.com')
    expect(screen.getByText('System Admin')).toBeInTheDocument()

    await user.click(screen.getByTestId('admin-users-toggle-members'))
    expect(screen.getByText('No users match your search or filters.')).toBeInTheDocument()
  })

  it('searches members by name, email, user ID, and phone', async () => {
    const user = userEvent.setup()
    await renderDashboard()
    const search = screen.getByTestId('admin-users-search')

    await user.type(search, 'Rahul Seena')
    expect(screen.getByText('Rahul Seena')).toBeInTheDocument()
    expect(screen.queryByText('Subham Shaw')).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, '24')
    expect(screen.getByText('seenarahul001@gmail.com')).toBeInTheDocument()

    await user.clear(search)
    await user.type(search, '5812388732')
    expect(screen.getByText('Subham Shaw')).toBeInTheDocument()
    expect(screen.queryByText('Rahul Seena')).not.toBeInTheDocument()
  })

  it('filters members by profile and subscription', async () => {
    const user = userEvent.setup()
    await renderDashboard()

    expect(screen.queryByTestId('admin-users-profile-column-filter')).not.toBeInTheDocument()
    expect(screen.queryByTestId('admin-users-subscription-column-filter')).not.toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Subscription' })).toBeInTheDocument()

    await user.selectOptions(screen.getByTestId('admin-users-profile-filter'), 'incomplete')
    expect(screen.getByText('Subham Shaw')).toBeInTheDocument()
    expect(screen.queryByText('Rahul Seena')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByTestId('admin-users-profile-filter'), 'all')
    await user.selectOptions(screen.getByTestId('admin-users-subscription-filter'), 'subscribed')
    expect(screen.getByText('Rohan Tomar')).toBeInTheDocument()
    expect(screen.queryByText('Rahul Seena')).not.toBeInTheDocument()
  })

  it('hides subscription column and filter for employees', async () => {
    const user = userEvent.setup()
    await renderDashboard()

    await user.click(screen.getByTestId('admin-users-toggle-staff'))
    expect(await screen.findByRole('heading', { name: /employees & special access \(1\)/i })).toBeInTheDocument()
    expect(screen.queryByTestId('admin-users-subscription-filter')).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Subscription' })).not.toBeInTheDocument()
    expect(screen.getByTestId('admin-users-profile-filter')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByText('System Admin')).toBeInTheDocument()
  })

  it('opens the full profile popup when a user row is clicked', async () => {
    const user = userEvent.setup()
    await renderDashboard()

    await user.click(screen.getByRole('row', { name: /view details for rahul seena/i }))
    const dialog = await screen.findByRole('dialog', { name: /member profile/i })
    expect(within(dialog).getByText('Rahul Seena')).toBeInTheDocument()
    expect(within(dialog).getByText(/user id: 24/i)).toBeInTheDocument()
    expect(apiGetMock).toHaveBeenCalledWith('/admin/users/24/profile')
  })

  it('keeps the nudge action from opening the profile popup', async () => {
    const user = userEvent.setup()
    await renderDashboard()

    await user.click(screen.getByTestId('admin-nudge-profile'))
    expect(await screen.findByRole('heading', { name: /nudge incomplete profile/i })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: /member profile/i })).not.toBeInTheDocument()
  })
})
