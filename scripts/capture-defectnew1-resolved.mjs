/**
 * Live-test + screenshot the defects fixed on feature/defectnew1 in this session:
 * 1) Admin incomplete-profile Nudge contact action
 * 2) Identity DOB max-age (rejects ~300 years ago)
 *
 * Screenshots land in Downloads/<folder>/ named by Azure defect id when provided.
 *
 * Usage:
 *   node scripts/capture-defectnew1-resolved.mjs
 *   $env:DEFECT_INCOMPLETE_ID="NNNN"; $env:DEFECT_DOB_ID="NNNN"; node ...
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { chromium } from '@playwright/test'
import { FRONTEND_PORT } from '../src/config/ports.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.SMOKE_BASE_URL || `http://127.0.0.1:${FRONTEND_PORT}`
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL || 'admin@socialpairly.com'
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD || 'Admin@123'
const DOWNLOADS = process.env.USERPROFILE
  ? path.join(process.env.USERPROFILE, 'Downloads')
  : path.join('C:', 'Users', 'SubhamT.Dev.admin', 'Downloads')
const OUT_DIR = path.join(
  DOWNLOADS,
  process.env.DEFECT_SHOT_FOLDER || 'defectnew1-resolved-ss',
)

const ID_INCOMPLETE = process.env.DEFECT_INCOMPLETE_ID || 'Incomplete-profile'
const ID_DOB = process.env.DEFECT_DOB_ID || 'DateOfBirth-can-be-back-as-300-in-the-past'

function uniqueEmail(prefix) {
  return `${prefix}.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 7)}@example.com`
}

function uniquePhone() {
  const n = Math.floor(1_000_0000 + Math.random() * 8_999_9999)
  return `+1555${String(n).slice(0, 7)}`
}

async function waitForBackend(page, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await page.request.get(`${BASE}/api/auth/phone-country-codes`)
      if (res.ok()) return
    } catch {
      // retry
    }
    await page.waitForTimeout(1500)
  }
  throw new Error('Backend not reachable via UI proxy')
}

async function loginUi(page, email, password) {
  await page.goto(`${BASE}/signin`, { waitUntil: 'domcontentloaded' })
  await page.fill('input[name="email"], input[type="email"]', email)
  await page.fill('input[name="password"], input[type="password"]', password)
  await Promise.all([
    page.waitForURL((url) => !url.pathname.includes('/signin'), { timeout: 30000 }).catch(() => null),
    page.click('button[type="submit"]'),
  ])
  await page.waitForTimeout(800)
}

async function registerMember(page) {
  const email = uniqueEmail('incomplete')
  const password = 'SmokeTest@12345'
  const phoneNumber = uniquePhone()
  const register = await page.request.post(`${BASE}/api/auth/register`, {
    data: {
      firstName: 'Incomplete',
      lastName: 'Nudgee',
      email,
      phoneNumber,
      password,
      confirmPassword: password,
      address: 'Defect Capture',
      is18OrOlder: true,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsent: true,
      marketingConsent: false,
    },
  })
  if (!register.ok()) {
    throw new Error(`register failed ${register.status()}: ${await register.text()}`)
  }
  return { email, password, ...(await register.json()) }
}

async function captureAdminNudge(page, results) {
  const member = await registerMember(page)
  await loginUi(page, ADMIN_EMAIL, ADMIN_PASSWORD)
  await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.dashboard-users-table, table.dashboard-table', { timeout: 30000 })

  // Prefer the newly registered incomplete user if visible; else any Incomplete row.
  const incompleteBadge = page.locator('.dashboard-users-table .badge-no, .dashboard-badge.badge-no').filter({ hasText: 'Incomplete' }).first()
  await incompleteBadge.waitFor({ timeout: 20000 })

  const row = page.locator('tr', { has: incompleteBadge }).first()
  await row.scrollIntoViewIfNeeded()
  const nudgeBtn = row.locator('[data-testid="admin-nudge-profile"], button.btn-dashboard-nudge')
  await nudgeBtn.waitFor({ timeout: 10000 })

  const tableShot = path.join(OUT_DIR, `${ID_INCOMPLETE}-nudge-button.png`)
  await page.screenshot({ path: tableShot, fullPage: true })
  results.push({ id: ID_INCOMPLETE, file: tableShot, step: 'nudge-button-visible' })

  await nudgeBtn.click()
  await page.waitForSelector('#profile-nudge-title, [data-testid="admin-nudge-send"]', { timeout: 10000 })
  await page.fill('#profile-nudge-note', 'Please finish your SocialPairly registration so we can match you.')
  const modalShot = path.join(OUT_DIR, `${ID_INCOMPLETE}-nudge-modal.png`)
  await page.screenshot({ path: modalShot, fullPage: false })
  results.push({ id: ID_INCOMPLETE, file: modalShot, step: 'nudge-modal' })

  await page.click('[data-testid="admin-nudge-send"]')
  await page.waitForSelector('.alert-success, .alert-error', { timeout: 20000 })
  const resultShot = path.join(OUT_DIR, `${ID_INCOMPLETE}-nudge-sent.png`)
  await page.screenshot({ path: resultShot, fullPage: true })
  results.push({
    id: ID_INCOMPLETE,
    file: resultShot,
    step: 'nudge-sent',
    memberEmail: member.email,
  })
}

async function captureDobMaxAge(page, results) {
  const email = uniqueEmail('dobmax')
  const password = 'SmokeTest@12345'
  const phoneNumber = uniquePhone()
  const register = await page.request.post(`${BASE}/api/auth/register`, {
    data: {
      firstName: 'Dob',
      lastName: 'MaxAge',
      email,
      phoneNumber,
      password,
      confirmPassword: password,
      address: 'DOB Capture',
      is18OrOlder: true,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsent: true,
      marketingConsent: false,
    },
  })
  if (!register.ok()) {
    throw new Error(`register failed ${register.status()}: ${await register.text()}`)
  }
  const auth = await register.json()
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.evaluate(({ token, userJson }) => {
    if (token) localStorage.setItem('token', token)
    if (userJson) localStorage.setItem('user', userJson)
    localStorage.setItem('sp_phone_verify_remind_later', '1')
  }, {
    token: auth.token || auth.accessToken || auth.jwt || '',
    userJson: auth.user ? JSON.stringify(auth.user) : '',
  })
  // Prefer cookie/auth from API login if register didn't return token
  if (!auth.token && !auth.accessToken && !auth.jwt) {
    await loginUi(page, email, password)
    await page.evaluate(() => localStorage.setItem('sp_phone_verify_remind_later', '1'))
  }
  await page.goto(`${BASE}/onboarding/identity`, { waitUntil: 'networkidle' })

  // Dismiss phone verify overlay if present
  await page.evaluate(() => localStorage.setItem('sp_phone_verify_remind_later', '1'))
  const later = page.getByRole('button', { name: /remind me later|skip|later/i }).first()
  if (await later.isVisible({ timeout: 2000 }).catch(() => false)) {
    await later.click({ force: true }).catch(() => null)
  }
  await page.locator('.phone-verify-overlay').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => null)
  await page.evaluate(() => {
    document.querySelectorAll('.phone-verify-overlay').forEach((el) => el.remove())
  })

  const dobHeader = page.locator('#ob-acc-header-dob').first()
  if (await dobHeader.count()) {
    const expanded = await dobHeader.getAttribute('aria-expanded')
    if (expanded !== 'true') await dobHeader.click({ force: true })
  }

  const dobInput = page.locator('input[name="dateOfBirth"]')
  await dobInput.waitFor({ timeout: 20000 })
  const threeHundredYearsAgo = `${new Date().getFullYear() - 300}-01-01`
  await dobInput.fill(threeHundredYearsAgo)
  await dobInput.blur()

  // Trigger validation via Save Later / Continue if needed
  const saveBtn = page.getByRole('button', { name: /save|continue/i }).first()
  if (await saveBtn.count()) {
    await saveBtn.click().catch(() => null)
  }
  await page.waitForTimeout(500)

  const errorText = await page.locator('.ob-field-error, [data-error-key="dateOfBirth"], .field-error').first().textContent().catch(() => '')
  const bounds = await dobInput.evaluate((el) => ({ min: el.min, max: el.max, value: el.value }))

  const shot = path.join(OUT_DIR, `${ID_DOB}-max-age-rejected.png`)
  await page.locator('#ob-acc-dob, .ob-grid, form').first().scrollIntoViewIfNeeded().catch(() => null)
  await page.screenshot({ path: shot, fullPage: true })
  results.push({
    id: ID_DOB,
    file: shot,
    step: 'max-age-rejected',
    errorText: (errorText || '').trim(),
    bounds,
    value: threeHundredYearsAgo,
  })
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const results = []
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } })

  try {
    await waitForBackend(page)
    await captureAdminNudge(page, results)
    await captureDobMaxAge(page, results)
  } finally {
    await browser.close()
  }

  const summary = {
    outDir: OUT_DIR,
    base: BASE,
    capturedAt: new Date().toISOString(),
    idSources: {
      incomplete: process.env.DEFECT_INCOMPLETE_ID
        ? 'DEFECT_INCOMPLETE_ID env'
        : 'fallback evidence name (set DEFECT_INCOMPLETE_ID to Azure numeric id)',
      dob: process.env.DEFECT_DOB_ID
        ? 'DEFECT_DOB_ID env'
        : 'fallback evidence name (set DEFECT_DOB_ID to Azure numeric id)',
    },
    results,
  }
  fs.writeFileSync(path.join(OUT_DIR, 'RESULTS.json'), JSON.stringify(summary, null, 2))
  const md = [
    '# Defectnew1 resolved screenshots',
    '',
    `Captured: ${summary.capturedAt}`,
    `Folder: ${OUT_DIR}`,
    '',
    '| Defect id | Step | File |',
    '|---|---|---|',
    ...results.map((r) => `| ${r.id} | ${r.step} | ${path.basename(r.file)} |`),
    '',
    'Set `DEFECT_INCOMPLETE_ID` / `DEFECT_DOB_ID` to Azure Board numeric IDs to rename.',
    '',
  ].join('\n')
  fs.writeFileSync(path.join(OUT_DIR, 'RESULTS.md'), md)
  console.log(JSON.stringify(summary, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
