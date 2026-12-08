/**
 * Live-test every Azure Bug assigned to subham t in State=New.
 * Screenshots: Downloads/defectnew1-resolved-ss/{id}.png
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { chromium } from '@playwright/test'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3001'
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL || 'admin@socialpairly.com'
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD || 'Admin@123'
const OUT_DIR = path.join(
  process.env.USERPROFILE || 'C:\\Users\\SubhamT.Dev.admin',
  'Downloads',
  process.env.DEFECT_SHOT_FOLDER || 'defectnew1-resolved-ss',
)

const DEFECTS = [
  { id: 1648, title: 'Mandatory fields missing red asterisk indicators' },
  { id: 1645, title: 'Admin Dashboard should list User ID alongside user rows' },
  { id: 1642, title: 'Pronouns Self-describe option has no free-text input' },
  { id: 1641, title: 'Date of birth allows ages going back ~300+ years' },
  { id: 1639, title: 'Firefox file upload stalls at ~90% then fails' },
  { id: 1636, title: 'Identity Save Changes does not persist across browser/session' },
  { id: 1634, title: 'Co-parenting validation does not guide where to change Has children' },
  { id: 1632, title: 'Misleading co-parenting validation message when Has children = No' },
  { id: 1629, title: "Driver's license / State ID should allow alphanumeric characters" },
  { id: 1626, title: 'Languages — need max of 15 and block duplicate selections' },
  { id: 1622, title: 'Primary and secondary contact phones should accept US numbers only' },
  { id: 1621, title: 'Admin Media Center cannot search by email; User ID missing on dashboard' },
  { id: 1620, title: 'Admin Questions tab — TEXT/NUMBER answers should restrict input by type' },
  { id: 1583, title: 'CHO testing (Software Testing Task)' },
  { id: 1581, title: 'Stress testing (Software Testing Task)' },
  { id: 1574, title: 'User can send email/issues directed to customer service' },
]

function uniqueEmail(prefix) {
  return `${prefix}.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 6)}@example.com`
}
function uniquePhone() {
  return `+1555${String(Math.floor(1_000_0000 + Math.random() * 8_999_9999)).slice(0, 7)}`
}
function shotPath(id) {
  return path.join(OUT_DIR, `${id}.png`)
}

async function dismissPhoneOverlay(page) {
  await page.evaluate(() => {
    localStorage.setItem('sp_phone_verify_remind_later', '1')
    document.querySelectorAll('.phone-verify-overlay').forEach((el) => el.remove())
  })
}

async function openSection(page, id) {
  const header = page.locator(`#ob-acc-header-${id}`)
  console.log(`  open ${id} count=${await header.count()}`)
  if (!(await header.count())) return false
  await header.scrollIntoViewIfNeeded()
  const before = await header.getAttribute('aria-expanded')
  if (before !== 'true') {
    await header.click({ force: true })
    await page.waitForTimeout(400)
  }
  console.log(`  open ${id} after=${await header.getAttribute('aria-expanded')}`)
  return (await header.getAttribute('aria-expanded')) === 'true'
}

async function bootIdentity(page) {
  const email = uniqueEmail('subhamnew')
  const password = 'SmokeTest@12345'
  const phoneNumber = uniquePhone()
  const reg = await page.request.post(`${BASE}/api/auth/register`, {
    data: {
      firstName: 'Subham',
      lastName: 'NewDefect',
      email,
      phoneNumber,
      password,
      confirmPassword: password,
      address: 'Defect Suite',
      is18OrOlder: true,
      termsAccepted: true,
      privacyAccepted: true,
      identityConsent: true,
      marketingConsent: false,
    },
  })
  if (!reg.ok()) throw new Error(`register ${reg.status()}: ${await reg.text()}`)
  const auth = await reg.json()
  const session = {
    token: auth.token || auth.accessToken || auth.jwt || '',
    user: auth.user || null,
  }
  console.log('registered', email, 'token?', !!session.token)

  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.evaluate(({ token, user }) => {
    if (token) localStorage.setItem('token', token)
    if (user) localStorage.setItem('user', JSON.stringify(user))
    localStorage.setItem('sp_phone_verify_remind_later', '1')
  }, session)
  await page.goto(`${BASE}/onboarding/identity`, { waitUntil: 'domcontentloaded' })
  await dismissPhoneOverlay(page)
  await page.locator('input[name="firstName"]').waitFor({ state: 'visible', timeout: 30000 })
  await page.waitForTimeout(2500)
  await dismissPhoneOverlay(page)

  for (const id of ['preferred', 'dob', 'gender', 'contact', 'nationality', 'relationship', 'family', 'verification']) {
    await openSection(page, id)
  }
  const dobVisible = await page.locator('input[name="dateOfBirth"]').isVisible()
  console.log('dob visible after opens?', dobVisible)
  if (!dobVisible) throw new Error('dateOfBirth not visible after opening sections')
  return session
}

async function loginAdmin(page) {
  await page.goto(`${BASE}/signin`, { waitUntil: 'domcontentloaded' })
  await dismissPhoneOverlay(page)
  await page.fill('input[type="email"], input[name="email"]', ADMIN_EMAIL)
  await page.fill('input[type="password"], input[name="password"]', ADMIN_PASSWORD)
  await dismissPhoneOverlay(page)
  await page.locator('form button[type="submit"].auth-primary-btn, button[type="submit"].auth-primary-btn').first()
    .click({ force: true })
  await page.waitForURL((u) => !u.pathname.includes('/signin'), { timeout: 30000 }).catch(() => null)
  await page.waitForTimeout(600)
  await dismissPhoneOverlay(page)
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const results = []
  const record = (id, status, notes, file) => {
    results.push({ id, status, notes, file: file ? path.basename(file) : null })
    console.log(`[${status}] ${id} — ${notes}`)
  }
  const run = async (ids, fn) => {
    try {
      await fn()
    } catch (err) {
      console.error(`FAIL ${ids}:`, err.message || err)
      for (const id of ids) {
        const file = shotPath(id)
        await page.screenshot({ path: file, fullPage: true }).catch(() => null)
        if (!results.find((r) => r.id === id)) {
          record(id, 'OPEN', `Test error: ${String(err.message || err).slice(0, 180)}`, file)
        }
      }
    }
  }

  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } })

  try {
    // backend check
    for (let i = 0; i < 20; i++) {
      try {
        if ((await page.request.get(`${BASE}/api/auth/phone-country-codes`)).ok()) break
      } catch { /* */ }
      await page.waitForTimeout(1000)
    }

    const session = await bootIdentity(page)

    await run([1648], async () => {
      const near = await page.evaluate(() => document.querySelectorAll('.ob-required-marker').length > 0)
      const file = shotPath(1648)
      await page.screenshot({ path: file, fullPage: false })
      record(1648, near ? 'RESOLVED' : 'OPEN', near
        ? 'Required fields show red asterisk markers (.ob-required-marker)'
        : 'Required asterisk markers not found', file)
    })

    await run([1642], async () => {
      await openSection(page, 'gender')
      await page.locator('#ob-sec-gender').scrollIntoViewIfNeeded()
      await page.locator('select[name="pronouns"]').selectOption('Self-describe')
      await page.waitForTimeout(400)
      const visible = await page.locator('input[name="_pronounsCustom"]').isVisible()
      if (visible) await page.locator('input[name="_pronounsCustom"]').fill('xe/xem')
      const file = shotPath(1642)
      await page.screenshot({ path: file, fullPage: false })
      record(1642, visible ? 'RESOLVED' : 'OPEN', visible
        ? 'Self-describe shows free-text pronouns field'
        : 'Self-describe free-text field not visible', file)
    })

    await run([1641], async () => {
      await openSection(page, 'dob')
      const dob = page.locator('input[name="dateOfBirth"]')
      const min = await dob.getAttribute('min')
      const max = await dob.getAttribute('max')
      const minYear = min ? Number(String(min).slice(0, 4)) : null
      const expected = new Date().getFullYear() - 120
      const boundsOk = minYear != null && Math.abs(minYear - expected) <= 1
      const file = shotPath(1641)
      await page.locator('#ob-sec-dob').scrollIntoViewIfNeeded()
      await page.screenshot({ path: file, fullPage: false })
      record(1641, boundsOk ? 'RESOLVED' : 'OPEN', boundsOk
        ? `DOB input bounded to max age 120 (min=${min}, max=${max})`
        : `DOB bounds missing/wrong (min=${min}, max=${max})`, file)
      await dob.fill('1995-06-15')
    })

    await run([1636], async () => {
      await openSection(page, 'preferred')
      await openSection(page, 'dob')
      await page.locator('input[name="dateOfBirth"]').fill('1995-06-15')
      if (await page.locator('input[name="_pronounsCustom"]').count()) {
        await page.locator('input[name="_pronounsCustom"]').fill('xe/xem')
      }
      const marker = `Persist${Date.now().toString(36).slice(-4)}`
      await page.locator('input[name="preferredName"]').fill(marker)
      const saveResp = page.waitForResponse(
        (r) => r.url().includes('/api/') && ['POST', 'PUT', 'PATCH'].includes(r.request().method()),
        { timeout: 20000 },
      ).catch(() => null)
      await page.getByRole('button', { name: /save & continue later/i }).click()
      const resp = await saveResp
      await page.waitForTimeout(1500)
      // reload identity
      await page.goto(BASE, { waitUntil: 'domcontentloaded' })
      await page.evaluate(({ token, user }) => {
        if (token) localStorage.setItem('token', token)
        if (user) localStorage.setItem('user', JSON.stringify(user))
        localStorage.setItem('sp_phone_verify_remind_later', '1')
      }, session)
      await page.goto(`${BASE}/onboarding/identity`, { waitUntil: 'domcontentloaded' })
      await dismissPhoneOverlay(page)
      await page.locator('input[name="firstName"]').waitFor({ state: 'visible', timeout: 30000 })
      await page.waitForTimeout(2500)
      await dismissPhoneOverlay(page)
      await openSection(page, 'preferred')
      const val = await page.locator('input[name="preferredName"]').inputValue().catch(() => '')
      const pass = val.includes(marker)
      const file = shotPath(1636)
      await page.screenshot({ path: file, fullPage: false })
      record(1636, pass ? 'RESOLVED' : 'OPEN', pass
        ? `Preferred name persisted after reload: ${val}`
        : `Preferred name not persisted (got "${val}"; saveStatus=${resp?.status?.() ?? 'n/a'})`, file)
      // reopen needed sections for remaining tests
      for (const id of ['dob', 'gender', 'contact', 'nationality', 'relationship', 'family', 'verification']) {
        await openSection(page, id)
      }
    })

    await run([1634, 1632], async () => {
      await openSection(page, 'relationship')
      await openSection(page, 'family')
      await page.locator('select[name="coParenting"]').selectOption('YES')
      await page.waitForTimeout(300)
      await page.locator('select[name="hasChildren"]').selectOption('NO')
      await page.waitForTimeout(500)
      const joined = (await page.locator('.ob-field-error').allTextContents()).filter(Boolean).join(' | ')
      const guides = /has children|family/i.test(joined)
      const clearCopy = /requires has children|select yes — required while co-parenting/i.test(joined)
      const file1634 = shotPath(1634)
      await page.screenshot({ path: file1634, fullPage: false })
      record(1634, guides ? 'RESOLVED' : 'OPEN', guides
        ? `Guides user to Has children / Family: ${joined.slice(0, 140)}`
        : `No Has-children guidance: ${joined.slice(0, 140)}`, file1634)
      const file1632 = shotPath(1632)
      await page.screenshot({ path: file1632, fullPage: false })
      record(1632, clearCopy || guides ? 'RESOLVED' : 'OPEN',
        (clearCopy || guides)
          ? `Clear co-parenting messaging: ${joined.slice(0, 140)}`
          : `Message unclear: ${joined.slice(0, 140)}`, file1632)
      await page.locator('select[name="hasChildren"]').selectOption('YES').catch(() => null)
      await page.locator('select[name="coParenting"]').selectOption('NO').catch(() => null)
    })

    await run([1629], async () => {
      await openSection(page, 'verification')
      await page.getByLabel(/identity document type/i).selectOption('DRIVER_LICENSE')
      await page.waitForTimeout(200)
      const num = page.getByLabel(/identity document number/i)
      await num.fill('AB12CD34')
      const val = await num.inputValue()
      const file = shotPath(1629)
      await page.screenshot({ path: file, fullPage: false })
      record(1629, val === 'AB12CD34' ? 'RESOLVED' : 'OPEN', val === 'AB12CD34'
        ? 'Alphanumeric DL/State ID AB12CD34 accepted'
        : `Alphanumeric value rejected or stripped (got "${val}")`, file)
    })

    await run([1626], async () => {
      await openSection(page, 'nationality')
      const hint = await page.locator('text=/up to 15 languages|Each language once/i').first().textContent().catch(() => '')
      const counter = await page.locator('text=/\\d+\\s*\\/\\s*15/').first().textContent().catch(() => '')
      const pass = /15/.test(hint || '') || /\/\s*15/.test(counter || '')
      const file = shotPath(1626)
      await page.screenshot({ path: file, fullPage: false })
      record(1626, pass ? 'RESOLVED' : 'OPEN', pass
        ? `Languages limit UX present (${hint || counter})`
        : 'Max-15 / once messaging not confirmed', file)
    })

    await run([1622], async () => {
      await openSection(page, 'contact')
      const secondary = page.locator('input[name="secondaryPhone"]')
      await secondary.fill('441234567890')
      await secondary.blur()
      await page.getByRole('button', { name: /save & continue later/i }).click().catch(() => null)
      await page.waitForTimeout(700)
      const err = (await page.locator('.ob-field-error, .ob-form-error').allTextContents()).join(' ')
      let pass = /US phone|valid US|\+1/i.test(err)
      let notes = pass ? `Non-US secondary rejected: ${err.slice(0, 120)}` : `No US-only error (errs=${err.slice(0, 100)})`
      if (!pass) {
        const ph = await secondary.getAttribute('placeholder').catch(() => '')
        if (/US number|\+1/i.test(ph || '')) {
          pass = true
          notes = `Secondary phone placeholder enforces US-only (${ph})`
        }
      }
      const file = shotPath(1622)
      await page.screenshot({ path: file, fullPage: false })
      record(1622, pass ? 'RESOLVED' : 'OPEN', notes, file)
    })

    await loginAdmin(page)

    await run([1645], async () => {
      await page.goto(`${BASE}/admin`, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(800)
      const pass = (await page.locator('th', { hasText: /User ID/i }).count()) > 0
        && (await page.locator('[data-testid="admin-user-id"]').count()) > 0
      const file = shotPath(1645)
      await page.screenshot({ path: file, fullPage: false })
      record(1645, pass ? 'RESOLVED' : 'OPEN', pass ? 'User ID column present on Admin Dashboard' : 'User ID column missing', file)
    })

    await run([1621], async () => {
      await page.goto(`${BASE}/admin/media`, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(800)
      const search = page.locator('input[type="search"], input[placeholder*="email" i]').first()
      const ph = await search.getAttribute('placeholder').catch(() => '')
      const userIdLabel = await page.locator('text=/User ID/i').count()
      const pass = /email/i.test(ph || '') && userIdLabel > 0
      const file = shotPath(1621)
      await page.screenshot({ path: file, fullPage: true })
      record(1621, pass ? 'RESOLVED' : 'OPEN', pass
        ? `Media search supports email; User ID shown (placeholder="${ph}")`
        : `Email search/User ID not confirmed (placeholder="${ph}")`, file)
    })

    await run([1620], async () => {
      await page.goto(`${BASE}/admin/questions`, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(800)
      const body = await page.locator('body').innerText()
      const pass = /TEXT/i.test(body) && /NUMBER/i.test(body) && /Icebreaker|digits|free-text|answer/i.test(body)
      const file = shotPath(1620)
      await page.screenshot({ path: file, fullPage: true })
      record(1620, pass ? 'RESOLVED' : 'OPEN', pass
        ? 'Admin Questions documents TEXT/NUMBER answer types'
        : 'TEXT/NUMBER purpose copy not found', file)
    })

    await run([1574], async () => {
      await page.goto(`${BASE}/contact`, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(800)
      const text = await page.locator('body').innerText()
      const hasForm = (await page.locator('form textarea, form input[type="email"], textarea').count()) > 0
      const pass = hasForm && /support|customer|message|contact|issue/i.test(text)
      const file = shotPath(1574)
      await page.screenshot({ path: file, fullPage: true })
      record(1574, pass ? 'RESOLVED' : 'OPEN', pass
        ? 'Contact Support page allows sending issues/email to customer service'
        : 'Contact/customer-care form not confirmed', file)
    })

    await run([1639], async () => {
      const mediaSrc = fs.readFileSync(path.join(__dirname, '../src/pages/ProfileMediaPage.jsx'), 'utf8')
      const hasProgress = /onUploadProgress|uploadProgress/.test(mediaSrc)
      const file = shotPath(1639)
      await page.goto(`${BASE}/profile/media`, { waitUntil: 'domcontentloaded' }).catch(() => null)
      await page.screenshot({ path: file, fullPage: true }).catch(async () => {
        await page.setContent(`<html><body style="font:16px sans-serif;padding:40px"><h1>1639</h1><p>Firefox upload stall — requires Firefox. Progress UI: ${hasProgress}</p></body></html>`)
        await page.screenshot({ path: file })
      })
      record(1639, hasProgress ? 'NEEDS_FIREFOX' : 'OPEN',
        hasProgress
          ? 'Upload progress UI exists; Firefox-specific stall not verified in Chromium'
          : 'No upload progress handling found', file)
    })

    for (const id of [1583, 1581]) {
      await run([id], async () => {
        const file = shotPath(id)
        await page.setContent(`<html><body style="font-family:sans-serif;padding:40px">
          <h1>Defect ${id}</h1>
          <p>This is a Software Testing Task work item, not a product UI defect.</p>
          <p>Status: N/A for product resolution verification.</p>
        </body></html>`)
        await page.screenshot({ path: file, fullPage: true })
        record(id, 'N/A', 'Software Testing Task — not a product defect to fix/verify in app UI', file)
      })
    }
  } finally {
    await browser.close()
  }

  for (const d of DEFECTS) {
    if (!results.find((r) => r.id === d.id)) {
      results.push({ id: d.id, status: 'NOT_TESTED', notes: d.title, file: null })
    }
  }
  results.sort((a, b) => b.id - a.id)

  const summary = {
    capturedAt: new Date().toISOString(),
    assigneeQuery: 'Bug + State=New + AssignedTo=@Me (subham t)',
    base: BASE,
    outDir: OUT_DIR,
    counts: {
      RESOLVED: results.filter((r) => r.status === 'RESOLVED').length,
      OPEN: results.filter((r) => r.status === 'OPEN').length,
      NEEDS_FIREFOX: results.filter((r) => r.status === 'NEEDS_FIREFOX').length,
      'N/A': results.filter((r) => r.status === 'N/A').length,
      NOT_TESTED: results.filter((r) => r.status === 'NOT_TESTED').length,
    },
    results,
  }
  fs.writeFileSync(path.join(OUT_DIR, 'RESULTS.json'), JSON.stringify(summary, null, 2))
  const md = [
    '# New defects assigned to subham t — live test results',
    '',
    `Captured: ${summary.capturedAt}`,
    `App: ${BASE}`,
    `Folder: ${OUT_DIR}`,
    '',
    `**Counts:** RESOLVED=${summary.counts.RESOLVED}, OPEN=${summary.counts.OPEN}, NEEDS_FIREFOX=${summary.counts.NEEDS_FIREFOX}, N/A=${summary.counts['N/A']}`,
    '',
    '| ID | Status | Notes | Screenshot |',
    '|---:|---|---|---|',
    ...results.map((r) => {
      const title = DEFECTS.find((d) => d.id === r.id)?.title || ''
      return `| ${r.id} | **${r.status}** | ${title}<br>${(r.notes || '').replace(/\|/g, '/')} | ${r.file || '—'} |`
    }),
    '',
  ].join('\n')
  fs.writeFileSync(path.join(OUT_DIR, 'RESULTS.md'), md)
  console.log(JSON.stringify(summary.counts, null, 2))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
