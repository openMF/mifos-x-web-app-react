/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  expect,
  request as playwrightRequest,
  test,
  type Page,
  type Request,
  type Response,
} from '@playwright/test'
import { LoginPage } from '../pages/login.page'

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env ?? {}
const skipBackendTests = !!env.SKIP_BACKEND_TESTS

async function loginAsMifos(page: Page) {
  const loginPage = new LoginPage(page)
  await loginPage.navigate()
  await loginPage.loginAndWaitForDashboard('mifos', 'password')
}

async function selectRadixOption(
  page: Page,
  label: RegExp | string,
  optionText: RegExp | string
) {
  await page.getByLabel(label).click()
  await page.getByRole('option', { name: optionText }).first().click()
}

test.describe('Configuration Wizard', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(
      skipBackendTests,
      'Skipping backend-dependent test (SKIP_BACKEND_TESTS set).'
    )
    await loginAsMifos(page)
  })

  test('navigates cleanly across viewports, enforces step order, supports Keep existing setup, and resets on direct deep links', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const wizardLink = page
      .getByRole('link', { name: /Configuration Wizard/i })
      .first()
    await expect(wizardLink).toBeVisible()
    await wizardLink.click()
    await expect(page).toHaveURL(/\/configuration-wizard$/)
    await expect(wizardLink).toHaveAttribute('aria-current', 'page')

    // Deep link to unresolved step redirects back to overview
    await page.goto('/configuration-wizard/currencies')
    await page.waitForURL('**/configuration-wizard')

    // Step 1 is active; later steps are locked until Step 1 resolves
    await expect(
      page.getByRole('button', { name: 'Open', exact: true })
    ).toHaveCount(1)
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await page.waitForURL('**/configuration-wizard/offices')

    // Child route keeps active styling without aria-current="page"
    await expect(wizardLink).not.toHaveAttribute('aria-current', 'page')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Create Office' })
    ).toBeVisible()
    await expect(page.locator('h2')).toHaveCount(0)

    await page.getByRole('button', { name: 'Back to overview' }).click()
    await page.waitForURL('**/configuration-wizard')

    // Resolve all 5 steps using Keep existing setup -> View summary -> Finish
    for (let i = 0; i < 5; i += 1) {
      await page
        .getByRole('button', { name: 'Keep existing setup', exact: true })
        .click()
    }
    await expect(page.getByText('Kept existing setup')).toHaveCount(5)

    // Reopen Step 1 cleanly after resolving steps
    await page
      .getByRole('button', { name: 'Reopen', exact: true })
      .first()
      .click()
    await page.waitForURL('**/configuration-wizard/offices')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.waitForURL('**/configuration-wizard')

    await page.getByRole('button', { name: 'View summary' }).click()
    await expect(page).toHaveURL(/\/configuration-wizard\/summary$/)
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Organization Setup Summary',
      })
    ).toBeVisible()

    // Clicking Configuration Wizard in Summary breadcrumbs returns to Overview
    await page
      .getByRole('navigation', { name: 'breadcrumb' })
      .getByText('Configuration Wizard')
      .click()
    await expect(page).toHaveURL(/\/configuration-wizard$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Organization Setup' })
    ).toBeVisible()

    await page.getByRole('button', { name: 'View summary' }).click()
    await page.getByRole('link', { name: 'Finish' }).click()
    await page.waitForURL('**/organization')

    // Verify single-row navbar (no 2-row wrapping, no overlap) and no horizontal overflow at 1440, 1280, 1024, and 375
    const assertNavbarFitsSingleRow = async () => {
      const navbar = page.getByTestId('mf-navbar')
      await expect(navbar).toBeVisible()
      const metrics = await page.evaluate(() => {
        const overflow =
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
        const bar = document.querySelector('[data-testid="mf-navbar"]')
        if (!bar) {
          return {
            found: false,
            overflow,
            barHeight: 0,
            compactVisible: false,
            compactCenterHit: false,
            buttonCollisions: [] as string[],
            linkOverlapsRight: false,
          }
        }
        const barRect = bar.getBoundingClientRect()
        const topRow = bar.firstElementChild
        const rightControls = topRow?.children[1]?.getBoundingClientRect()
        const compactBtn = Array.from(bar.querySelectorAll('button')).find(
          btn => btn.querySelector('svg.lucide-menu')
        )
        const compactVisible = compactBtn
          ? compactBtn.getBoundingClientRect().width > 0
          : false
        const desktopLink = bar.querySelector('a[href="/configuration-wizard"]')
        const linkRect = desktopLink?.getBoundingClientRect()
        const linkVisible = linkRect ? linkRect.width > 0 : false
        const linkOverlapsRight =
          linkVisible && rightControls && rightControls.width > 0 && linkRect
            ? linkRect.right > rightControls.left
            : false
        const visibleButtons = Array.from(
          bar.querySelectorAll('button')
        ).filter(btn => btn.getBoundingClientRect().width > 0)
        const buttonCollisions: string[] = []
        for (let i = 0; i < visibleButtons.length; i += 1) {
          const a = visibleButtons[i].getBoundingClientRect()
          for (let j = i + 1; j < visibleButtons.length; j += 1) {
            const b = visibleButtons[j].getBoundingClientRect()
            const h = Math.min(a.right, b.right) - Math.max(a.left, b.left)
            const v = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
            if (h > 0 && v > 0) {
              buttonCollisions.push(`${i}:${j}`)
            }
          }
        }
        const compactRect = compactBtn?.getBoundingClientRect()
        const compactCenterHit =
          compactVisible && compactRect
            ? document
                .elementFromPoint(
                  (compactRect.left + compactRect.right) / 2,
                  (compactRect.top + compactRect.bottom) / 2
                )
                ?.closest('button') === compactBtn
            : true
        return {
          found: true,
          overflow,
          barHeight: barRect.height,
          compactVisible,
          compactCenterHit,
          buttonCollisions,
          linkOverlapsRight,
        }
      })
      expect(metrics.found).toBe(true)
      expect(metrics.overflow).toBe(false)
      expect(metrics.barHeight).toBeLessThanOrEqual(64)
      expect(metrics.buttonCollisions).toEqual([])
      expect(metrics.compactCenterHit).toBe(true)
      expect(metrics.linkOverlapsRight).toBe(false)
    }

    await page.goto('/configuration-wizard')
    for (const width of [1440, 1280, 1024, 375, 360, 320]) {
      await page.setViewportSize({ width, height: 800 })
      await page.evaluate(
        () =>
          new Promise<void>(resolve =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          )
      )
      await assertNavbarFitsSingleRow()
    }

    // At 320px, clicking the center of the compact menu opens the menu (not Search)
    await page.setViewportSize({ width: 320, height: 800 })
    await page.goto('/organization')
    await page.getByRole('button', { name: /Open navigation menu/i }).click()
    await expect(
      page.getByRole('menuitem', { name: /Configuration Wizard/i })
    ).toBeVisible()
    await page.keyboard.press('Escape')

    // Localized long labels (es-ES, fr-FR, it-IT) at 1440px either fit on one row or switch cleanly to compact menu
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/configuration-wizard')
    for (const [label, expectedLangHeading] of [
      ['Español', /Configuración de la organización/i],
      ['Français', /Configuration de l'organisation/i],
      ['Italiano', /Configurazione dell'organizzazione/i],
    ] as const) {
      await page
        .getByRole('combobox', { name: /Language|Idioma|Langue|Lingua/i })
        .click()
      await page.getByRole('option', { name: label }).click()
      await expect(
        page.getByRole('heading', { level: 1, name: expectedLangHeading })
      ).toBeVisible()
      await assertNavbarFitsSingleRow()
      if (label === 'Français') {
        await page.reload()
        await expect(
          page.getByRole('heading', { level: 1, name: expectedLangHeading })
        ).toBeVisible()
        await assertNavbarFitsSingleRow()
      }
    }
    await page
      .getByRole('combobox', { name: /Language|Idioma|Langue|Lingua/i })
      .click()
    await page.getByRole('option', { name: 'English' }).click()

    // At 1280px with sidebar open, compact menu avoids wrapping; desktop bar stays hidden until width fits
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/configuration-wizard')
    await expect(
      page.getByRole('button', { name: /Open navigation menu/i })
    ).toBeVisible()

    // Keyboard activation of Open moves focus onto the step heading, and breadcrumb links have hrefs
    const openBtn = page.getByRole('button', { name: 'Open', exact: true })
    await openBtn.focus()
    await page.keyboard.press('Enter')
    const officeHeading = page.getByRole('heading', {
      level: 1,
      name: 'Create Office',
    })
    await expect(officeHeading).toBeVisible()
    await page.waitForFunction(
      () => document.querySelector('main button[type=submit]:enabled') !== null
    )
    await expect(officeHeading).toBeFocused()
    const wizardCrumbLink = page
      .getByRole('navigation', { name: 'breadcrumb' })
      .getByRole('link', { name: 'Configuration Wizard' })
    await expect(wizardCrumbLink).toHaveAttribute(
      'href',
      '/configuration-wizard'
    )

    // Empty submit focuses #office-name and associates inline error via aria-describedby
    await page.getByRole('button', { name: 'Submit' }).click()
    const officeNameInput = page.locator('#office-name')
    await expect(officeNameInput).toBeFocused()
    await expect(officeNameInput).toHaveAttribute('aria-invalid', 'true')
    await expect(officeNameInput).toHaveAttribute(
      'aria-describedby',
      'office-name-error'
    )
    await expect(page.locator('#office-name-error')).toContainText(
      'Enter an office name.'
    )

    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/home')
    const menuTrigger = page.getByRole('button', {
      name: /Open navigation menu/i,
    })
    await menuTrigger.focus()
    await page.keyboard.press('Enter')
    const compactWizardBtn = page.getByRole('menuitem', {
      name: /Configuration Wizard/i,
    })
    await expect(compactWizardBtn).toBeVisible()
    await compactWizardBtn.click()
    await expect(page).toHaveURL(/\/configuration-wizard$/)
  })

  test('completes full live Fineract organization setup flow and preserves ordinary Organization form behavior', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const suffix = Date.now().toString().slice(-6)
    const officeA = `Wiz Office A ${suffix}`
    const officeB = `Wiz Office B ${suffix}`
    const holidayName = `Wiz Holiday ${suffix}`
    const empFirst = `WizEmp${suffix}`
    const empLast = 'Tester'

    await page.goto('/configuration-wizard')

    // Step 1: Offices (validation, optional External ID, Create another, multi-create count)
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await page.waitForURL('**/configuration-wizard/offices')

    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(page.getByRole('alert')).toContainText('Enter an office name.')

    await page.locator('#office-name').fill(officeA)
    await selectRadixOption(page, 'Parent Office*', /Head Office/i)
    await page.locator('#office-opened-on').fill('2026-01-10')
    // Leave External ID empty to confirm optional field behavior
    await page.getByRole('button', { name: 'Submit' }).click()
    await page.waitForURL('**/configuration-wizard/offices?saved=1')
    await expect(page.getByRole('status')).toContainText('Saved successfully.')

    await page.getByRole('button', { name: 'Create another' }).click()
    await expect(page).toHaveURL(/\/configuration-wizard\/offices$/)
    await expect(page.locator('#office-name')).toHaveValue('')

    await page.locator('#office-name').fill(officeB)
    await selectRadixOption(page, 'Parent Office*', /Head Office/i)
    await page.locator('#office-opened-on').fill('2026-01-11')
    await page.getByRole('button', { name: 'Submit' }).click()
    await page.waitForURL('**/configuration-wizard/offices?saved=1')

    await page.getByRole('button', { name: 'Next step' }).click()
    await page.waitForURL('**/configuration-wizard')
    await expect(page.getByText('Saved (2 created)')).toBeVisible()

    // Browser Back after Next step must not resurrect ?saved=1
    await page.goBack()
    await expect(page).toHaveURL(/\/configuration-wizard$/)
    await expect(page.getByText('Saved successfully.')).toHaveCount(0)
    await expect(page.getByText('Saved (2 created)')).toBeVisible()

    // Step 2: Currencies (live add EUR then delete EUR -> Saved)
    const fineractUrl = env.E2E_FINERACT_URL || 'https://localhost:3000'
    const browserTenant = await page.evaluate(() =>
      localStorage.getItem('mifosTenant')
    )
    const tenantId =
      browserTenant ||
      env.FINERACT_PLATFORM_TENANT_IDENTIFIER ||
      env.VITE_FINERACT_PLATFORM_TENANT_IDENTIFIER ||
      'default'
    if (env.E2E_TENANT_ID) {
      expect(tenantId).toBe(env.E2E_TENANT_ID)
    }
    const basicAuth = `Basic ${btoa(
      `${env.E2E_USERNAME || 'mifos'}:${env.E2E_PASSWORD || 'password'}`
    )}`
    const fineractCtx = await playwrightRequest.newContext({
      baseURL: fineractUrl,
      ignoreHTTPSErrors: true,
      extraHTTPHeaders: {
        Authorization: basicAuth,
        'Fineract-Platform-TenantId': tenantId,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    })
    let baselineCurrencies: string[]
    try {
      const currencyBaselineResponse = await fineractCtx.get(
        '/fineract-provider/api/v1/currencies'
      )
      expect(currencyBaselineResponse.ok()).toBe(true)
      const currencyBaselineJson = (await currencyBaselineResponse.json()) as {
        selectedCurrencyOptions?: Array<{ code?: string }>
      }
      baselineCurrencies = (currencyBaselineJson.selectedCurrencyOptions ?? [])
        .map(c => c.code)
        .filter((code): code is string => Boolean(code))
    } catch (err) {
      await fineractCtx.dispose()
      throw err
    }

    const isCurrencyPut = (req: Request) =>
      req.url().includes('/fineract-provider/api/v1/currencies') &&
      req.method() === 'PUT'

    const pendingCurrencyPuts = new Map<
      Request,
      { done: Promise<void>; finish: () => void }
    >()
    const requestWaiters: Array<(req: Request) => void> = []

    const onCurrencyRequest = (req: Request) => {
      if (!isCurrencyPut(req)) return
      let finish!: () => void
      const done = new Promise<void>(resolve => {
        finish = resolve
      })
      pendingCurrencyPuts.set(req, { done, finish })
      const waiter = requestWaiters.shift()
      waiter?.(req)
    }

    const settleCurrencyPut = (req: Request) => {
      const entry = pendingCurrencyPuts.get(req)
      if (!entry) return
      pendingCurrencyPuts.delete(req)
      entry.finish()
    }

    const onCurrencyResponse = (res: Response) =>
      settleCurrencyPut(res.request())
    const onCurrencyRequestFailed = (req: Request) => settleCurrencyPut(req)

    const createCurrencyPutWaiter = (label: string, timeoutMs = 10000) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const onRequest = (req: Request) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        resolveWaiter(req)
      }
      let resolveWaiter!: (req: Request) => void
      const promise = new Promise<Request>((resolve, reject) => {
        resolveWaiter = resolve
        requestWaiters.push(onRequest)
        timer = setTimeout(() => {
          if (settled) return
          settled = true
          const idx = requestWaiters.indexOf(onRequest)
          if (idx !== -1) requestWaiters.splice(idx, 1)
          reject(new Error(`Timed out waiting for currency PUT (${label})`))
        }, timeoutMs)
      })
      // Avoid unhandled rejections if an earlier assertion fails before awaiting.
      promise.catch(() => undefined)
      return {
        promise,
        cancel: () => {
          if (settled) return
          settled = true
          if (timer) clearTimeout(timer)
          const idx = requestWaiters.indexOf(onRequest)
          if (idx !== -1) requestWaiters.splice(idx, 1)
        },
      }
    }

    // Waits for every browser currency PUT to settle, bounded only by the test
    // timeout, so the baseline restore cannot be overwritten by a late PUT.
    const drainPendingCurrencyPuts = async () => {
      await Promise.all([...pendingCurrencyPuts.values()].map(e => e.done))
    }

    const parseSelectedCurrencies = async (
      response: Awaited<ReturnType<typeof fineractCtx.get>>,
      context: string
    ) => {
      expect(
        response.ok(),
        `Failed to fetch currencies (${context}): ${response.status()}`
      ).toBe(true)
      const json = (await response.json()) as {
        selectedCurrencyOptions?: Array<{ code?: string }>
      }
      return (json.selectedCurrencyOptions ?? [])
        .map(c => c.code)
        .filter((code): code is string => Boolean(code))
    }

    const sortCurrencyCodes = (codes: string[]) => [...codes].sort()

    page.on('request', onCurrencyRequest)
    page.on('response', onCurrencyResponse)
    page.on('requestfailed', onCurrencyRequestFailed)

    let addPutWaiter: ReturnType<typeof createCurrencyPutWaiter> | undefined
    let deletePutWaiter: ReturnType<typeof createCurrencyPutWaiter> | undefined
    try {
      await page.getByRole('button', { name: 'Open', exact: true }).click()
      await page.waitForURL('**/configuration-wizard/currencies')
      await expect(page.getByText('USD')).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Continue' })
      ).toBeDisabled()

      await selectRadixOption(page, 'Currency*', /Euro|EUR/i)
      addPutWaiter = createCurrencyPutWaiter('add EUR')
      await page.getByRole('button', { name: 'Add currency' }).click()
      await addPutWaiter.promise
      await expect(page.getByText('EUR')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled()

      // Delete added EUR so Fineract returns to USD cleanly while also verifying delete-after-add
      const eurRow = page.locator('div.flex.items-center.gap-3', {
        hasText: 'EUR',
      })
      await eurRow.getByRole('button', { name: 'Delete' }).click()
      deletePutWaiter = createCurrencyPutWaiter('delete EUR')
      await page.getByRole('button', { name: 'Confirm' }).click()
      await deletePutWaiter.promise
      await expect(page.getByText('EUR')).toHaveCount(0)

      await page.getByRole('button', { name: 'Continue' }).click()
      await page.waitForURL('**/configuration-wizard')
    } finally {
      addPutWaiter?.cancel()
      deletePutWaiter?.cancel()
      let unfinishedPutCount = 0
      try {
        await drainPendingCurrencyPuts()
        unfinishedPutCount = pendingCurrencyPuts.size
      } finally {
        page.off('request', onCurrencyRequest)
        page.off('response', onCurrencyResponse)
        page.off('requestfailed', onCurrencyRequestFailed)
      }
      try {
        const restoreResponse = await fineractCtx.put(
          '/fineract-provider/api/v1/currencies',
          { data: { currencies: baselineCurrencies } }
        )
        expect(restoreResponse.ok()).toBe(true)

        const readBackResponse = await fineractCtx.get(
          '/fineract-provider/api/v1/currencies'
        )
        const restoredCurrencies = await parseSelectedCurrencies(
          readBackResponse,
          'after restore'
        )
        expect(
          sortCurrencyCodes(restoredCurrencies),
          `Currency list after restore (${restoredCurrencies.join(', ')}) differs from baseline (${baselineCurrencies.join(', ')})`
        ).toEqual(sortCurrencyCodes(baselineCurrencies))

        expect(
          unfinishedPutCount,
          `${unfinishedPutCount} currency PUT request(s) were still in flight when baseline restore ran`
        ).toBe(0)
      } finally {
        await fineractCtx.dispose()
      }
    }

    // Step 3: Holidays (date-order validation + live save)
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await page.waitForURL('**/configuration-wizard/holidays')

    await page.locator('#holiday-name').fill(holidayName)
    await page.locator('#holiday-from-date').fill('2026-06-15')
    await page.locator('#holiday-to-date').fill('2026-06-14')
    await selectRadixOption(
      page,
      'Repayment Scheduling Type*',
      /Reschedule to Next Repayment/i
    )
    await page.getByRole('checkbox', { name: officeA }).click()
    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(page.getByRole('alert')).toContainText(
      'To Date cannot be before From Date.'
    )

    await page.locator('#holiday-to-date').fill('2026-06-15')
    await page.getByRole('button', { name: 'Submit' }).click()
    await page.waitForURL('**/configuration-wizard/holidays?saved=1')
    await page.getByRole('button', { name: 'Next step' }).click()
    await page.waitForURL('**/configuration-wizard')

    // Step 4: Employees (validation + live save)
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await page.waitForURL('**/configuration-wizard/employees')

    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(page.getByRole('alert')).toContainText('Select an office.')

    await selectRadixOption(page, 'Office*', new RegExp(officeA))
    await page.locator('#employee-firstname').fill(empFirst)
    await page.locator('#employee-lastname').fill(empLast)
    await page.getByLabel('Is Loan Officer').click()
    await page.getByRole('button', { name: 'Submit' }).click()
    await page.waitForURL('**/configuration-wizard/employees?saved=1')
    await page.getByRole('button', { name: 'Next step' }).click()
    await page.waitForURL('**/configuration-wizard')

    // Step 5: Working Days (embedded layout + live save + summary)
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await page.waitForURL('**/configuration-wizard/working-days')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Working Days' })
    ).toBeVisible()
    await expect(page.locator('h1', { hasText: 'Working Days' })).toHaveCount(1)

    await page.getByRole('button', { name: 'Save changes' }).click()
    await page.waitForURL('**/configuration-wizard')

    await page.getByRole('button', { name: 'View summary' }).click()
    await expect(page.getByText('Saved (2 created)')).toBeVisible()
    await expect(page.getByText('Saved', { exact: true })).toHaveCount(4)
    await page.getByRole('link', { name: 'Finish' }).click()
    await page.waitForURL('**/organization')

    // Ordinary routes retain pre-wizard behavior (including #402 Office alert & External ID*)
    await page.goto('/organization/offices/create')
    await expect(page.getByText('External ID*')).toBeVisible()
    await page.locator('#office-name').fill(`Ordinary Check ${suffix}`)
    await page.locator('#office-opened-on').fill('2026-01-10')
    await page.locator('#office-external-id').fill(`EXT-${suffix}`)
    let alertText = ''
    const dialogDone = new Promise<void>(resolve => {
      page.once('dialog', async dialog => {
        alertText = dialog.message()
        await dialog.dismiss()
        resolve()
      })
    })
    await page.getByRole('button', { name: 'Submit' }).click()
    await dialogDone
    expect(alertText).toBe('Please fill all required fields.')

    await page.goto('/organization/working-days')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Working Days' })
    ).toBeVisible()
  })

  test('handles Currencies delete-only, rejected second write acknowledgement, and Maker-Checker lock', async ({
    page,
  }) => {
    let putCount = 0
    await page.route('**/fineract-provider/api/v1/currencies', async route => {
      if (route.request().method() === 'GET') {
        // The first PUT adds EUR and succeeds, so later reads must include it.
        const selectedCurrencyOptions =
          putCount === 0
            ? [{ code: 'USD', name: 'US Dollar' }]
            : [
                { code: 'USD', name: 'US Dollar' },
                { code: 'EUR', name: 'Euro' },
              ]
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            selectedCurrencyOptions,
            currencyOptions: [
              { code: 'USD', name: 'US Dollar' },
              { code: 'EUR', name: 'Euro' },
              { code: 'GBP', name: 'British Pound' },
            ],
          }),
        })
        return
      }
      if (route.request().method() === 'PUT') {
        putCount += 1
        if (putCount === 1) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ resourceId: 1 }),
          })
          return
        }
        if (putCount === 2) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ defaultUserMessage: 'Server error' }),
          })
          return
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ commandId: 88, rollbackTransaction: true }),
        })
      }
    })

    await page.goto('/configuration-wizard')
    await page
      .getByRole('button', { name: 'Keep existing setup', exact: true })
      .click()
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await page.waitForURL('**/configuration-wizard/currencies')

    // First write: add EUR succeeds
    await selectRadixOption(page, 'Currency*', /EUR/i)
    await page.getByRole('button', { name: 'Add currency' }).click()
    await expect(page.getByText('EUR')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled()

    // Second write: delete USD fails -> keep USD+EUR visible, disable Continue until Acknowledge
    const usdRow = page.locator('div.flex.items-center.gap-3', {
      hasText: 'USD',
    })
    await usdRow.getByRole('button', { name: 'Delete' }).click()
    await page.getByRole('button', { name: 'Confirm' }).click()
    await expect(page.getByRole('alert')).toContainText(
      'Could not update currencies'
    )
    await expect(page.getByText('USD')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled()

    // Leaving via Cancel keeps Saved on Currencies, displays acknowledgment notice, and blocks later steps until acknowledged
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.waitForURL('**/configuration-wizard')
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await expect(
      page.getByText(
        'Acknowledge or retry the currency error before continuing.'
      )
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Open', exact: true })
    ).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: 'Keep existing setup', exact: true })
    ).toHaveCount(0)
    await expect(page.getByText('Complete earlier steps first')).toHaveCount(3)
    await expect(
      page.getByRole('button', { name: 'View summary', exact: true })
    ).toHaveCount(0)

    await page
      .getByRole('button', { name: 'Reopen', exact: true })
      .nth(1)
      .click()
    await page.waitForURL('**/configuration-wizard/currencies')
    await expect(page.getByRole('alert')).toContainText(
      'Could not update currencies'
    )
    await expect(page.getByText('EUR')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled()

    await page.getByRole('button', { name: 'Acknowledge error' }).click()
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled()

    // Third write: Maker-Checker queued -> keeps USD+EUR, locks edits, enables Continue
    await selectRadixOption(page, 'Currency*', /British Pound|GBP/i)
    await page.getByRole('button', { name: 'Add currency' }).click()
    await expect(page.getByRole('status')).toContainText(
      'awaiting checker approval'
    )
    await expect(page.getByText('GBP')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled()

    await page.getByRole('button', { name: 'Continue' }).click()
    await page.waitForURL('**/configuration-wizard')
    await expect(page.getByText(/awaiting approval/i)).toBeVisible()

    // Reopening locked Currencies still disables currency edits
    await page
      .getByRole('button', { name: 'Reopen', exact: true })
      .nth(1)
      .click()
    await page.waitForURL('**/configuration-wizard/currencies')
    await expect(
      page.getByRole('button', { name: 'Delete' }).first()
    ).toBeDisabled()
  })

  test('gates permissions, shows disabled Open reasons & View summary, retries failed GET /offices, and prevents double-submit or stale cross-tab sessions', async ({
    page,
  }) => {
    let officePhase: 'error' | 'empty' | 'ready' = 'error'
    await page.route('**/fineract-provider/api/v1/offices**', async route => {
      if (route.request().method() === 'GET') {
        if (officePhase === 'error') {
          await route.fulfill({ status: 500, body: '{}' })
          return
        }
        if (officePhase === 'empty') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: '[]',
          })
          return
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([{ id: 1, name: 'Head Office' }]),
        })
        return
      }
      await route.continue()
    })

    await page.goto('/configuration-wizard')
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText(
      'Could not load offices'
    )
    await expect(
      page.getByRole('button', { name: 'Back to overview' })
    ).toHaveCount(1)
    officePhase = 'empty'
    await page.getByRole('button', { name: 'Retry' }).click()

    await expect(page).toHaveURL(/\/configuration-wizard$/)
    await expect(
      page.getByRole('button', { name: 'Recheck offices' })
    ).toBeVisible()
    officePhase = 'ready'
    await page.getByRole('button', { name: 'Recheck offices' }).click()
    await expect(page).toHaveURL(/\/configuration-wizard\/offices$/)
    await expect(page.locator('#office-name')).toBeVisible()

    // Controlled double-submit + cross-tab tenant switch invalidation during in-flight request
    await page.unroute('**/fineract-provider/api/v1/offices**')
    let postCount = 0
    let releaseOfficePost!: () => void
    const officePostGate = new Promise<void>(resolve => {
      releaseOfficePost = resolve
    })
    let officePostResponded!: () => void
    const officePostDone = new Promise<void>(resolve => {
      officePostResponded = resolve
    })
    await page.route('**/fineract-provider/api/v1/offices**', async route => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([{ id: 1, name: 'Head Office' }]),
        })
        return
      }
      postCount += 1
      await officePostGate
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ commandId: 99, rollbackTransaction: true }),
      })
      officePostResponded()
    })

    await page.goto('/configuration-wizard')
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await page.locator('#office-name').fill('Slow Office')
    await selectRadixOption(page, 'Parent Office*', /Head Office/i)
    await page.locator('#office-opened-on').fill('2026-02-01')

    const submit = page.getByRole('button', { name: 'Submit' })
    await submit.evaluate(el => {
      ;(el as HTMLButtonElement).click()
      ;(el as HTMLButtonElement).click()
    })
    await expect(page.getByRole('status')).toContainText('Saving')

    // Simulate another tab changing the tenant while request is in flight
    await page.evaluate(() => {
      localStorage.setItem('mifosTenant', 'other-tenant')
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'mifosTenant',
          newValue: 'other-tenant',
        })
      )
    })
    await page.waitForURL('**/configuration-wizard')
    await expect(page.getByRole('alert')).toContainText(
      'Your sign-in session or tenant changed'
    )
    const officePostResponse = page.waitForResponse(
      res =>
        res.url().includes('/fineract-provider/api/v1/offices') &&
        res.request().method() === 'POST'
    )
    releaseOfficePost()
    await officePostDone
    await officePostResponse
    const stepsList = page.locator('main ol').filter({ hasText: '1. Offices' })
    await expect(stepsList.getByText(/Saved|Awaiting approval/i)).toHaveCount(0)
    await expect(stepsList.locator('> li').first()).toContainText(
      'Current step'
    )
    expect(postCount).toBe(1)

    // Restore tenant before checking permission states
    await page.evaluate(() => {
      localStorage.setItem('mifosTenant', 'default')
    })

    // Simulate ALL_FUNCTIONS_READ (all 5 steps unavailable -> disabled Open + View summary)
    await page.evaluate(() => {
      const details = JSON.parse(
        localStorage.getItem('mifosUserDetails') || '{}'
      )
      details.permissions = ['ALL_FUNCTIONS_READ']
      localStorage.setItem('mifosUserDetails', JSON.stringify(details))
    })
    await page.goto('/configuration-wizard')
    await expect(
      page.getByRole('button', { name: 'Open', exact: true })
    ).toHaveCount(5)
    for (const btn of await page
      .getByRole('button', { name: 'Open', exact: true })
      .all()) {
      await expect(btn).toBeDisabled()
    }
    await expect(
      page.getByRole('button', { name: 'View summary' })
    ).toBeVisible()

    // Missing READ_CONFIG_WIZARD hides navbar item and shows NotAuthorized on route
    await page.evaluate(() => {
      const details = JSON.parse(
        localStorage.getItem('mifosUserDetails') || '{}'
      )
      details.permissions = ['READ_OFFICE']
      localStorage.setItem('mifosUserDetails', JSON.stringify(details))
    })
    await page.goto('/configuration-wizard')
    await expect(page).toHaveURL(/\/configuration-wizard$/)
    await expect(
      page.getByRole('link', { name: /Configuration Wizard/i })
    ).toHaveCount(0)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Organization Setup' })
    ).toHaveCount(0)
    await expect(page.getByRole('alert')).toContainText('READ_CONFIG_WIZARD')
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: "You don't have permission for this page",
      })
    ).toBeVisible()
  })
})
