/**
 * Admin dashboard user-table helpers: member vs staff split, and search
 * across email, user ID, full name, and phone number.
 */

export function isSpecialAccessUser(user) {
    if (!user) return false
    if (String(user.role || '').toUpperCase() === 'ADMIN') return true
    return Boolean(String(user.employeeRole || '').trim())
}

function digitsOnly(value) {
    return String(value || '').replace(/\D/g, '')
}

/**
 * Match a dashboard user row by email, user ID, full name, or phone.
 * Accepts prefixes such as "#12", "id: 12", "email: a@b.com", and "phone: 999".
 */
export function matchesAdminUserSearch(user, rawQuery) {
    const q = String(rawQuery ?? '').trim().toLowerCase()
    if (!q) return true

    const email = String(user?.email || '').trim().toLowerCase()
    const first = String(user?.firstName || '').trim().toLowerCase()
    const last = String(user?.lastName || '').trim().toLowerCase()
    const display = String(user?.displayName || '').trim().toLowerCase()
    const preferred = String(user?.preferredName || '').trim().toLowerCase()
    const fullName = [first, last].filter(Boolean).join(' ')
    const userId = user?.id == null ? '' : String(user.id)
    const phone = String(user?.phoneNumber || '').trim().toLowerCase()
    const phoneDigits = digitsOnly(phone)
    const queryDigits = digitsOnly(q)

    const stripped = q
        .replace(/^#/, '')
        .replace(/^id\s*[:=]?\s*/, '')
        .replace(/^user\s*[:=]?\s*/, '')
        .replace(/^e-?mail\s*[:=]?\s*/, '')
        .replace(/^phone\s*[:=]?\s*/, '')
        .trim() || q

    const looksLikeEmail = q.includes('@') || stripped.includes('@')
    if (looksLikeEmail) {
        return Boolean(email && (email.includes(q) || email.includes(stripped)))
    }

    if (email && (email.includes(q) || email.includes(stripped))) return true
    if (fullName && (fullName.includes(q) || fullName.includes(stripped))) return true
    if (first.includes(q) || last.includes(q) || display.includes(q) || preferred.includes(q)) return true
    if (stripped && (first.includes(stripped) || last.includes(stripped) || display.includes(stripped))) return true
    if (userId && (/^\d+$/.test(stripped) ? userId === stripped : (userId === stripped || userId.includes(stripped) || userId === q))) return true
    if (phone && (phone.includes(q) || phone.includes(stripped))) return true

    const queryHasLetters = /[a-z]/i.test(q)
    if (!queryHasLetters && queryDigits.length >= 3 && phoneDigits.includes(queryDigits)) return true
    return false
}

export function matchesProfileFilter(user, profileFilter) {
    if (!profileFilter || profileFilter === 'all') return true
    if (profileFilter === 'complete') return Boolean(user?.profileCompleted)
    if (profileFilter === 'incomplete') return !user?.profileCompleted
    return true
}

export function matchesSubscriptionFilter(user, subscriptionFilter) {
    if (!subscriptionFilter || subscriptionFilter === 'all') return true
    const subscribed = user?.subscriptionDetails === 'Subscribed'
    if (subscriptionFilter === 'subscribed') return subscribed
    if (subscriptionFilter === 'unsubscribed') return !subscribed
    return true
}
