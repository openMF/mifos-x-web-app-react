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
import i18next from 'i18next'
import type { ComponentType, ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import enCommon from '@/locales/en-US/common.json'
import enLoans from '@/locales/en-US/loans.json'
import esCommon from '@/locales/es-ES/common.json'
import esLoans from '@/locales/es-ES/loans.json'
import frLoans from '@/locales/fr-FR/loans.json'
import itLoans from '@/locales/it-IT/loans.json'

/** A pending loan, with enough in it for every part of the pages to show */
const LOAN = vi.hoisted(() => ({
  id: 5,
  accountNo: '000000005',
  status: { id: 100, pendingApproval: true },
  principal: 1000,
  amount: 1000,
  principalPortion: 900,
  interestPortion: 100,
  currency: { code: 'USD' },
  termPeriodFrequencyType: { id: 2 },
  repaymentFrequencyType: { id: 2 },
  timeline: {},
  repaymentSchedule: {
    currency: { code: 'USD' },
    periods: [{ period: 1, dueDate: [2026, 12, 1], principalDue: 900 }],
  },
}))

const get = vi.hoisted(() => vi.fn())

vi.mock('@/lib/axios', () => ({ default: { get, post: vi.fn() } }))

vi.mock('@/fineract-api', () => {
  // Every request of every generated client answers with the loan
  class Api {
    constructor() {
      return new Proxy(this, {
        get: () => () => Promise.resolve({ data: LOAN }),
      })
    }
  }
  return {
    Configuration: class {},
    BusinessDateManagementApi: Api,
    DataTablesApi: Api,
    GlobalConfigurationApi: Api,
    LoansApi: Api,
    LoanTransactionsApi: Api,
  }
})

import AddInterestPause from '../add-interest-pause/AddInterestPause'
import AddLoanCharge from '../add-loan-charge/AddLoanCharge'
import AdjustLoanCharge from '../adjust-loan-charge/AdjustLoanCharge'
import ApproveLoan from '../approve-loan/ApproveLoan'
import AttachLoanOriginator from '../attach-loan-originator/AttachLoanOriginator'
import ChargeOff from '../charge-off/ChargeOff'
import CloseAsRescheduled from '../close-as-rescheduled/CloseAsRescheduled'
import ContractTermination from '../contract-termination/ContractTermination'
import DeleteLoan from '../delete-loan/DeleteLoan'
import Disburse from '../disburse/Disburse'
import EditRepaymentSchedule from '../edit-repayment-schedule/EditRepaymentSchedule'
import Foreclosure from '../foreclosure/Foreclosure'
import LoanReaging from '../loan-reaging/LoanReaging'
import LoanReamortize from '../loan-reamortize/LoanReamortize'
import LoansAccountClose from '../loans-account-close/LoansAccountClose'
import MakeRepayment, {
  type RepaymentCommand,
} from '../make-repayment/MakeRepayment'
import ModifyLoanApplication from '../modify-loan-application/ModifyLoanApplication'
import PrepayLoan from '../prepay-loan/PrepayLoan'
import RecoverFromGuarantor from '../recover-from-guarantor/RecoverFromGuarantor'
import RejectLoan from '../reject-loan/RejectLoan'
import SellLoan from '../sell-loan/SellLoan'
import UndoApproval from '../undo-approval/UndoApproval'
import UndoWriteOff from '../undo-write-off/UndoWriteOff'
import ViewGuarantors from '../view-guarantors/ViewGuarantors'
import WaiveInterest from '../waive-interest/WaiveInterest'
import WithdrawByClient from '../withdraw-by-client/WithdrawByClient'
import WriteOffPage from '../write-off-page/WriteOffPage'

const PAGES: Record<string, ComponentType> = {
  AddInterestPause,
  AddLoanCharge,
  AdjustLoanCharge,
  ApproveLoan,
  AttachLoanOriginator,
  ChargeOff,
  CloseAsRescheduled,
  ContractTermination,
  DeleteLoan,
  Disburse,
  EditRepaymentSchedule,
  Foreclosure,
  LoanReaging,
  LoanReamortize,
  LoansAccountClose,
  MakeRepayment,
  ModifyLoanApplication,
  PrepayLoan,
  RecoverFromGuarantor,
  RejectLoan,
  SellLoan,
  UndoApproval,
  UndoWriteOff,
  ViewGuarantors,
  WaiveInterest,
  WithdrawByClient,
  WriteOffPage,
}

const open = (page: ReactElement) =>
  render(
    <MemoryRouter
      initialEntries={['/clients/1/loans-accounts/5/actions/Action']}
    >
      <Routes>
        <Route
          path="/clients/:clientId/loans-accounts/:loanId/actions/:action"
          element={page}
        />
      </Routes>
    </MemoryRouter>
  )

type Texts = { [key: string]: string | Texts }

/** { 'fields.note': 'Note' } for { fields: { note: 'Note' } } */
const flatten = (texts: Texts, prefix = ''): Record<string, string> =>
  Object.assign(
    {},
    ...Object.entries(texts).map(([key, value]) =>
      typeof value === 'string'
        ? { [prefix + key]: value }
        : flatten(value, `${prefix}${key}.`)
    )
  )

/** English texts that are written differently in Spanish */
const ENGLISH = new Set(
  [
    [enLoans, esLoans],
    [enCommon, esCommon],
  ].flatMap(([en, es]) => {
    const spanish = flatten(es)
    return Object.entries(flatten(en))
      .filter(([key, text]) => spanish[key] !== text)
      .map(([, text]) => text)
  })
)

/** Every text and field hint on the page, without the star of a required field */
const visibleTexts = () => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const texts: string[] = []
  while (walker.nextNode()) texts.push(walker.currentNode.textContent ?? '')
  for (const element of document.querySelectorAll('[placeholder],[aria-label]'))
    texts.push(
      element.getAttribute('placeholder') ?? '',
      element.getAttribute('aria-label') ?? ''
    )
  return texts.map(text => text.trim().replace(/\*$/, '')).filter(Boolean)
}

describe('loan action pages', () => {
  beforeAll(() => {
    i18next.addResourceBundle('es-ES', 'loans', esLoans)
    i18next.addResourceBundle('es-ES', 'common', esCommon)
  })

  beforeEach(async () => {
    get.mockImplementation(async (url: string) => ({
      data: /paymenttypes|loan-originators/.test(url) ? [] : LOAN,
    }))
    await i18next.changeLanguage('es-ES')
  })

  afterEach(cleanup)

  afterAll(async () => {
    await i18next.changeLanguage('en-US')
  })

  it.each(Object.entries(PAGES))('%s shows no English', async (_name, Page) => {
    open(<Page />)
    await act(async () => {})
    for (const box of screen.queryAllByRole('checkbox')) fireEvent.click(box)

    const texts = visibleTexts()
    expect(texts.length).toBeGreaterThan(3)
    expect(texts.filter(text => ENGLISH.has(text))).toEqual([])
    // A missing key shows as the key itself
    expect(texts.filter(text => text.includes('actionPages.'))).toEqual([])
  })

  it.each<[RepaymentCommand | undefined, string]>([
    [undefined, 'Realizar reembolso'],
    ['goodwillCredit', 'Crédito de buena voluntad'],
    ['creditBalanceRefund', 'Reembolso de saldo a favor'],
    ['recoverypayment', 'Pago de recuperación'],
  ])('titles the %s transaction page "%s"', async (command, title) => {
    open(<MakeRepayment command={command} />)
    await act(async () => {})
    expect(screen.getByRole('heading', { name: title })).toBeTruthy()
  })

  it('keeps what was typed when the language changes', async () => {
    open(<ModifyLoanApplication />)
    const principal = await screen.findByLabelText<HTMLInputElement>('Capital*')
    fireEvent.change(principal, { target: { value: '2500' } })
    const requests = get.mock.calls.length

    await act(async () => {
      await i18next.changeLanguage('en-US')
    })
    expect(screen.getByLabelText<HTMLInputElement>('Principal*').value).toBe(
      '2500'
    )
    expect(get.mock.calls.length).toBe(requests)
  })

  it('counts changed installments in the singular', async () => {
    open(<EditRepaymentSchedule />)
    const amount = await screen.findByLabelText('Nuevo monto de la cuota 1')
    fireEvent.change(amount, { target: { value: '50' } })
    expect(screen.getByText(/^1 cuota modificada\./)).toBeTruthy()
  })

  it('names the loan that is about to be deleted', async () => {
    open(<DeleteLoan />)
    await waitFor(() =>
      expect(screen.getByText(/solicitud de préstamo 000000005\?/)).toBeTruthy()
    )
  })
})

describe('loan action translations', () => {
  const english = flatten(enLoans.actionPages)
  const values = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort()

  it.each([
    ['es-ES', esLoans],
    ['fr-FR', frLoans],
    ['it-IT', itLoans],
  ])('%s has every text, with the same values in it', (_language, loans) => {
    const translated = flatten(loans.actionPages)
    expect(Object.keys(translated)).toEqual(Object.keys(english))
    for (const [key, text] of Object.entries(english)) {
      expect(translated[key], key).not.toBe('')
      expect(values(translated[key]), key).toEqual(values(text))
    }
  })
})
