/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Layer 2 — Typed selector contracts.
 *
 * One of three Layer-2 contracts (along with `routes.ts` and
 * `behavior.ts`) that differ between Angular and React. All page
 * objects consume these typed maps. Specs never reference selectors
 * directly — they call page object methods only.
 *
 * Angular counterpart lives in
 * `openMF/web-app:playwright/config/selectors.ts`
 * and uses `formcontrolname` / `mat-*` selectors instead of the
 * `name` / `data-testid` selectors used here.
 *
 * Interface signatures mirror the Angular file so a port across
 * frameworks is a configuration swap, not a code rewrite.
 *
 * Historical note: the `LoginSelectors` interface previously lived
 * in `playwright/types/selectors.ts` (added in MXWAR-76). This file
 * supersedes that location — keep the same interface shape so
 * existing consumers do not break, then add interfaces for future
 * page objects alongside.
 */

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

export interface LoginSelectors {
  usernameInput: string
  passwordInput: string
  loginButton: string
  errorMessage: string
  loadingIndicator?: string
}

export const LOGIN_SELECTORS: LoginSelectors = {
  usernameInput: 'input[name="username"]',
  passwordInput: 'input[name="password"]',
  loginButton: 'submit|log\\s*in',
  errorMessage: '.text-red-500',
  loadingIndicator: 'button[type="submit"]:disabled',
}

// ---------------------------------------------------------------------------
// Dashboard / shell
// ---------------------------------------------------------------------------

export interface DashboardSelectors {
  toolbar: string
}

// The top bar is a plain `<div>`: it is neither a `<header>` nor a
// `<nav>` and has no test id. Its user menu button is on every page of
// the logged-in shell and on no other page, so it stands in for the bar.
export const DASHBOARD_SELECTORS: DashboardSelectors = {
  toolbar: 'role=button[name="User menu"]',
}

// ---------------------------------------------------------------------------
// Clients list
// ---------------------------------------------------------------------------

export interface ClientsListSelectors {
  createClientButton: string
  searchPlaceholder: string
}

export const CLIENTS_LIST_SELECTORS: ClientsListSelectors = {
  createClientButton: 'Create client',
  searchPlaceholder: 'Search by client name, external ID, mobile',
}

// ---------------------------------------------------------------------------
// Client — create form
// ---------------------------------------------------------------------------

/**
 * Every field of this form has a connected label, so the fields are found
 * by label. The values here are those labels.
 */
export interface CreateClientSelectors {
  officeLabel: string
  legalFormLabel: string
  firstnameLabel: string
  middlenameLabel: string
  lastnameLabel: string
  externalIdLabel: string
  mobileLabel: string
  emailLabel: string
  dateOfBirthLabel: string
  submittedOnLabel: string
  activeLabel: string
  activationDateLabel: string
  submitButton: string
  /** Option labels of the legal form select, by the value the specs use. */
  legalFormOptions: Record<'PERSON' | 'ENTITY', string>
  /** Panel shown in place of a page the user's role does not allow. */
  notAuthorizedRole: 'alert'
  notAuthorizedTitle: string
}

export const CREATE_CLIENT_SELECTORS: CreateClientSelectors = {
  officeLabel: 'Office',
  legalFormLabel: 'Legal Form',
  firstnameLabel: 'First Name',
  middlenameLabel: 'Middle Name',
  lastnameLabel: 'Last Name',
  externalIdLabel: 'External Id',
  mobileLabel: 'Mobile No',
  emailLabel: 'Email Address',
  dateOfBirthLabel: 'Date of Birth',
  submittedOnLabel: 'Submitted On',
  activeLabel: 'Active?',
  activationDateLabel: 'Activation Date',
  submitButton: 'Submit',
  legalFormOptions: { PERSON: 'Person', ENTITY: 'Entity' },
  notAuthorizedRole: 'alert',
  notAuthorizedTitle: "You don't have permission for this page",
}

// ---------------------------------------------------------------------------
// Shared pieces of the account and client view pages
// ---------------------------------------------------------------------------

/**
 * The view pages open their actions from one dropdown trigger in the page
 * header. The trigger has an icon and no accessible name, so it cannot be
 * found by role and name. It is the only menu trigger inside `<main>`.
 */
const HEADER_ACTIONS_BUTTON = 'main button[aria-haspopup="menu"]'

/** Success and error messages are rendered as a status region. */
const STATUS_MESSAGE = 'main [role="status"]'

// ---------------------------------------------------------------------------
// Client — view / actions
// ---------------------------------------------------------------------------

export interface ClientViewSelectors {
  actionsButton: string
  /** Menu entries that open a submenu with more actions. */
  submenuTriggers: string[]
  statusText: string
  successSnackbar: string
  /** The tabs are plain buttons in this app, not `role="tab"`. */
  tabRole: 'button'
}

export const CLIENT_VIEW_SELECTORS: ClientViewSelectors = {
  actionsButton: HEADER_ACTIONS_BUTTON,
  submenuTriggers: ['Actions', 'More', 'Applications'],
  statusText: 'Status:',
  successSnackbar: STATUS_MESSAGE,
  tabRole: 'button',
}

// ---------------------------------------------------------------------------
// Client — activate
// ---------------------------------------------------------------------------

export interface ActivateClientSelectors {
  /** Label of the date field. */
  activationDateLabel: string
  confirmButton: string
  cancelButton: string
}

export const ACTIVATE_CLIENT_SELECTORS: ActivateClientSelectors = {
  activationDateLabel: 'Activation Date',
  confirmButton: 'Confirm',
  cancelButton: 'Cancel',
}

// ---------------------------------------------------------------------------
// Client — reject / withdraw
// ---------------------------------------------------------------------------

/** Both forms are a date, a reason select and Confirm / Cancel. */
export interface ClientClosureActionSelectors {
  dateLabel: string
  reasonLabel: string
  confirmButton: string
  cancelButton: string
}

export const REJECT_CLIENT_SELECTORS: ClientClosureActionSelectors = {
  dateLabel: 'Rejected On Date',
  reasonLabel: 'Rejection Reason',
  confirmButton: 'Confirm',
  cancelButton: 'Cancel',
}

export const WITHDRAW_CLIENT_SELECTORS: ClientClosureActionSelectors = {
  dateLabel: 'Withdrawn On Date',
  reasonLabel: 'Withdrawal Reason',
  confirmButton: 'Confirm',
  cancelButton: 'Cancel',
}

// ---------------------------------------------------------------------------
// Loan account — as listed on the client page
// ---------------------------------------------------------------------------

/**
 * A client's loan account has no view page in this app yet. The loan is a
 * row of the "Loan Accounts" table on the client page, and the row has
 * one icon button per action that is valid for the loan's status.
 *
 * The buttons have an icon and no accessible name, so each is found by
 * its icon. That is the weakest locator in this suite: an `aria-label`
 * on these buttons would replace it.
 */
export interface LoanAccountViewSelectors {
  /** The table that follows the "Loan Accounts" heading. */
  loanAccountsTable: string
  /** Action name, as the specs use it, to the icon of its row button. */
  rowActionIcons: Record<string, string>
}

export const LOAN_ACCOUNT_VIEW_SELECTORS: LoanAccountViewSelectors = {
  loanAccountsTable:
    'xpath=//main//h2[normalize-space()="Loan Accounts"]/parent::div/following-sibling::div[1]//table',
  rowActionIcons: {
    Approve: 'svg.lucide-check',
    Disburse: 'svg.lucide-flag',
    'Make Repayment': 'svg.lucide-dollar-sign',
  },
}

// ---------------------------------------------------------------------------
// Loan account — actions (Approve, Disburse, ...)
// ---------------------------------------------------------------------------

/**
 * The labels of these forms are not connected to their inputs (no
 * `htmlFor`), so the inputs cannot be found by label. They are found by
 * the form row that holds the label text.
 */
export interface LoanAccountActionSelectors {
  /** A form row: the element that holds one label and its input. */
  formRow: string
  approvedOnLabel: string
  expectedDisbursementLabel: string
  disbursedOnLabel: string
  rejectedOnLabel: string
  amountLabel: string
  noteLabel: string
  submitButton: string
  cancelButton: string
}

export const LOAN_ACCOUNT_ACTION_SELECTORS: LoanAccountActionSelectors = {
  formRow: 'main form div:has(> label)',
  approvedOnLabel: 'Approved On',
  expectedDisbursementLabel: 'Expected disbursement on',
  disbursedOnLabel: 'Disbursed On',
  rejectedOnLabel: 'Rejected On',
  amountLabel: 'Transaction Amount',
  noteLabel: 'Note',
  submitButton: 'Submit',
  cancelButton: 'Cancel',
}

// ---------------------------------------------------------------------------
// Savings account — view
// ---------------------------------------------------------------------------

export interface SavingsAccountViewSelectors {
  actionsButton: string
  moreSubmenuTrigger: string
  /** Text of the balance line in the page header. */
  accountBalanceText: string
  successSnackbar: string
  tabRole: 'button'
}

export const SAVINGS_ACCOUNT_VIEW_SELECTORS: SavingsAccountViewSelectors = {
  actionsButton: HEADER_ACTIONS_BUTTON,
  moreSubmenuTrigger: 'More',
  accountBalanceText: 'Current Balance',
  successSnackbar: STATUS_MESSAGE,
  tabRole: 'button',
}

// ---------------------------------------------------------------------------
// Savings account — approve / activate / reject
// ---------------------------------------------------------------------------

export interface SavingsAccountActionSelectors {
  /** The forms have one date input, with no name, id or connected label. */
  dateInput: string
  noteInput: string
  confirmButton: string
  /** Button of the Close form. */
  closeConfirmButton: string
  /**
   * Checkbox of the Close form that makes Fineract refuse the close
   * unless interest was posted on the closing date. Ticked by default.
   */
  closeInterestPostedCheckbox: string
  cancelButton: string
}

export const SAVINGS_ACCOUNT_ACTION_SELECTORS: SavingsAccountActionSelectors = {
  dateInput: 'main input[type="date"]',
  noteInput: 'main input[placeholder^="Optional note"]',
  confirmButton: 'Confirm',
  closeConfirmButton: 'Submit',
  closeInterestPostedCheckbox:
    'Check that interest is posted up to the closing date',
  cancelButton: 'Cancel',
}

// ---------------------------------------------------------------------------
// Savings account — deposit / withdrawal
// ---------------------------------------------------------------------------

export interface SavingsTransactionSelectors {
  transactionDateInput: string
  transactionAmountInput: string
  paymentTypeDropdown: string
  noteInput: string
  submitButton: string
}

export const SAVINGS_TRANSACTION_SELECTORS: SavingsTransactionSelectors = {
  // One date input, one number input, one select and one textarea on the
  // form. None of them has a name, an id or a connected label.
  transactionDateInput: 'main input[type="date"]',
  transactionAmountInput: 'main input[type="number"]',
  paymentTypeDropdown: 'main button[role="combobox"]',
  noteInput: 'main textarea',
  submitButton: 'Submit',
}

// ---------------------------------------------------------------------------
// Close client action form (consumed by future CloseClientPage in MXR-3.x)
// ---------------------------------------------------------------------------

export interface CloseClientSelectors {
  closureDateInput: string
  closureReasonSelect: string
  confirmButton: string
  cancelButton: string
}

export const CLOSE_CLIENT_SELECTORS: CloseClientSelectors = {
  closureDateInput: 'input[name="closureDate"]',
  closureReasonSelect: '[data-testid="closure-reason-select"]',
  confirmButton: 'button[type="submit"]',
  cancelButton: 'button[data-testid="cancel-button"]',
}

// ---------------------------------------------------------------------------
// Logout confirmation (MXWAR-186)
// ---------------------------------------------------------------------------

/**
 * Selector contract for the sign-out confirmation gate.
 *
 * The confirmation surface is a Radix `AlertDialog`, which already exposes
 * `role="alertdialog"` and names its two controls through their visible text.
 * The dialog and its buttons are therefore addressed by role, not by
 * `data-testid`. The buttons are only ever resolved *inside* the dialog
 * locator, so the affirmative control cannot match the navbar user menu's own
 * "Sign Out" entry.
 *
 * `sidebarLogoutButton` deliberately keeps its test id: the navbar user menu
 * renders its own "Sign Out" control, so a name-based lookup for the sidebar
 * trigger would be ambiguous.
 */
export interface LogoutSelectors {
  sidebarLogoutButton: string
  /** ARIA role of the confirmation surface (`AlertDialogContent`). */
  dialogRole: 'alertdialog'
  /** Accessible-name pattern for the navbar user-menu trigger (sr-only label). */
  navbarUserMenuButton: string
  /** Accessible-name pattern for the "Sign Out" entry in the navbar user menu. */
  navbarSignOutItem: string
  /** Accessible-name pattern for the affirmative button, scoped to the dialog. */
  confirmButtonName: string
  /** Accessible-name pattern for the dismiss button, scoped to the dialog. */
  cancelButtonName: string
}

export const LOGOUT_SELECTORS: LogoutSelectors = {
  sidebarLogoutButton: '[data-testid="sidebar-logout"]',
  dialogRole: 'alertdialog',
  navbarUserMenuButton: 'user menu',
  navbarSignOutItem: 'sign\\s*out',
  confirmButtonName: 'sign\\s*out',
  cancelButtonName: 'cancel',
}

// ---------------------------------------------------------------------------
// Accounting
// ---------------------------------------------------------------------------

/**
 * Journal entries of one transaction
 * (`/accounting/journal-entries/transactions/view/:transactionId`).
 *
 * The rows carry no marker for the side of a posting. A debit shows its
 * amount in the fifth column and a dash in the sixth; a credit the
 * other way round. So the side is read from where the dash is.
 */
export interface JournalEntryTransactionSelectors {
  /** The transaction id is the level-one heading of the page. */
  transactionIdHeadingLevel: 1
  /** Any posting row. */
  entryRow: string
  /** A posting on the debit side: no amount in the credit column. */
  debitRow: string
  /** A posting on the credit side: no amount in the debit column. */
  creditRow: string
}

export const JOURNAL_ENTRY_TRANSACTION_SELECTORS: JournalEntryTransactionSelectors =
  {
    transactionIdHeadingLevel: 1,
    entryRow: 'tbody tr[role="button"]',
    debitRow: 'tbody tr[role="button"]:has(td:nth-child(6):text-is("—"))',
    creditRow: 'tbody tr[role="button"]:has(td:nth-child(5):text-is("—"))',
  }

/** Chart of accounts (`/accounting/chart-of-accounts`). */
export interface ChartOfAccountsSelectors {
  /** Accessible name of the button that opens the create form. */
  addAccountButton: string
  /** Placeholder of the search box. */
  searchInput: string
  /** One account row of the table. */
  accountRow: string
}

export const CHART_OF_ACCOUNTS_SELECTORS: ChartOfAccountsSelectors = {
  addAccountButton: 'Add Account',
  searchInput: 'Search accounts...',
  accountRow: 'tbody tr',
}

/**
 * Create GL account form
 * (`/accounting/chart-of-accounts/gl-accounts/create`).
 *
 * The two dropdowns are found by their label. The text inputs have a
 * label that is not tied to the input, so they are found by placeholder.
 */
export interface CreateGlAccountSelectors {
  typeDropdown: string
  nameInput: string
  usageDropdown: string
  glCodeInput: string
  submitButton: string
}

export const CREATE_GL_ACCOUNT_SELECTORS: CreateGlAccountSelectors = {
  typeDropdown: 'Account Type *',
  nameInput: 'Enter account name',
  usageDropdown: 'Account Usage *',
  glCodeInput: 'Enter GL Code',
  submitButton: 'Submit',
}

// ---------------------------------------------------------------------------
// Organization — offices and employees
// ---------------------------------------------------------------------------

/**
 * The inputs of these two forms have a label that is not tied to the
 * input, and no name, id or placeholder. An input is found as the one
 * that sits next to its label.
 */
const inputNextToLabel = (label: string): string =>
  `main div:has(> label:text-is("${label}")) > input`

/** Manage offices (`/organization/offices`). */
export interface OfficesListSelectors {
  createOfficeButton: string
  searchInput: string
}

export const OFFICES_LIST_SELECTORS: OfficesListSelectors = {
  createOfficeButton: 'Create Office',
  searchInput: 'Search Offices...',
}

/** Create office form (`/organization/offices/create`). */
export interface CreateOfficeSelectors {
  nameInput: string
  /** Accessible name of the parent office select. */
  parentOfficeDropdown: string
  openedOnInput: string
  externalIdInput: string
  submitButton: string
}

export const CREATE_OFFICE_SELECTORS: CreateOfficeSelectors = {
  nameInput: inputNextToLabel('Office Name*'),
  parentOfficeDropdown: 'Parent Office*',
  openedOnInput: inputNextToLabel('Opened On*'),
  externalIdInput: inputNextToLabel('External ID*'),
  submitButton: 'Submit',
}

/** Manage employees (`/organization/employees`). */
export interface EmployeesListSelectors {
  createEmployeeButton: string
  filterInput: string
}

export const EMPLOYEES_LIST_SELECTORS: EmployeesListSelectors = {
  createEmployeeButton: 'Create Employee',
  filterInput: 'Search Employees...',
}

/** Create employee form (`/organization/employees/create`). */
export interface CreateEmployeeSelectors {
  /** Accessible name of the office select. */
  officeDropdown: string
  firstnameInput: string
  lastnameInput: string
  loanOfficerCheckbox: string
  mobileNumberInput: string
  /** Button that shows the joining date and opens the calendar. */
  joiningDateButton: string
  /** Accessible names of the two month buttons of the calendar. */
  calendarPreviousMonth: string
  calendarNextMonth: string
  /** The day cell of a date given as `yyyy-MM-dd`. */
  calendarDay: (isoDate: string) => string
  submitButton: string
}

export const CREATE_EMPLOYEE_SELECTORS: CreateEmployeeSelectors = {
  officeDropdown: 'Office*',
  firstnameInput: inputNextToLabel('First Name*'),
  lastnameInput: inputNextToLabel('Last Name*'),
  loanOfficerCheckbox:
    'main div:has(> label:text-is("Is Loan Officer")) > button[role="checkbox"]',
  mobileNumberInput: inputNextToLabel('Mobile Number for SMS'),
  joiningDateButton: 'main div:has(> label:text-is("Joining Date*")) > button',
  calendarPreviousMonth: 'Go to the Previous Month',
  calendarNextMonth: 'Go to the Next Month',
  calendarDay: isoDate => `td[data-day="${isoDate}"] button`,
  submitButton: 'Submit',
}

// ---------------------------------------------------------------------------
// Products — create loan product and create savings product
// ---------------------------------------------------------------------------

/** A number input found by the label it sits next to. */
const numberNextToLabel = (label: string): string =>
  `div:has(> label:text-is("${label}")) > input`

/** The same, inside the block of the form that has this heading. */
const numberInBlock = (block: string, label: string): string =>
  `div:has(> label:text-is("${block}")) ${numberNextToLabel(label)}`

/**
 * The step-by-step form both product forms are built on. Every step
 * stays in the page and only the open one can be used, so a field is
 * always looked up inside its step. A step is the block under the
 * header that ends with the step title, e.g. "LOAN PRODUCT : TERMS".
 * The steps are walked in order with Next; the last one has Submit.
 */
export interface MultiStepFormSelectors {
  step: (title: string) => string
  /** The part of a step that opens and closes, under its header. */
  stepBody: string
  nextButton: string
  submitButton: string
}

export const MULTI_STEP_FORM_SELECTORS: MultiStepFormSelectors = {
  step: title => `main div:has(> button:has-text(": ${title}"))`,
  stepBody: ':scope > div',
  nextButton: 'Next',
  submitButton: 'Submit',
}

/**
 * Create loan product, the step-by-step form
 * (`/products/loan-products/create/classic`).
 *
 * This form proposes no values, so the page object also picks the
 * first option of every required select. Selects are found by their
 * accessible name, number inputs by the label next to them.
 */
export interface CreateLoanProductSelectors {
  stepDetails: string
  stepCurrency: string
  stepSettings: string
  stepTerms: string
  stepCharges: string
  stepAccounting: string
  /** Placeholders of the two text inputs of the first step. */
  nameInput: string
  shortNameInput: string
  currencyDropdown: string
  decimalPlacesInput: string
  inMultiplesOfInput: string
  /** Required selects of the Settings step, in the order of the form. */
  settingsDropdowns: string[]
  principalInput: string
  numberOfRepaymentsInput: string
  interestRateInput: string
  interestFrequencyDropdown: string
  repaidEveryInput: string
  repaidEveryTypeDropdown: string
}

export const CREATE_LOAN_PRODUCT_SELECTORS: CreateLoanProductSelectors = {
  stepDetails: 'DETAILS',
  stepCurrency: 'CURRENCY',
  stepSettings: 'SETTINGS',
  stepTerms: 'TERMS',
  stepCharges: 'CHARGES',
  stepAccounting: 'ACCOUNTING',
  nameInput: 'Loan Product Name',
  shortNameInput: 'Short Name',
  currencyDropdown: 'Currency*',
  decimalPlacesInput: numberNextToLabel('Decimal Places*'),
  inMultiplesOfInput: numberNextToLabel('Currency in multiples of*'),
  settingsDropdowns: [
    'Amortization*',
    'Interest Method*',
    'Interest Calculation Period*',
    'Repayment Strategy*',
    'Days in Year*',
    'Days in Month*',
  ],
  principalInput: numberInBlock('Principal', 'Default*'),
  numberOfRepaymentsInput: numberInBlock('Number of Repayments', 'Default*'),
  interestRateInput: numberInBlock('Nominal Interest Rate', 'Default*'),
  interestFrequencyDropdown: 'Frequency*',
  repaidEveryInput: numberInBlock('Repaid Every', 'Frequency*'),
  repaidEveryTypeDropdown: 'Frequency Type*',
}

/**
 * Create savings product, the step-by-step form
 * (`/products/saving-products/create`). Same pattern as the loan
 * product form.
 */
export interface CreateSavingsProductSelectors {
  stepDetails: string
  stepCurrency: string
  stepTerms: string
  stepSettings: string
  stepCharges: string
  stepAccounting: string
  nameInput: string
  shortNameInput: string
  currencyDropdown: string
  decimalPlacesInput: string
  nominalAnnualInterestRateInput: string
  /** Required selects of the Terms step, in the order of the form. */
  termsDropdowns: string[]
}

export const CREATE_SAVINGS_PRODUCT_SELECTORS: CreateSavingsProductSelectors = {
  stepDetails: 'DETAILS',
  stepCurrency: 'CURRENCY',
  stepTerms: 'TERMS',
  stepSettings: 'SETTINGS',
  stepCharges: 'CHARGES',
  stepAccounting: 'ACCOUNTING',
  nameInput: 'Product Name',
  shortNameInput: 'Short Name',
  currencyDropdown: 'Currency*',
  decimalPlacesInput: numberNextToLabel('Decimal Places*'),
  nominalAnnualInterestRateInput: numberNextToLabel('Nominal Annual Interest*'),
  termsDropdowns: [
    'Interest Compounding Period*',
    'Interest Posting Period*',
    'Interest Calculated using*',
    'Days in Year*',
  ],
}
