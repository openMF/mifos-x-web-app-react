/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '@playwright/test'
import { LoginPage } from '../pages/login.page'

// The `chromium` project starts logged in. These tests need the login page.
test.use({ storageState: { cookies: [], origins: [] } })

/**
 * The login page at mobile, tablet and desktop sizes. This is the React
 * version of `playwright/tests/login-responsive.spec.ts` in
 * `openMF/web-app`.
 *
 * No web-app test is left out. Each test checks what the web-app test
 * checks, on the blocks this page is built from (see
 * `LOGIN_LAYOUT_SELECTORS`): the web-app `.login-wrapper` is the page
 * wrapper, `.hero-panel` the hero panel, `.login-panel` the login
 * panel, `.login-card` the block with the logo, the form and the
 * resources, `.logo-section` the logo, `.form-section` the form.
 *
 * One test checks more than in web-app and fails for a defect of this
 * page: "should display all content without scrolling on desktop" also
 * checks that the page is not higher than the viewport. At 1280x720 it
 * is 750 px high.
 */

const VIEWPORTS = {
  mobile: { width: 375, height: 667 }, // iPhone SE
  tablet: { width: 768, height: 1024 }, // iPad
  desktop: { width: 1280, height: 720 },
}

test.describe('Login Page - Responsive Layout', () => {
  let loginPage: LoginPage

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page)
    await loginPage.navigate()
  })

  test('should fill viewport on mobile portrait (375x667)', async ({
    page,
  }) => {
    await page.setViewportSize(VIEWPORTS.mobile)
    await loginPage.assertOnLoginPage()

    await expect(loginPage.layoutWrapper).toBeVisible()
    const wrapperBox = await loginPage.layoutWrapper.boundingBox()
    expect(wrapperBox?.height).toBeGreaterThanOrEqual(
      VIEWPORTS.mobile.height - 10
    )

    await expect(loginPage.loginPanel).toBeVisible()

    await expect(loginPage.logo).toBeVisible()
    await expect(loginPage.loginForm).toBeVisible()
    await expect(loginPage.footer).toBeVisible()

    // No horizontal scroll
    expect(await loginPage.getBodyScrollWidth()).toBeLessThanOrEqual(
      VIEWPORTS.mobile.width + 1
    )
  })

  test('should fill viewport on tablet (768x1024)', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.tablet)
    await loginPage.assertOnLoginPage()

    await expect(loginPage.layoutWrapper).toBeVisible()
    const wrapperBox = await loginPage.layoutWrapper.boundingBox()
    expect(wrapperBox?.height).toBeGreaterThanOrEqual(
      VIEWPORTS.tablet.height - 10
    )

    // On tablet the hero panel is hidden
    await expect(loginPage.heroPanel).toBeHidden()

    await expect(loginPage.loginPanel).toBeVisible()

    await expect(loginPage.logo).toBeVisible()
    await expect(loginPage.loginForm).toBeVisible()
  })

  test('should fill viewport on desktop (1280x720)', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop)
    await loginPage.assertOnLoginPage()

    await expect(loginPage.layoutWrapper).toBeVisible()
    const wrapperBox = await loginPage.layoutWrapper.boundingBox()
    expect(wrapperBox?.height).toBeGreaterThanOrEqual(
      VIEWPORTS.desktop.height - 10
    )

    // On desktop the hero panel is shown
    await expect(loginPage.heroPanel).toBeVisible()

    await expect(loginPage.loginPanel).toBeVisible()
    await expect(loginPage.loginCard).toBeVisible()
  })

  // The web-app test checks only that every part of the page is laid
  // out (has a box). Here the page height is checked as well, which is
  // what the title says.
  test('should display all content without scrolling on desktop', async ({
    page,
  }) => {
    await page.setViewportSize(VIEWPORTS.desktop)
    await loginPage.assertOnLoginPage()

    expect(await loginPage.logo.boundingBox()).toBeTruthy()
    expect(await loginPage.usernameInput.boundingBox()).toBeTruthy()
    expect(await loginPage.passwordInput.boundingBox()).toBeTruthy()
    expect(await loginPage.loginButton.boundingBox()).toBeTruthy()
    expect(await loginPage.resourcesSection.boundingBox()).toBeTruthy()
    expect(await loginPage.footer.boundingBox()).toBeTruthy()

    const pageHeight = await loginPage.getDocumentHeight()
    test.fail(
      true,
      'MXWAR-152: At 1280x720 the login page is 750 px high, 30 px more than the viewport: it scrolls, and the footer ends at 726 px, below the fold.'
    )
    expect(pageHeight).toBeLessThanOrEqual(VIEWPORTS.desktop.height)
  })

  test('should handle small mobile screens (375x667) with all content visible', async ({
    page,
  }) => {
    await page.setViewportSize(VIEWPORTS.mobile)
    await loginPage.assertOnLoginPage()

    // The footer can be reached by scrolling
    await loginPage.scrollToBottom()
    await expect(loginPage.footer).toBeVisible()

    // Logo and form are at the top
    await loginPage.scrollToTop()
    await expect(loginPage.logo).toBeVisible()
    await expect(loginPage.loginForm).toBeVisible()
  })

  test('should maintain proper spacing between elements on all viewports', async ({
    page,
  }) => {
    for (const viewport of [
      VIEWPORTS.mobile,
      VIEWPORTS.tablet,
      VIEWPORTS.desktop,
    ]) {
      await page.setViewportSize(viewport)
      await loginPage.assertOnLoginPage()

      await expect(loginPage.logo).toBeVisible()
      await expect(loginPage.loginForm).toBeVisible()

      if (viewport.width > 1024) {
        await expect(loginPage.resourcesSection).toBeVisible()
      }

      // The form is below the logo
      const logoBox = await loginPage.logo.boundingBox()
      const formBox = await loginPage.loginForm.boundingBox()
      expect(logoBox).not.toBeNull()
      expect(formBox).not.toBeNull()
      expect(formBox!.y).toBeGreaterThan(logoBox!.y + logoBox!.height)
    }
  })

  test('should not have horizontal overflow on any viewport', async ({
    page,
  }) => {
    for (const viewport of [
      VIEWPORTS.mobile,
      VIEWPORTS.tablet,
      VIEWPORTS.desktop,
    ]) {
      await page.setViewportSize(viewport)
      await loginPage.navigate()
      await page.waitForLoadState('networkidle')

      expect(await loginPage.hasHorizontalScroll()).toBe(false)
    }
  })

  test('should center login card vertically on desktop', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop)
    await loginPage.assertOnLoginPage()

    const cardBox = await loginPage.loginCard.boundingBox()
    expect(cardBox).not.toBeNull()

    // Roughly centred: the settings bar above the card and the footer
    // below it take some of the height.
    const cardCenter = cardBox!.y + cardBox!.height / 2
    const viewportCenter = VIEWPORTS.desktop.height / 2
    expect(Math.abs(cardCenter - viewportCenter)).toBeLessThan(200)
  })

  test('should show all form fields on mobile', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.mobile)
    await loginPage.assertOnLoginPage()

    await expect(loginPage.usernameInput).toBeVisible()
    await expect(loginPage.passwordInput).toBeVisible()
    await expect(loginPage.loginButton).toBeVisible()
  })

  test('should show logo on all screen sizes', async ({ page }) => {
    for (const viewport of [
      VIEWPORTS.mobile,
      VIEWPORTS.tablet,
      VIEWPORTS.desktop,
    ]) {
      await page.setViewportSize(viewport)
      await loginPage.assertOnLoginPage()

      await expect(loginPage.logo).toBeVisible()

      const logoBox = await loginPage.logo.boundingBox()
      expect(logoBox?.width).toBeGreaterThan(0)
      expect(logoBox?.height).toBeGreaterThan(0)
    }
  })
})
