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
} from '@testing-library/react'
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import CreateStandingInstruction from './CreateStandingInstruction'

const { templateMock, createMock } = vi.hoisted(() => ({
  templateMock: vi.fn(),
  createMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  StandingInstructionsApi: class {
    template6 = templateMock
    create5 = createMock
  },
}))

vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

// A plain select, so the test can pick an option. Like the real one, it
// reports '' when it is given a value that none of its options has.
vi.mock('@/components/custom/select/AppSelect', async () => {
  const { useEffect, useRef } = await import('react')
  const PlainSelect = ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
    disabled,
    selectRequired,
    selectInvalid,
    selectDescribedBy,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (value: string) => void
    selectOptions: { id: number | string; name: string }[]
    disabled?: boolean
    selectRequired?: boolean
    selectInvalid?: boolean
    selectDescribedBy?: string
  }) => {
    const previous = useRef(selectValue)
    useEffect(() => {
      if (previous.current === selectValue) return
      previous.current = selectValue
      const known = selectOptions.some(opt => String(opt.id) === selectValue)
      if (selectValue && !known) selectOnChange('')
    })
    return (
      <select
        aria-label={selectLabel}
        aria-required={selectRequired || undefined}
        aria-invalid={selectInvalid || undefined}
        aria-describedby={selectDescribedBy}
        value={selectValue}
        disabled={disabled}
        onChange={e => selectOnChange(e.target.value)}
      >
        <option value="">Select</option>
        {selectOptions.map(opt => (
          <option key={opt.id} value={String(opt.id)}>
            {opt.name}
          </option>
        ))}
      </select>
    )
  }
  return { default: PlainSelect }
})

const listPath = '/clients/42/standing-instructions'

// Gives back what Fineract gives for the choices made so far
const serverTemplate = (...args: unknown[]) => {
  const [
    ,
    fromClientId,
    ,
    fromAccountType,
    toOfficeId,
    toClientId,
    ,
    toAccountType,
    transferType,
  ] = args as (number | undefined)[]
  const savings = { id: 2, value: 'Savings Account' }
  const loan = { id: 1, value: 'Loan Account' }
  return {
    data: {
      ...(fromClientId && {
        fromClient: {
          displayName: 'Ana Silva',
          officeId: 7,
          officeName: 'Head Office',
        },
      }),
      transferTypeOptions: [
        { id: 1, value: 'Account Transfer' },
        { id: 2, value: 'Loan Repayment' },
      ],
      priorityOptions: [{ id: 3, value: 'Medium Priority' }],
      statusOptions: [{ id: 1, value: 'Active' }],
      fromAccountTypeOptions: transferType ? [savings] : [savings, loan],
      fromAccountOptions:
        fromClientId && fromAccountType === 2
          ? [{ id: 11, accountNo: '000011', productName: 'Everyday Savings' }]
          : undefined,
      toOfficeOptions: [
        { id: 7, name: 'Head Office' },
        { id: 8, name: 'Branch Office' },
      ],
      toClientOptions:
        toOfficeId === 7
          ? [{ id: 42, displayName: 'Ana Silva' }]
          : toOfficeId === 8
            ? [
                { id: 43, displayName: 'Ben Cruz' },
                { id: 44, displayName: 'Cy Diaz' },
              ]
            : undefined,
      toAccountTypeOptions:
        transferType === 2
          ? [loan]
          : transferType === 1
            ? [savings]
            : [loan, savings],
      toAccountOptions:
        (toClientId || toOfficeId === 7) && toAccountType
          ? [{ id: 12, accountNo: '000012', productName: 'Holiday Savings' }]
          : undefined,
      instructionTypeOptions: [
        { id: 1, value: 'Fixed' },
        { id: 2, value: 'Dues' },
      ],
      recurrenceTypeOptions: [
        { id: 1, value: 'Periodic Recurrence' },
        { id: 2, value: 'As Per Dues Recurrence' },
      ],
      recurrenceFrequencyOptions: [
        { id: 1, code: 'x.weeks', value: 'Weeks' },
        { id: 2, code: 'x.months', value: 'Months' },
        { id: 5, code: 'periodFrequencyType.invalid', value: 'Invalid' },
      ],
    },
  }
}

const deferred = () => {
  let resolve!: (value: unknown) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const ListPage = () => {
  const { state } = useLocation()
  return <div>List page: {state?.successMessage}</div>
}

const renderPage = (path = `${listPath}/create`) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/elsewhere">Leave page</Link>
      <Routes>
        <Route path="/elsewhere" element={<div>Elsewhere</div>} />
        <Route path="/clients/:id/general" element={<div>Client page</div>} />
        <Route
          path="/clients/:id/standing-instructions"
          element={<ListPage />}
        />
        <Route
          path="/clients/:id/standing-instructions/create"
          element={<CreateStandingInstruction />}
        />
      </Routes>
    </MemoryRouter>
  )

const select = (label: string) =>
  screen.getByRole<HTMLSelectElement>('combobox', { name: `${label} *` })
const choose = (label: string, value: string) =>
  fireEvent.change(select(label), { target: { value } })
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(`${label} *`), { target: { value } })
const optionNames = (label: string) =>
  Array.from(select(label).options).map(option => option.textContent)
const saveButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Save' })

/** Waits for every reload to finish, which is when Save opens up again */
const settled = () => waitFor(() => expect(saveButton().disabled).toBe(false))

const loaded = async () => {
  await screen.findByDisplayValue('Ana Silva')
  await settled()
}

const fillForm = async () => {
  await loaded()
  type('Name', 'Rent')
  choose('Type', '1')
  choose('Priority', '3')
  choose('Status', '1')
  await settled()
  choose('From account', '11')
  await settled()
  choose('Destination', '1')
  await settled()
  choose('To account type', '2')
  await settled()
  choose('To account', '12')
  await settled()
  choose('Instruction type', '1')
  type('Amount', '250')
  type('Valid from', '2026-12-01')
  type('Valid to', '2027-12-31')
  choose('Recurrence type', '1')
  type('Interval', '2')
  choose('Frequency', '2')
  type('Day and month', '2027-01-05')
}

const sentBody = {
  name: 'Rent',
  transferType: '1',
  priority: '3',
  status: '1',
  fromOfficeId: '7',
  fromClientId: '42',
  fromAccountType: '2',
  fromAccountId: '11',
  toOfficeId: '7',
  toClientId: '42',
  toAccountType: '2',
  toAccountId: '12',
  instructionType: '1',
  amount: '250',
  validFrom: '01 December 2026',
  validTill: '31 December 2027',
  recurrenceType: '1',
  recurrenceInterval: '2',
  recurrenceFrequency: '2',
  recurrenceOnMonthDay: '05 January',
  locale: 'en',
  dateFormat: 'dd MMMM yyyy',
  monthDayFormat: 'dd MMMM',
}

const description = (element: HTMLElement) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map(id => document.getElementById(id)?.textContent)

const httpError = (status: number, data?: unknown) => ({
  isAxiosError: true,
  response: { status, data },
  config: { headers: { Authorization: 'Basic secret' } },
})

describe('CreateStandingInstruction', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    templateMock.mockImplementation((...args) =>
      Promise.resolve(serverTemplate(...args))
    )
    createMock.mockResolvedValue({ data: { clientId: 42, resourceId: 9 } })
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    cleanup()
    vi.resetAllMocks()
    vi.restoreAllMocks()
  })

  it('starts on the savings accounts of the client', async () => {
    renderPage()
    await loaded()

    const [first] = templateMock.mock.calls
    expect(first.slice(0, 9)).toEqual([
      undefined,
      42,
      undefined,
      2,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect(first[9].timeout).toBe(30_000)
    expect(first[9].signal).toBeInstanceOf(AbortSignal)
    expect(select('From account type').value).toBe('2')
    expect(optionNames('From account')).toContain('Everyday Savings - 000011')
    const applicant = screen.getByLabelText<HTMLInputElement>('Applicant')
    expect(applicant.readOnly).toBe(true)
  })

  it('does not offer the invalid frequency', async () => {
    renderPage()
    await loaded()
    choose('Recurrence type', '1')

    expect(optionNames('Frequency')).toEqual(['Select', 'Weeks', 'Months'])
  })

  it('shows only the fields the choices call for', async () => {
    renderPage()
    await loaded()
    expect(screen.queryByLabelText('Amount *')).toBeNull()
    expect(screen.queryByLabelText('Interval *')).toBeNull()

    choose('Instruction type', '1')
    choose('Recurrence type', '1')
    choose('Frequency', '1')
    expect(screen.getByLabelText('Amount *')).toBeTruthy()
    expect(screen.getByLabelText('Interval *')).toBeTruthy()
    expect(screen.queryByLabelText('Day and month *')).toBeNull()

    choose('Frequency', '2')
    expect(screen.getByLabelText('Day and month *')).toBeTruthy()

    choose('Instruction type', '2')
    choose('Recurrence type', '2')
    expect(screen.queryByLabelText('Amount *')).toBeNull()
    expect(screen.queryByLabelText('Interval *')).toBeNull()
    expect(screen.queryByLabelText('Day and month *')).toBeNull()
  })

  it('locks the office and client for the own account destination', async () => {
    renderPage()
    await loaded()

    choose('Destination', '1')
    await settled()

    expect(select('To office').disabled).toBe(true)
    expect(select('To office').value).toBe('7')
    expect(select('Beneficiary').disabled).toBe(true)
    expect(select('Beneficiary').value).toBe('42')
    expect(templateMock.mock.lastCall?.slice(4, 6)).toEqual([7, 42])

    choose('Destination', '2')
    await settled()

    expect(select('To office').disabled).toBe(false)
    expect(select('To office').value).toBe('')
    expect(select('Beneficiary').disabled).toBe(false)
    expect(select('Beneficiary').value).toBe('')
  })

  it('clears a to account type the transfer type no longer offers', async () => {
    renderPage()
    await loaded()
    choose('To account type', '2')
    await settled()

    expect(templateMock.mock.lastCall?.[7]).toBe(2)

    choose('Type', '2')

    // The server is asked again without the type it no longer offers
    await waitFor(() =>
      expect(templateMock.mock.lastCall?.slice(7, 9)).toEqual([undefined, 2])
    )
  })

  it('ignores the reply to a choice that has since changed', async () => {
    renderPage()
    await loaded()
    choose('Destination', '2')
    await settled()
    const slow = deferred()
    const staleArgs: unknown[] = []
    templateMock.mockImplementationOnce((...args) => {
      staleArgs.push(...args)
      return slow.promise
    })

    choose('To office', '7')
    choose('To office', '8')
    await settled()
    await act(async () => slow.resolve(serverTemplate(...staleArgs)))

    expect(optionNames('Beneficiary')).toEqual([
      'Select',
      'Ben Cruz',
      'Cy Diaz',
    ])
    expect((staleArgs[9] as { signal: AbortSignal }).signal.aborted).toBe(true)
  })

  it('holds back the outdated list and Save while reloading', async () => {
    renderPage()
    await loaded()
    choose('Destination', '2')
    await settled()
    choose('To office', '7')
    await settled()
    templateMock.mockImplementationOnce(() => deferred().promise)

    choose('To office', '8')

    expect(select('Beneficiary').disabled).toBe(true)
    expect(optionNames('Beneficiary')).toEqual(['Select'])
    expect(select('To office').disabled).toBe(false)
    expect(select('From account').disabled).toBe(false)
    expect(saveButton().disabled).toBe(true)
  })

  it.each([
    ['From account type', '1', 'From account'],
    ['From account', '11', 'To account'],
    ['To account type', '1', 'To account'],
  ])(
    'holds back the list that a new %s makes outdated',
    async (changed, value, outdated) => {
      renderPage()
      await loaded()
      choose('Destination', '1')
      await settled()
      choose('To account type', '2')
      await settled()
      templateMock.mockImplementationOnce(() => deferred().promise)

      choose(changed, value)

      expect(select(outdated).disabled).toBe(true)
      expect(optionNames(outdated)).toEqual(['Select'])
    }
  )

  it('offers no target account until a beneficiary is chosen', async () => {
    renderPage()
    await loaded()
    choose('Destination', '2')
    await settled()
    choose('To office', '7')
    await settled()
    choose('To account type', '2')
    await settled()

    expect(select('To account').disabled).toBe(true)

    choose('Beneficiary', '42')
    await settled()

    expect(select('To account').disabled).toBe(false)
  })

  it('holds back the accounts of the previous beneficiary', async () => {
    renderPage()
    await loaded()
    choose('Destination', '2')
    await settled()
    choose('To office', '8')
    await settled()
    choose('Beneficiary', '43')
    await settled()
    choose('To account type', '2')
    await settled()
    templateMock.mockImplementationOnce(() => deferred().promise)

    choose('Beneficiary', '44')

    expect(select('To account').disabled).toBe(true)
    expect(optionNames('To account')).toEqual(['Select'])
  })

  it('offers only a fixed periodic transfer into savings', async () => {
    renderPage()
    await loaded()

    choose('To account type', '1')
    await settled()

    expect(optionNames('Instruction type')).toEqual(['Select', 'Fixed', 'Dues'])
    expect(optionNames('Recurrence type')).toHaveLength(3)

    choose('To account type', '2')
    await settled()

    expect(optionNames('Instruction type')).toEqual(['Select', 'Fixed'])
    expect(optionNames('Recurrence type')).toEqual([
      'Select',
      'Periodic Recurrence',
    ])
  })

  it('shows why Fineract refused to load the choices', async () => {
    templateMock.mockRejectedValueOnce(
      httpError(403, { defaultUserMessage: 'You may not read these.' })
    )
    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('could not be loaded')
    expect(alert.textContent).toContain('You may not read these.')
  })

  it('offers Retry when the first load fails', async () => {
    templateMock.mockRejectedValueOnce(httpError(500))
    renderPage()

    expect((await screen.findByRole('alert')).textContent).toContain(
      'could not be loaded'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    // The button goes away, so the focus must not be left on it
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Create Standing Instruction' })
    )
    await loaded()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps what was typed when a reload fails', async () => {
    renderPage()
    await loaded()
    type('Name', 'Rent')
    templateMock.mockRejectedValueOnce(httpError(500))

    choose('Type', '1')
    await screen.findByRole('alert')
    expect(saveButton().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await settled()
    expect(screen.getByDisplayValue('Rent')).toBeTruthy()
    expect(select('Type').value).toBe('1')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('rejects a client id that is not a number', async () => {
    renderPage('/clients/abc/standing-instructions/create')

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(templateMock).not.toHaveBeenCalled()
  })

  it('does not save an incomplete form', async () => {
    renderPage()
    await loaded()

    fireEvent.click(saveButton())

    expect(createMock).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByLabelText('Name *'))
    expect(select('Priority').getAttribute('aria-invalid')).toBe('true')
    const name = screen.getByLabelText('Name *')
    expect(name.getAttribute('aria-invalid')).toBe('true')
    const describedBy = name.getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'This field is required.'
    )
    expect(select('Priority').getAttribute('aria-required')).toBe('true')
    expect(description(select('Priority'))).toEqual(['This field is required.'])
  })

  it('keeps the hint of a field that also has an error', async () => {
    renderPage()
    await loaded()
    choose('Recurrence type', '1')
    choose('Frequency', '2')

    fireEvent.click(saveButton())

    expect(description(screen.getByLabelText('Day and month *'))).toEqual([
      'The year is ignored.',
      'This field is required.',
    ])
  })

  it('returns to the list on Cancel without saving', async () => {
    renderPage()
    await loaded()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByText('List page:')).toBeTruthy()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('does not offer Cancel while the save is under way', async () => {
    createMock.mockReturnValue(deferred().promise)
    renderPage()
    await fillForm()

    fireEvent.click(saveButton())

    const cancel = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Cancel',
    })
    expect(cancel.disabled).toBe(true)
  })

  it('sends the filled form and returns to the list', async () => {
    renderPage()
    await fillForm()

    fireEvent.click(saveButton())

    expect(
      await screen.findByText('List page: Standing instruction created.')
    ).toBeTruthy()
    expect(createMock).toHaveBeenCalledTimes(1)
    expect(createMock.mock.calls[0][0]).toStrictEqual(sentBody)
    expect(createMock.mock.calls[0][1]).toEqual({ timeout: 30_000 })
  })

  it('says so when the instruction waits for approval', async () => {
    createMock.mockResolvedValue({
      data: { commandId: 5, resourceId: 9, rollbackTransaction: true },
    })
    renderPage()
    await fillForm()

    fireEvent.click(saveButton())

    expect(
      await screen.findByText(
        'List page: Standing instruction sent for approval. It is not saved until it is approved.'
      )
    ).toBeTruthy()
  })

  it('saves once however often Save is pressed', async () => {
    createMock.mockReturnValue(deferred().promise)
    renderPage()
    await fillForm()
    const form = saveButton().closest('form') as HTMLFormElement

    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })

    expect(createMock).toHaveBeenCalledTimes(1)
  })

  it('locks the fields while the save is under way', async () => {
    const save = deferred()
    createMock.mockReturnValue(save.promise)
    renderPage()
    await fillForm()
    const name = screen.getByLabelText<HTMLInputElement>('Name *')

    fireEvent.click(saveButton())

    expect(name.disabled).toBe(true)
    expect(screen.getByLabelText<HTMLInputElement>('Amount *').disabled).toBe(
      true
    )
    expect(select('From account').disabled).toBe(true)

    await act(async () => save.reject(httpError(400, {})))

    expect(name.disabled).toBe(false)
    expect(select('From account').disabled).toBe(false)
  })

  it('drops the message from Fineract once a field changes', async () => {
    createMock.mockRejectedValueOnce(
      httpError(403, { defaultUserMessage: 'The name is taken.' })
    )
    renderPage()
    await fillForm()
    fireEvent.click(saveButton())
    await screen.findByText('The name is taken.')

    expect(screen.getByLabelText('Name *').hasAttribute('readonly')).toBe(false)
    type('Name', 'Rent 2')

    expect(screen.queryByText('The name is taken.')).toBeNull()
  })

  it('keeps the unconfirmed warning while fields change', async () => {
    createMock.mockRejectedValueOnce(httpError(504))
    renderPage()
    await fillForm()
    fireEvent.click(saveButton())
    await screen.findByRole('alert')

    type('Amount', '300')

    expect(screen.getByRole('alert').textContent).toContain(
      'Check the list before trying again.'
    )
  })

  it('keeps the name after an unconfirmed save', async () => {
    createMock
      .mockRejectedValueOnce(httpError(504))
      .mockRejectedValueOnce(
        httpError(403, { defaultUserMessage: 'The name is taken.' })
      )
    renderPage()
    await fillForm()
    fireEvent.click(saveButton())
    await screen.findByRole('alert')
    const name = screen.getByLabelText('Name *')

    expect(name.hasAttribute('readonly')).toBe(true)
    expect(description(name)).toContain(
      'The name is locked so that saving again cannot create a second instruction.'
    )

    // Still locked once Fineract has refused the retry
    await settled()
    fireEvent.click(saveButton())
    await screen.findByText('The name is taken.')

    expect(name.hasAttribute('readonly')).toBe(true)
    expect(createMock.mock.lastCall?.[0].name).toBe('Rent')
  })

  it('does not pull the user back after they left the page', async () => {
    const save = deferred()
    createMock.mockReturnValue(save.promise)
    renderPage()
    await fillForm()
    fireEvent.click(saveButton())

    fireEvent.click(screen.getByRole('link', { name: 'Leave page' }))
    await act(async () => save.resolve({ data: { resourceId: 9 } }))

    expect(screen.getByText('Elsewhere')).toBeTruthy()
  })

  it.each([
    [
      'the field messages from Fineract',
      httpError(400, {
        defaultUserMessage: 'Validation errors exist.',
        errors: [{ defaultUserMessage: 'The name is taken.' }],
      }),
      'The name is taken.',
    ],
    [
      'the general message from Fineract',
      httpError(403, { defaultUserMessage: 'Not allowed.' }),
      'Not allowed.',
    ],
    [
      'a plain message for a refusal without one',
      httpError(400, {}),
      'The standing instruction could not be saved.',
    ],
    [
      'that the save is unconfirmed without a reply',
      { isAxiosError: true, code: 'ECONNABORTED' },
      'Check the list before trying again.',
    ],
    [
      'that the save is unconfirmed after a gateway error',
      httpError(504),
      'Check the list before trying again.',
    ],
  ])('shows %s', async (_case, error, message) => {
    createMock.mockRejectedValueOnce(error)
    renderPage()
    await fillForm()

    fireEvent.click(saveButton())

    expect((await screen.findByRole('alert')).textContent).toContain(message)
    expect(screen.getByDisplayValue('Rent')).toBeTruthy()
    await settled()
    // the error object carries the Authorization header
    for (const call of consoleError.mock.calls as unknown[][]) {
      expect(call.every(part => typeof part === 'string')).toBe(true)
    }
    expect(consoleError).toHaveBeenCalled()
  })
})
