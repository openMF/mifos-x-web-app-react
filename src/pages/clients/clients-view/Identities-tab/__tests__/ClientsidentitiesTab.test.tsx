/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { listMock, templateMock, createMock, updateMock, deleteMock } =
  vi.hoisted(() => ({
    listMock: vi.fn(),
    templateMock: vi.fn(),
    createMock: vi.fn(),
    updateMock: vi.fn(),
    deleteMock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientIdentifierApi: class {
    retrieveAllClientIdentifiers = listMock
    newClientIdentifierDetails = templateMock
    createClientIdentifier = createMock
    updateClientIdentifer = updateMock
    deleteClientIdentifier = deleteMock
  },
}))

// The scanned documents of each identifier are covered by their own tests.
// This stand-in keeps a draft only while it stays mounted, like the real form.
vi.mock('@/components/documents/EntityDocumentsTab', () => ({
  default: ({ entityId }: { entityId?: number }) => (
    <input aria-label={`Document name for identifier ${entityId}`} />
  ),
}))

import ClientsIdentitiesTab from '../ClientsidentitiesTab'

const PASSPORT = {
  id: 7,
  clientId: 66,
  documentType: { id: 1, name: 'Passport' },
  documentKey: 'P1234567',
  description: 'Issued in Delhi',
  status: 'clientIdentifierStatusType.active',
}

/** An identifier that belongs to client 67. */
const NATIONAL_ID = {
  ...PASSPORT,
  id: 9,
  clientId: 67,
  documentType: { id: 2, name: 'Id' },
  documentKey: 'ID-555',
}

function CurrentPath() {
  return <div data-testid="current-path">{useLocation().pathname}</div>
}

/** Moves the route to another client while the tab stays on screen. */
function GoToClient67() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate('/clients/67/identities')}>
      Go to client 67
    </button>
  )
}

/** A promise the test settles itself, to hold a request in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(res => {
    resolve = res
  })
  return { promise, resolve }
}

function renderTab() {
  return render(
    <MemoryRouter initialEntries={['/clients/66/identities']}>
      <CurrentPath />
      <GoToClient67 />
      <Routes>
        <Route
          path="/clients/:id/identities"
          element={<ClientsIdentitiesTab />}
        />
      </Routes>
    </MemoryRouter>
  )
}

/** Opens a Radix select by its label and picks one of its options. */
function choose(label: string, option: string) {
  const trigger = screen.getByLabelText(label)
  fireEvent.keyDown(trigger, { key: 'Enter' })
  fireEvent.click(screen.getByRole('option', { name: option }))
}

describe('ClientsIdentitiesTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listMock.mockImplementation((clientId: number) =>
      Promise.resolve({ data: clientId === 67 ? [NATIONAL_ID] : [PASSPORT] })
    )
    templateMock.mockResolvedValue({
      data: {
        allowedDocumentTypes: [
          { id: 1, name: 'Passport' },
          { id: 2, name: 'Id' },
        ],
      },
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('shows each identifier with its status, Edit and Delete', async () => {
    renderTab()

    expect(await screen.findByText('P1234567')).toBeTruthy()
    expect(screen.getByText('Active')).toBeTruthy()
    expect(screen.getByText('Issued in Delhi')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Edit Passport identifier' })
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Delete Passport identifier' })
    ).toBeTruthy()
    expect(templateMock).toHaveBeenCalledWith(66)
  })

  it('opens the Add dialog instead of navigating to a missing page', async () => {
    renderTab()
    await screen.findByText('P1234567')

    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }))

    expect(await screen.findByText('Add Identifier')).toBeTruthy()
    expect(screen.getByTestId('current-path').textContent).toBe(
      '/clients/66/identities'
    )
  })

  it('creates an identifier with a status and reloads the list', async () => {
    createMock.mockResolvedValue({ data: { resourceId: 8 } })
    renderTab()
    await screen.findByText('P1234567')

    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }))
    const dialog = await screen.findByRole('dialog')
    choose('Document Type', 'Id')
    fireEvent.change(within(dialog).getByLabelText('Document Key'), {
      target: { value: '  ID-777  ' },
    })
    fireEvent.change(within(dialog).getByLabelText('Description'), {
      target: { value: 'National ID' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(createMock).toHaveBeenCalledWith(66, {
        documentTypeId: 2,
        documentKey: 'ID-777',
        description: 'National ID',
        status: 'Active',
      })
    })
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('asks for the document type and key before sending anything', async () => {
    renderTab()
    await screen.findByText('P1234567')

    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    expect(
      await within(dialog).findByText(
        'Document type and document key are required.'
      )
    ).toBeTruthy()
    expect(createMock).not.toHaveBeenCalled()
  })

  it("shows Fineract's reason in the dialog when the identifier is a duplicate", async () => {
    createMock.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 403,
        data: {
          defaultUserMessage:
            'Errors contain reason for domain rule violation.',
          errors: [
            {
              defaultUserMessage:
                'Active Client identifier of type Passport is already present for this client',
            },
          ],
        },
      },
    })
    renderTab()
    await screen.findByText('P1234567')

    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }))
    const dialog = await screen.findByRole('dialog')
    choose('Document Type', 'Passport')
    fireEvent.change(within(dialog).getByLabelText('Document Key'), {
      target: { value: 'P1234567' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    expect(
      await within(dialog).findByText(
        'Active Client identifier of type Passport is already present for this client'
      )
    ).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(listMock).toHaveBeenCalledTimes(1)
  })

  it('edits an identifier without sending a status, then reloads', async () => {
    updateMock.mockResolvedValue({ data: { resourceId: 7 } })
    renderTab()
    await screen.findByText('P1234567')

    fireEvent.click(
      screen.getByRole('button', { name: 'Edit Passport identifier' })
    )
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Edit Identifier')).toBeTruthy()
    const key = within(dialog).getByLabelText(
      'Document Key'
    ) as HTMLInputElement
    expect(key.value).toBe('P1234567')
    // Fineract fails when an update carries a status, so it is not offered.
    expect(within(dialog).queryByLabelText('Status')).toBeNull()

    fireEvent.change(key, { target: { value: 'P7654321' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(66, 7, {
        documentTypeId: 1,
        documentKey: 'P7654321',
        description: 'Issued in Delhi',
      })
    })
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2))
  })

  it('deletes an identifier only after confirmation, then reloads', async () => {
    deleteMock.mockResolvedValue({ data: { resourceId: 7 } })
    renderTab()
    await screen.findByText('P1234567')

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Passport identifier' })
    )
    const confirm = await screen.findByRole('alertdialog')
    expect(
      within(confirm).getByText(
        'Are you sure you want to delete the Passport identifier P1234567?'
      )
    ).toBeTruthy()
    expect(deleteMock).not.toHaveBeenCalled()

    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith(66, 7))
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })

  it('keeps the identifier when the deletion is cancelled', async () => {
    renderTab()
    await screen.findByText('P1234567')

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Passport identifier' })
    )
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(deleteMock).not.toHaveBeenCalled()
  })
  it('waits for the document types before allowing Add or Edit', async () => {
    const template = deferred<{ data: object }>()
    templateMock.mockReturnValue(template.promise)
    renderTab()
    await screen.findByText('P1234567')

    const add = screen.getByRole('button', {
      name: /^Add$/,
    }) as HTMLButtonElement
    const edit = screen.getByRole('button', {
      name: 'Edit Passport identifier',
    }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    expect(edit.disabled).toBe(true)

    await act(async () =>
      template.resolve({
        data: { allowedDocumentTypes: [{ id: 1, name: 'Passport' }] },
      })
    )
    await waitFor(() => expect(add.disabled).toBe(false))
    expect(edit.disabled).toBe(false)
  })

  it('offers a retry when the document types cannot be loaded', async () => {
    templateMock.mockRejectedValueOnce(new Error('Network Error'))
    renderTab()

    expect(
      await screen.findByText(
        'Could not load the document types, so identifiers cannot be added or edited.'
      )
    ).toBeTruthy()
    const add = screen.getByRole('button', {
      name: /^Add$/,
    }) as HTMLButtonElement
    expect(add.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(add.disabled).toBe(false))
    expect(templateMock).toHaveBeenCalledTimes(2)
  })

  it('says when no document types are set up', async () => {
    templateMock.mockResolvedValue({ data: { allowedDocumentTypes: [] } })
    renderTab()
    await screen.findByText('P1234567')
    const add = screen.getByRole('button', {
      name: /^Add$/,
    }) as HTMLButtonElement
    await waitFor(() => expect(add.disabled).toBe(false))

    fireEvent.click(add)

    expect(
      await screen.findByText(
        'No document types are set up. Add values to the Customer Identifier code under Admin > System > Codes.'
      )
    ).toBeTruthy()
  })

  it('closes an open dialog when the client changes', async () => {
    renderTab()
    await screen.findByText('P1234567')
    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Document Key'), {
      target: { value: 'DRAFT-66' },
    })

    // In the app this is browser back or forward; the open dialog hides the
    // rest of the page from queries, hence hidden.
    fireEvent.click(
      screen.getByRole('button', { name: 'Go to client 67', hidden: true })
    )

    expect(await screen.findByText('ID-555')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('P1234567')).toBeNull()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('closes a pending delete confirmation when the client changes', async () => {
    renderTab()
    await screen.findByText('P1234567')
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Passport identifier' })
    )
    await screen.findByRole('alertdialog')

    fireEvent.click(
      screen.getByRole('button', { name: 'Go to client 67', hidden: true })
    )

    expect(await screen.findByText('ID-555')).toBeTruthy()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(deleteMock).not.toHaveBeenCalled()
  })

  it("does not reload the previous client's list after a late delete", async () => {
    const deletion = deferred<{ data: object }>()
    deleteMock.mockReturnValue(deletion.promise)
    renderTab()
    await screen.findByText('P1234567')
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Passport identifier' })
    )
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith(66, 7))

    fireEvent.click(
      screen.getByRole('button', { name: 'Go to client 67', hidden: true })
    )
    await screen.findByText('ID-555')

    await act(async () => deletion.resolve({ data: { resourceId: 7 } }))

    expect(listMock.mock.calls.filter(([id]) => id === 66)).toHaveLength(1)
    expect(screen.getByText('ID-555')).toBeTruthy()
    expect(screen.queryByText('P1234567')).toBeNull()
  })
  it('clears an old error once a field is changed', async () => {
    renderTab()
    await screen.findByText('P1234567')
    const add = screen.getByRole('button', {
      name: /^Add$/,
    }) as HTMLButtonElement
    await waitFor(() => expect(add.disabled).toBe(false))
    fireEvent.click(add)
    const dialog = await screen.findByRole('dialog')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))
    expect(
      await within(dialog).findByText(
        'Document type and document key are required.'
      )
    ).toBeTruthy()

    fireEvent.change(within(dialog).getByLabelText('Document Key'), {
      target: { value: 'ID-777' },
    })

    expect(
      within(dialog).queryByText('Document type and document key are required.')
    ).toBeNull()
  })

  it('puts focus back on the button that opened a dialog', async () => {
    renderTab()
    await screen.findByText('P1234567')
    const add = screen.getByRole('button', {
      name: /^Add$/,
    }) as HTMLButtonElement
    await waitFor(() => expect(add.disabled).toBe(false))

    add.focus()
    fireEvent.click(add)
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(document.activeElement).toBe(add))

    const remove = screen.getByRole('button', {
      name: 'Delete Passport identifier',
    })
    remove.focus()
    fireEvent.click(remove)
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(document.activeElement).toBe(remove))
  })

  it('keeps a document draft under another identifier while the list reloads', async () => {
    const OTHER = { ...NATIONAL_ID, clientId: 66 }
    listMock.mockResolvedValue({ data: [PASSPORT, OTHER] })
    deleteMock.mockResolvedValue({ data: { resourceId: 9 } })
    renderTab()
    await screen.findByText('ID-555')
    const draft = screen.getByLabelText(
      'Document name for identifier 7'
    ) as HTMLInputElement
    fireEvent.change(draft, { target: { value: 'Passport scan' } })
    const reload = deferred<{ data: object[] }>()
    listMock.mockReturnValue(reload.promise)

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Id identifier' })
    )
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2))

    // While the list reloads, the deleted identifier and its documents are
    // already gone; the other row stays, with its draft, but its actions wait.
    expect(screen.queryByText('ID-555')).toBeNull()
    expect(screen.queryByLabelText('Document name for identifier 9')).toBeNull()
    expect(screen.getByLabelText('Document name for identifier 7')).toBe(draft)
    expect(
      (
        screen.getByRole('button', {
          name: 'Delete Passport identifier',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)
    expect(
      (
        screen.getByRole('button', {
          name: 'Edit Passport identifier',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)

    await act(async () => reload.resolve({ data: [PASSPORT] }))
    await waitFor(() =>
      expect(
        (
          screen.getByRole('button', {
            name: 'Edit Passport identifier',
          }) as HTMLButtonElement
        ).disabled
      ).toBe(false)
    )
    expect(screen.queryByText('ID-555')).toBeNull()
    expect(screen.getByLabelText('Document name for identifier 7')).toBe(draft)
    expect(draft.value).toBe('Passport scan')
  })

  it('offers Retry when the identifiers fail to load', async () => {
    listMock.mockRejectedValueOnce(new Error('Network Error'))
    renderTab()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(
      'Could not load identifiers. Please try again.'
    )
    expect(screen.queryByText('No identifiers')).toBeNull()

    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
    await screen.findByText('P1234567')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(listMock).toHaveBeenCalledTimes(2)
  })

  it('keeps the sections and their drafts when a reload fails', async () => {
    const OTHER = { ...NATIONAL_ID, clientId: 66 }
    listMock.mockResolvedValue({ data: [PASSPORT, OTHER] })
    deleteMock.mockResolvedValue({ data: { resourceId: 9 } })
    renderTab()
    await screen.findByText('ID-555')
    const draft = screen.getByLabelText(
      'Document name for identifier 7'
    ) as HTMLInputElement
    fireEvent.change(draft, { target: { value: 'Passport scan' } })
    listMock.mockRejectedValueOnce(new Error('Network Error'))

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Id identifier' })
    )
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(
      'Could not load identifiers. Please try again.'
    )
    // The draft stays, and the row's actions wait for a successful Retry.
    expect(screen.getByLabelText('Document name for identifier 7')).toBe(draft)
    expect(draft.value).toBe('Passport scan')
    const edit = screen.getByRole('button', {
      name: 'Edit Passport identifier',
    }) as HTMLButtonElement
    const remove = screen.getByRole('button', {
      name: 'Delete Passport identifier',
    }) as HTMLButtonElement
    expect(edit.disabled).toBe(true)
    expect(remove.disabled).toBe(true)

    listMock.mockResolvedValue({ data: [PASSPORT] })
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(edit.disabled).toBe(false))
    expect(remove.disabled).toBe(false)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('Document name for identifier 7')).toBe(draft)
    expect(draft.value).toBe('Passport scan')
  })

  it('keeps the identifier and its documents when the delete fails', async () => {
    deleteMock.mockRejectedValue(new Error('Network Error'))
    renderTab()
    await screen.findByText('P1234567')

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Passport identifier' })
    )
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to delete the identifier.'
    )
    expect(screen.getByText('P1234567')).toBeTruthy()
    expect(screen.getByLabelText('Document name for identifier 7')).toBeTruthy()
    expect(listMock).toHaveBeenCalledTimes(1)
  })

  it('focuses Add after a delete removes the Delete button', async () => {
    deleteMock.mockResolvedValue({ data: { resourceId: 7 } })
    renderTab()
    await screen.findByText('P1234567')
    const add = screen.getByRole('button', {
      name: /^Add$/,
    }) as HTMLButtonElement
    await waitFor(() => expect(add.disabled).toBe(false))
    listMock.mockResolvedValue({ data: [] })

    const remove = screen.getByRole('button', {
      name: 'Delete Passport identifier',
    })
    remove.focus()
    fireEvent.click(remove)
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByText('P1234567')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(add))
  })
  it('focuses Retry after a delete while the document types failed to load', async () => {
    templateMock.mockRejectedValue(new Error('Network Error'))
    deleteMock.mockResolvedValue({ data: { resourceId: 7 } })
    renderTab()
    await screen.findByText('P1234567')
    const retry = await screen.findByRole('button', { name: 'Retry' })
    listMock.mockResolvedValue({ data: [] })

    const remove = screen.getByRole('button', {
      name: 'Delete Passport identifier',
    })
    remove.focus()
    fireEvent.click(remove)
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByText('P1234567')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(retry))
  })

  it('focuses the heading after a delete while the document types load', async () => {
    templateMock.mockReturnValue(deferred<{ data: object }>().promise)
    deleteMock.mockResolvedValue({ data: { resourceId: 7 } })
    renderTab()
    await screen.findByText('P1234567')
    listMock.mockResolvedValue({ data: [] })

    const remove = screen.getByRole('button', {
      name: 'Delete Passport identifier',
    })
    remove.focus()
    fireEvent.click(remove)
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByText('P1234567')).toBeNull())
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Client Identity' })
      )
    )
  })
})
