/**
 * Admin Media Center user search: matches a media row by the owner's name, email or user ID.
 * Accepts prefixes such as "#12", "id: 12", "user 12" and "email: a@b.com".
 */
export function matchesUserSearch(item, rawQuery) {
  const q = String(rawQuery ?? '').trim().toLowerCase()
  if (!q) return true

  const userId = item?.userId == null ? '' : String(item.userId)
  const userName = String(item?.userName || '').toLowerCase()
  const userEmail = String(item?.userEmail || '').trim().toLowerCase()

  // Email is checked against the raw query first so addresses like "user@x.com" are not mangled by prefix stripping.
  const emailQuery = q.replace(/^e-?mail\s*[:=]?\s*/, '').trim()
  if (userEmail && (userEmail.includes(q) || (emailQuery && userEmail.includes(emailQuery)))) return true

  const stripped = q
    .replace(/^#/, '')
    .replace(/^id\s*[:=]?\s*/, '')
    .replace(/^user\s*[:=]?\s*/, '')
    .trim()

  if (userName.includes(q) || (stripped && userName.includes(stripped))) return true
  if (userId && stripped && (userId === stripped || userId.includes(stripped))) return true
  return false
}
