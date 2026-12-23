/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { createActiveTestClient } from '../../factories/client.factory'
import { ClientIdentifiersPage } from '../../pages/kyc/client-identifiers.page'
import { ClientNotesPage } from '../../pages/kyc/client-notes.page'

/**
 * Client KYC: identifiers and notes.
 *
 * This is the React version of
 * `openMF/web-app:playwright/tests/kyc/identifiers-and-notes.spec.ts`.
 * It is not one of the shared files, because two test titles of the
 * web-app spec name something this app does differently:
 *
 *   - 'adds an identifier and lists it in the table' is here 'adds an
 *     identifier and lists it on the tab': the identifiers are blocks of
 *     a list, not table rows.
 *   - 'edits a note through the dialog' is here 'edits a note in its
 *     row': a note is edited in place, there is no dialog.
 *
 * No web-app test is left out, and each test checks what the web-app
 * test checks. The taller viewport the web-app spec sets for the add
 * identifier dialog is not needed: this dialog fits the default one.
 *
 * A note is deleted after a browser confirm, an identifier after an
 * alert dialog. The page objects answer both.
 */
test.describe('Client KYC · Identifiers', () => {
  test('adds an identifier and lists it on the tab @smoke', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const documentKey = `E2E-ID-${Date.now()}`

    const identifiersPage = new ClientIdentifiersPage(page, client.resourceId)
    await identifiersPage.navigate()
    await identifiersPage.waitForLoad()
    await identifiersPage.addIdentifier({
      documentKey,
      description: 'Added by E2E suite',
    })

    await expect(identifiersPage.identifierRowByKey(documentKey)).toBeVisible({
      timeout: 30000,
    })

    const identifiers = await fineractApi.getClientIdentifiers(
      client.resourceId
    )
    const created = identifiers.find(
      entry => entry?.documentKey === documentKey
    )
    expect(created).toBeDefined()

    cleanupGuard.register(`identifier:${created.id}`, async () => {
      await fineractApi.deleteClientIdentifier(client.resourceId, created.id)
    })
  })

  test('deletes an identifier through the confirm dialog', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const documentKey = `E2E-ID-${Date.now()}`

    const identifiersPage = new ClientIdentifiersPage(page, client.resourceId)
    await identifiersPage.navigate()
    await identifiersPage.waitForLoad()
    await identifiersPage.addIdentifier({ documentKey })
    await expect(identifiersPage.identifierRowByKey(documentKey)).toBeVisible({
      timeout: 30000,
    })

    await identifiersPage.deleteIdentifier(documentKey)

    await expect
      .poll(
        async () => {
          const identifiers = await fineractApi.getClientIdentifiers(
            client.resourceId
          )
          return identifiers.some(entry => entry?.documentKey === documentKey)
        },
        { timeout: 30000 }
      )
      .toBe(false)
  })
})

test.describe('Client KYC · Notes', () => {
  test('adds a note through the inline form', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const noteText = `E2E note ${Date.now()}`

    const notesPage = new ClientNotesPage(page, client.resourceId)
    await notesPage.navigate()
    await notesPage.waitForLoad()
    await notesPage.addNote(noteText)

    const notes = await fineractApi.getClientNotes(client.resourceId)
    expect(notes.some(note => note?.note === noteText)).toBe(true)
  })

  test('renders a new note in place without a reload', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    // The tab reads the list again after a note is saved. If it stopped
    // doing that, the note would be saved and stay out of sight until
    // the tab is reloaded, which this test catches.
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const noteText = `E2E inplace ${Date.now()}`

    const notesPage = new ClientNotesPage(page, client.resourceId)
    await notesPage.navigate()
    await notesPage.waitForLoad()

    await notesPage.noteInput.fill(noteText)
    await expect(notesPage.addButton).toBeEnabled({ timeout: 15000 })
    await notesPage.addButton.click()

    // The write reached Fineract...
    await expect
      .poll(
        async () => {
          const notes = await fineractApi.getClientNotes(client.resourceId)
          return notes.some(note => note?.note === noteText)
        },
        { timeout: 30000 }
      )
      .toBe(true)

    // ...and the list reflects it without any reload.
    await expect(notesPage.noteCardByText(noteText)).toBeVisible({
      timeout: 30000,
    })
  })

  test('edits a note in its row', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const original = `E2E original ${Date.now()}`
    const updated = `E2E updated ${Date.now()}`

    const notesPage = new ClientNotesPage(page, client.resourceId)
    await notesPage.navigate()
    await notesPage.waitForLoad()
    await notesPage.addNote(original)
    await notesPage.editNote(original, updated)

    const notes = await fineractApi.getClientNotes(client.resourceId)
    expect(notes.some(note => note?.note === updated)).toBe(true)
    expect(notes.some(note => note?.note === original)).toBe(false)
  })

  test('deletes a note through the confirm dialog', async ({
    page,
    fineractApi,
    apiSetup,
    cleanupGuard,
  }) => {
    const client = await createActiveTestClient(apiSetup, cleanupGuard)
    const noteText = `E2E removable ${Date.now()}`

    const notesPage = new ClientNotesPage(page, client.resourceId)
    await notesPage.navigate()
    await notesPage.waitForLoad()
    await notesPage.addNote(noteText)
    await notesPage.deleteNote(noteText)

    await expect
      .poll(
        async () => {
          const notes = await fineractApi.getClientNotes(client.resourceId)
          return notes.some(note => note?.note === noteText)
        },
        { timeout: 30000 }
      )
      .toBe(false)
  })
})
