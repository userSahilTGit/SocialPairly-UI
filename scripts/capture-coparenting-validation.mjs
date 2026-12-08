/**
 * Captures screenshots proving Co-parenting=Yes with Has children≠Yes
 * highlights Family fields and focuses Has children.
 *
 * Usage (servers already running on ports.js):
 *   node scripts/capture-coparenting-validation.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { chromium } from '@playwright/test'
import { FRONTEND_PORT } from '../src/config/ports.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT_DIR = path.join(__dirname, '../_test_shots/coparenting-validation')
const BASE = process.env.SMOKE_BASE_URL || `http://127.0.0.1:${FRONTEND_PORT}`

function uniqueEmail() {
  return `coparent.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 7)}@example.com`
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
    await page.waitForTimeout(2000)
  }
  throw new Error('Backend not reachable via UI proxy')
}

async function dumpState(page, label) {
  return page.evaluate((tag) => {
    const active = document.activeElement
    const errorEm = document.getElementById('family-hasChildren-error')
    const fields = [...document.querySelectorAll('[data-error-key]')]
      .map((el) => ({
        key: el.getAttribute('data-error-key'),
        tag: el.tagName,
        hasError: el.classList.contains('has-error'),
        name: el.getAttribute('name'),
      }))
      .filter((x) => String(x.key || '').includes('family') || String(x.key || '').includes('coParent'))
    return {
      tag,
      url: location.href,
      focused: {
        name: active?.getAttribute?.('name'),
        tag: active?.tagName,
        errorKey: active?.getAttribute?.('data-error-key'),
      },
      familyOpen: document.getElementById('ob-acc-header-family')?.getAttribute('aria-expanded'),
      relationshipOpen: document.getElementById('ob-acc-header-relationship')?.getAttribute('aria-expanded'),
      errorText: errorEm?.textContent?.trim() || null,
      formBanner: document.querySelector('.ob-form-error, [role="alert"]')?.textContent?.trim()?.slice(0, 160) || null,
      fields,
      hasChildrenValue: document.querySelector('select[name="hasChildren"]')?.value || null,
      coParentingValue: document.querySelector('select[name="coParenting"]')?.value || null,
    }
  }, label)
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } })

  await waitForBackend(page)

  const email = uniqueEmail()
  const password = 'SmokeTest@12345'
  const phoneNumber = uniquePhone()
  const register = await page.request.post(`${BASE}/api/auth/register`, {
    data: {
      firstName: 'Co',
      lastName: 'Parent',
      email,
      phoneNumber,
      password,
      confirmPassword: password,
      address: 'Validation Test',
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

  await page.goto(`${BASE}/signin`)
  await page.evaluate(({ token, user }) => {
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
    sessionStorage.setItem('sp_phone_verify_remind_later', '1')
  }, { token: auth.token, user: auth.user })

  await page.goto(`${BASE}/onboarding/identity`)
  await page.waitForSelector('#ob-acc-header-legal', { timeout: 60_000 })

  // Dismiss optional phone-verify modal if it still covers the page.
  const dismissPhone = page.locator('.phone-verify-overlay').getByRole('button', { name: /Remind Me Later|Close/i }).first()
  if (await dismissPhone.isVisible({ timeout: 2500 }).catch(() => false)) {
    await dismissPhone.click()
    await page.waitForTimeout(300)
  }
  await page.evaluate(() => {
    sessionStorage.setItem('sp_phone_verify_remind_later', '1')
    document.querySelector('.phone-verify-overlay')?.remove()
  })

  const openSectionById = async (id) => {
    const header = page.locator(`#ob-acc-header-${id}`)
    await header.scrollIntoViewIfNeeded()
    const expanded = await header.getAttribute('aria-expanded')
    if (expanded !== 'true') await header.click({ force: true })
    await page.waitForTimeout(250)
  }

  await openSectionById('relationship')
  const coParent = page.locator('select[name="coParenting"]')
  await coParent.waitFor({ state: 'visible', timeout: 30_000 })
  await coParent.selectOption('YES')
  await page.waitForTimeout(500)

  await openSectionById('family')
  const hasChildren = page.locator('select[name="hasChildren"]')
  await hasChildren.waitFor({ state: 'visible', timeout: 30_000 })
  await hasChildren.selectOption('NO')
  await page.waitForTimeout(600)

  const liveState = await dumpState(page, 'after-live-validation')
  await hasChildren.scrollIntoViewIfNeeded()
  await page.screenshot({
    path: path.join(OUT_DIR, '01-live-validation-after-has-children-no.png'),
    fullPage: false,
  })

  // Prefer Continue so we stay on the page on validation failure (not home navigation).
  const continueBtn = page.getByRole('button', { name: /Save & Continue to Step 2/i })
  await continueBtn.click()
  await page.waitForTimeout(1200)

  const afterSave = await dumpState(page, 'after-save')
  await page.screenshot({
    path: path.join(OUT_DIR, '02-after-save-family-has-children-focused.png'),
    fullPage: false,
  })
  await page.screenshot({
    path: path.join(OUT_DIR, '03-full-validation-state.png'),
    fullPage: true,
  })

  // Cropped focus on Has children if present.
  const hasChildrenBox = await page.locator('select[name="hasChildren"]').boundingBox().catch(() => null)
  if (hasChildrenBox) {
    await page.locator('select[name="hasChildren"]').scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    await page.screenshot({
      path: path.join(OUT_DIR, '04-has-children-field-closeup.png'),
      clip: {
        x: Math.max(0, hasChildrenBox.x - 40),
        y: Math.max(0, hasChildrenBox.y - 80),
        width: Math.min(700, hasChildrenBox.width + 80),
        height: Math.min(280, hasChildrenBox.height + 160),
      },
    })
  }

  const summary = {
    email,
    liveState,
    afterSave,
    shots: fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.png')),
  }
  fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2))
  console.log(JSON.stringify(summary, null, 2))

  await browser.close()

  const ok =
    afterSave.focused?.name === 'hasChildren'
    && afterSave.familyOpen === 'true'
    && afterSave.errorText
    && /Select Yes — required while Co-parenting is Yes/i.test(afterSave.errorText)
  if (!ok) process.exitCode = 1
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
