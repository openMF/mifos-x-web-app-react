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
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { listMock, templateMock, addMock, updateMock, fieldConfigMock } =
  vi.hoisted(() => ({
    listMock: vi.fn(),
    templateMock: vi.fn(),
    addMock: vi.fn(),
    updateMock: vi.fn(),
    fieldConfigMock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientsAddressApi: class {
    getAddresses1 = listMock
    getAddressesTemplate = templateMock
    addClientAddress = addMock
    updateClientAddress = updateMock
  },
  EntityFieldConfigurationApi: class {
    getAddresses = fieldConfigMock
  },
}))

import ClientsAddressTab from '../ClientsAddressTab'

const PERMANENT = {
  addressId: 5,
  addressType: 'Permanent',
  addressTypeId: 23,
  isActive: true,
  addressLine1: '221 FC Road',
  addressLine2: '',
  city: 'Pune',
  stateProvinceId: 27,
  stateName: 'Maharashtra',
  countryId: 25,
  countryName: 'India',
  postalCode: '411004',
}

/** An address that belongs to client 4. */
const OTHER_CLIENT_ADDRESS = {
  ...PERMANENT,
  addressId: 9,
  addressLine1: '12 MG Road',
}

/** A standard Fineract ADDRESS field configuration. */
const field = (name: string, isEnabled = true, isMandatory = false) => ({
  field: name,
  isEnabled,
  isMandatory,
})
const FIELD_CONFIG = [
  field('addressType'),
  field('addressLine1'),
  field('addressLine2'),
  field('addressLine3'),
  field('townVillage', false),
  field('city'),
  field('countyDistrict', false),
  field('stateProvinceId'),
  field('countryId'),
  field('postalCode'),
  field('isActive'),
]

/** A promise the test settles itself, to hold a request in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Moves the route to another client while the tab stays on screen. */
function GoToClient4() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate('/clients/4/address')}>
      Go to client 4
    </button>
  )
}

function renderTab() {
  return render(
    <MemoryRouter initialEntries={['/clients/3/address']}>
      <GoToClient4 />
      <Routes>
        <Route path="/clients/:id/address" element={<ClientsAddressTab />} />
      </Routes>
    </MemoryRouter>
  )
}

/** Opens a Radix select by its label and picks one of its options. */
function choose(label: string, option: string) {
  fireEvent.keyDown(screen.getByLabelText(label), { key: 'Enter' })
  fireEvent.click(screen.getByRole('option', { name: option }))
}

/** Waits until the list and the form settings have loaded. */
async function renderLoadedTab() {
  renderTab()
  await screen.findByText('221 FC Road')
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: /^Add$/ }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  )
}

async function openAddDialog() {
  await renderLoadedTab()
  fireEvent.click(screen.getByRole('button', { name: /^Add$/ }))
  return screen.findByRole('dialog')
}

async function openEditDialog() {
  await renderLoadedTab()
  fireEvent.click(
    screen.getByRole('button', { name: 'Edit Permanent address' })
  )
  return screen.findByRole('dialog')
}

const isChecked = (element: HTMLElement) =>
  element.getAttribute('aria-checked') === 'true'

describe('ClientsAddressTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listMock.mockImplementation((clientId: number) =>
      Promise.resolve({
        data: clientId === 4 ? [OTHER_CLIENT_ADDRESS] : [PERMANENT],
      })
    )
    templateMock.mockResolvedValue({
      data: {
        addressTypeIdOptions: [
          { id: 23, name: 'Permanent' },
          { id: 24, name: 'Residential' },
        ],
        stateProvinceIdOptions: [{ id: 27, name: 'Maharashtra' }],
        countryIdOptions: [{ id: 25, name: 'India' }],
      },
    })
    fieldConfigMock.mockResolvedValue({ data: FIELD_CONFIG })
  })

  afterEach(() => {
    cleanup()
  })

  it('shows each address with an active switch and an Edit button', async () => {
    await renderLoadedTab()

    expect(screen.getByText('Pune, Maharashtra, 411004, India')).toBeTruthy()
    const toggle = screen.getByRole('switch', {
      name: 'Permanent address active',
    })
    expect(isChecked(toggle)).toBe(true)
    expect(
      screen.getByRole('button', { name: 'Edit Permanent address' })
    ).toBeTruthy()
    expect(fieldConfigMock).toHaveBeenCalledWith('ADDRESS')
  })

  it('offers the address types from the template, not fixed values', async () => {
    await openAddDialog()

    fireEvent.keyDown(screen.getByLabelText('Address Type'), { key: 'Enter' })

    expect(screen.getByRole('option', { name: 'Permanent' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Residential' })).toBeTruthy()
    expect(screen.queryByRole('option', { name: 'Home' })).toBeNull()
  })

  it('keeps Postal Code, City and Country separate', async () => {
    const dialog = await openAddDialog()

    fireEvent.change(within(dialog).getByLabelText('Postal Code'), {
      target: { value: '411001' },
    })

    expect(
      (within(dialog).getByLabelText('Postal Code') as HTMLInputElement).value
    ).toBe('411001')
    expect(
      (within(dialog).getByLabelText('City') as HTMLInputElement).value
    ).toBe('')
    expect(within(dialog).getByLabelText('Country').textContent).toContain(
      'Select a country'
    )
  })

  it('only shows the fields the field configuration switches on', async () => {
    const dialog = await openAddDialog()

    expect(within(dialog).getByLabelText('Address Line 1')).toBeTruthy()
    expect(within(dialog).queryByLabelText('Town / Village')).toBeNull()
    expect(within(dialog).queryByLabelText('County / District')).toBeNull()
  })

  it('saves a new address with its type and shows it after the reload', async () => {
    addMock.mockResolvedValue({ data: { resourceId: 6 } })
    const dialog = await openAddDialog()
    listMock.mockResolvedValue({
      data: [
        PERMANENT,
        {
          addressId: 6,
          addressType: 'Residential',
          isActive: true,
          addressLine1: 'Plot 7, Baner Road',
        },
      ],
    })

    choose('Address Type', 'Residential')
    fireEvent.change(within(dialog).getByLabelText('Address Line 1'), {
      target: { value: ' Plot 7, Baner Road ' },
    })
    fireEvent.change(within(dialog).getByLabelText('City'), {
      target: { value: 'Pune' },
    })
    choose('State', 'Maharashtra')
    fireEvent.change(within(dialog).getByLabelText('Postal Code'), {
      target: { value: '411045' },
    })
    choose('Country', 'India')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(addMock).toHaveBeenCalledWith(
        3,
        {
          addressLine1: 'Plot 7, Baner Road',
          addressLine2: '',
          addressLine3: '',
          city: 'Pune',
          postalCode: '411045',
          stateProvinceId: 27,
          countryId: 25,
          isActive: true,
        },
        24
      )
    })
    expect(await screen.findByText('Plot 7, Baner Road')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks for the address type before sending anything', async () => {
    const dialog = await openAddDialog()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    expect(
      await within(dialog).findByText('Please fill in: Address Type.')
    ).toBeTruthy()
    expect(addMock).not.toHaveBeenCalled()
  })

  it('asks for the fields the field configuration makes mandatory', async () => {
    fieldConfigMock.mockResolvedValue({
      data: FIELD_CONFIG.map(f =>
        f.field === 'city' ? { ...f, isMandatory: true } : f
      ),
    })
    const dialog = await openAddDialog()

    choose('Address Type', 'Residential')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    expect(
      await within(dialog).findByText('Please fill in: City.')
    ).toBeTruthy()
    expect(addMock).not.toHaveBeenCalled()
  })

  it("shows Fineract's reason in the dialog when the save is refused", async () => {
    addMock.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          defaultUserMessage: 'Validation errors exist.',
          errors: [
            { defaultUserMessage: 'The parameter `city` is mandatory.' },
          ],
        },
      },
    })
    const dialog = await openAddDialog()

    choose('Address Type', 'Residential')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    expect(
      await within(dialog).findByText('The parameter `city` is mandatory.')
    ).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('locks the form while a save is in flight and unlocks it after a refusal', async () => {
    const save = deferred<{ data: object }>()
    addMock.mockReturnValue(save.promise)
    const dialog = await openAddDialog()
    const inputs = ['Address Line 1', 'City', 'Postal Code'].map(
      name => within(dialog).getByLabelText(name) as HTMLInputElement
    )
    const controls = [
      ...['Address Type', 'State', 'Country'].map(name =>
        within(dialog).getByLabelText(name)
      ),
      within(dialog).getByRole('switch'),
    ] as HTMLButtonElement[]
    const locked = () => [
      ...inputs.map(input => input.readOnly),
      ...controls.map(control => control.disabled),
    ]

    choose('Address Type', 'Residential')
    expect(locked()).toEqual(Array(7).fill(false))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(addMock).toHaveBeenCalledTimes(1))
    expect(locked()).toEqual(Array(7).fill(true))

    await act(async () => save.reject(new Error('Network Error')))
    await waitFor(() => expect(locked()).toEqual(Array(7).fill(false)))
  })

  it('edits an address, keeping its type and active state', async () => {
    updateMock.mockResolvedValue({ data: { resourceId: 5 } })
    const dialog = await openEditDialog()
    listMock.mockResolvedValue({
      data: [{ ...PERMANENT, addressLine1: '223 FC Road' }],
    })

    expect(within(dialog).getByText('Edit Client Address')).toBeTruthy()
    // The type is shown, not changed.
    expect(within(dialog).queryByLabelText('Address Type')).toBeNull()
    expect(within(dialog).getByText('Permanent')).toBeTruthy()
    const line1 = within(dialog).getByLabelText(
      'Address Line 1'
    ) as HTMLInputElement
    expect(line1.value).toBe('221 FC Road')

    fireEvent.change(line1, { target: { value: '223 FC Road' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(3, {
        addressLine1: '223 FC Road',
        addressLine2: '',
        addressLine3: '',
        city: 'Pune',
        postalCode: '411004',
        stateProvinceId: 27,
        countryId: 25,
        addressId: 5,
        isActive: true,
      })
    })
    expect(await screen.findByText('223 FC Road')).toBeTruthy()
  })

  it('asks for a new value instead of clearing a saved one, which Fineract ignores', async () => {
    const dialog = await openEditDialog()

    fireEvent.change(within(dialog).getByLabelText('City'), {
      target: { value: ' ' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    expect(
      await within(dialog).findByText(
        'A saved value cannot be removed, only replaced. Enter a new value for: City.'
      )
    ).toBeTruthy()
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('disables an active address with the switch and shows it after the reload', async () => {
    updateMock.mockResolvedValue({ data: { resourceId: 5 } })
    await renderLoadedTab()
    listMock.mockResolvedValue({ data: [{ ...PERMANENT, isActive: false }] })

    fireEvent.click(
      screen.getByRole('switch', { name: 'Permanent address active' })
    )

    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith(3, {
        addressId: 5,
        isActive: false,
      })
    )
    await waitFor(() =>
      expect(
        isChecked(
          screen.getByRole('switch', { name: 'Permanent address active' })
        )
      ).toBe(false)
    )
    expect(screen.getByText('Inactive')).toBeTruthy()
  })

  it('enables an inactive address with the switch', async () => {
    listMock.mockResolvedValue({ data: [{ ...PERMANENT, isActive: false }] })
    updateMock.mockResolvedValue({ data: { resourceId: 5 } })
    await renderLoadedTab()

    const toggle = screen.getByRole('switch', {
      name: 'Permanent address active',
    })
    expect(isChecked(toggle)).toBe(false)
    fireEvent.click(toggle)

    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith(3, {
        addressId: 5,
        isActive: true,
      })
    )
  })

  it('shows why the status could not be changed', async () => {
    updateMock.mockRejectedValue(new Error('Network Error'))
    await renderLoadedTab()

    fireEvent.click(
      screen.getByRole('switch', { name: 'Permanent address active' })
    )

    expect(
      await screen.findByText('Failed to change the address status.')
    ).toBeTruthy()
  })

  it('keeps Edit unavailable while a status change is saving', async () => {
    const update = deferred<{ data: object }>()
    updateMock.mockReturnValue(update.promise)
    await renderLoadedTab()
    const edit = screen.getByRole('button', {
      name: 'Edit Permanent address',
    }) as HTMLButtonElement

    fireEvent.click(
      screen.getByRole('switch', { name: 'Permanent address active' })
    )
    expect(edit.disabled).toBe(true)

    await act(async () => update.resolve({ data: { resourceId: 5 } }))
    await waitFor(() => expect(edit.disabled).toBe(false))
  })

  it('keeps Edit and the switch unavailable while a saved edit reloads the list', async () => {
    updateMock.mockResolvedValue({ data: { resourceId: 5 } })
    const dialog = await openEditDialog()
    const reload = deferred<{ data: object[] }>()
    listMock.mockReturnValue(reload.promise)

    fireEvent.change(within(dialog).getByLabelText('Address Line 1'), {
      target: { value: '223 FC Road' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    // The old row is still on screen until the reload answers.
    const edit = screen.getByRole('button', {
      name: 'Edit Permanent address',
    }) as HTMLButtonElement
    const toggle = screen.getByRole('switch', {
      name: 'Permanent address active',
    }) as HTMLButtonElement
    expect(screen.getByText(/221 FC Road/)).toBeTruthy()
    expect(edit.disabled).toBe(true)
    expect(toggle.disabled).toBe(true)

    await act(async () =>
      reload.resolve({ data: [{ ...PERMANENT, addressLine1: '223 FC Road' }] })
    )
    await waitFor(() => expect(edit.disabled).toBe(false))
    expect(toggle.disabled).toBe(false)
    expect(screen.getByText(/223 FC Road/)).toBeTruthy()
  })

  it('waits for the field configuration before allowing Add or Edit', async () => {
    const fieldConfig = deferred<{ data: object[] }>()
    fieldConfigMock.mockReturnValue(fieldConfig.promise)
    renderTab()
    await screen.findByText('221 FC Road')

    const add = screen.getByRole('button', {
      name: /^Add$/,
    }) as HTMLButtonElement
    const edit = screen.getByRole('button', {
      name: 'Edit Permanent address',
    }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    expect(edit.disabled).toBe(true)

    await act(async () => fieldConfig.resolve({ data: FIELD_CONFIG }))
    await waitFor(() => expect(add.disabled).toBe(false))
    expect(edit.disabled).toBe(false)
  })

  it('offers a retry when the form settings cannot be loaded', async () => {
    fieldConfigMock.mockRejectedValueOnce(new Error('Network Error'))
    renderTab()

    expect(
      await screen.findByText(
        'Could not load the address types and fields, so addresses cannot be added or edited.'
      )
    ).toBeTruthy()
    const add = screen.getByRole('button', {
      name: /^Add$/,
    }) as HTMLButtonElement
    expect(add.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(add.disabled).toBe(false))
    expect(fieldConfigMock).toHaveBeenCalledTimes(2)
  })

  it('leaves out isActive where the organisation has switched it off', async () => {
    fieldConfigMock.mockResolvedValue({
      data: FIELD_CONFIG.map(f =>
        f.field === 'isActive' ? { ...f, isEnabled: false } : f
      ),
    })
    addMock.mockResolvedValue({ data: { resourceId: 6 } })
    const dialog = await openAddDialog()

    expect(screen.queryByRole('switch', { name: /address active/ })).toBeNull()
    expect(within(dialog).queryByLabelText('Active')).toBeNull()

    choose('Address Type', 'Residential')
    fireEvent.change(within(dialog).getByLabelText('Address Line 1'), {
      target: { value: 'Plot 7, Baner Road' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(addMock).toHaveBeenCalled())
    expect(addMock.mock.calls[0][1]).not.toHaveProperty('isActive')
  })

  it('does not save an active address where isActive is switched off, as Fineract would deactivate it', async () => {
    fieldConfigMock.mockResolvedValue({
      data: FIELD_CONFIG.map(f =>
        f.field === 'isActive' ? { ...f, isEnabled: false } : f
      ),
    })
    const dialog = await openEditDialog()

    expect(
      within(dialog).getByText(/Fineract would save the address as inactive/)
    ).toBeTruthy()
    const submit = within(dialog).getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.submit(submit.closest('form')!)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('edits an inactive address where isActive is switched off, which keeps it inactive', async () => {
    fieldConfigMock.mockResolvedValue({
      data: FIELD_CONFIG.map(f =>
        f.field === 'isActive' ? { ...f, isEnabled: false } : f
      ),
    })
    listMock.mockResolvedValue({ data: [{ ...PERMANENT, isActive: false }] })
    updateMock.mockResolvedValue({ data: { resourceId: 5 } })
    const dialog = await openEditDialog()

    expect(
      within(dialog).queryByText(/Fineract would save the address as inactive/)
    ).toBeNull()
    fireEvent.change(within(dialog).getByLabelText('Address Line 1'), {
      target: { value: '223 FC Road' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(updateMock).toHaveBeenCalled())
    expect(updateMock.mock.calls[0][1]).not.toHaveProperty('isActive')
    expect(updateMock.mock.calls[0][1]).toMatchObject({
      addressId: 5,
      addressLine1: '223 FC Road',
    })
  })

  it('closes an open dialog and hides the old rows when the client changes', async () => {
    const dialog = await openAddDialog()
    fireEvent.change(within(dialog).getByLabelText('Address Line 1'), {
      target: { value: 'Draft for client 3' },
    })

    // In the app this is browser back or forward; the open dialog hides the
    // rest of the page from queries, hence hidden.
    fireEvent.click(
      screen.getByRole('button', { name: 'Go to client 4', hidden: true })
    )

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('221 FC Road')).toBeNull()
    expect(await screen.findByText('12 MG Road')).toBeTruthy()
    expect(addMock).not.toHaveBeenCalled()
  })

  it("does not reload the previous client's list after a late status change", async () => {
    const update = deferred<{ data: object }>()
    updateMock.mockReturnValue(update.promise)
    await renderLoadedTab()

    fireEvent.click(
      screen.getByRole('switch', { name: 'Permanent address active' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Go to client 4' }))
    await screen.findByText('12 MG Road')

    await act(async () => update.resolve({ data: { resourceId: 5 } }))

    expect(
      listMock.mock.calls.filter(([clientId]) => clientId === 3)
    ).toHaveLength(1)
    expect(screen.getByText('12 MG Road')).toBeTruthy()
    expect(screen.queryByText('221 FC Road')).toBeNull()
  })
  it('puts focus back on the button that opened the dialog', async () => {
    await renderLoadedTab()
    const add = screen.getByRole('button', { name: /^Add$/ })
    add.focus()
    fireEvent.click(add)
    let dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(document.activeElement).toBe(add))

    const edit = screen.getByRole('button', { name: 'Edit Permanent address' })
    edit.focus()
    fireEvent.click(edit)
    dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(document.activeElement).toBe(edit))
  })
})
