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
  /**
   * The account number line of the header once the account has arrived.
   * Until then it reads "Account No:" followed by a dash, and the header
   * menu does not have the actions of the account yet.
   */
  loadedAccountNoText: RegExp
}

export const SAVINGS_ACCOUNT_VIEW_SELECTORS: SavingsAccountViewSelectors = {
  actionsButton: HEADER_ACTIONS_BUTTON,
  moreSubmenuTrigger: 'More',
  accountBalanceText: 'Current Balance',
  successSnackbar: STATUS_MESSAGE,
  tabRole: 'button',
  loadedAccountNoText: /Account No:\s*\w/,
}

// ---------------------------------------------------------------------------
// Savings account — approve / activate / reject
// ---------------------------------------------------------------------------

export interface SavingsAccountActionSelectors {
  /** The forms have one date input, with no name, id or connected label. */
  dateInput: string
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
// Close client action form
// ---------------------------------------------------------------------------

/**
 * The close form is a date, a reason select and Confirm / Cancel, like
 * the reject and withdraw forms. `CloseClientPage` reads this block.
 */
export const CLOSE_CLIENT_SELECTORS: ClientClosureActionSelectors = {
  dateLabel: 'Closed On Date',
  reasonLabel: 'Closure Reason',
  confirmButton: 'Confirm',
  cancelButton: 'Cancel',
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

// ---------------------------------------------------------------------------
// Savings account action forms: the Note field
// ---------------------------------------------------------------------------

/**
 * The Note field of a savings account action form. Only some of the
 * forms give it a placeholder (Undo Approval gives none) and the Close
 * form uses a textarea, so the field is found by the label above it.
 * The label is not connected to the field.
 */
export interface SavingsAccountNoteSelectors {
  noteInput: string
}

export const SAVINGS_ACCOUNT_NOTE_SELECTORS: SavingsAccountNoteSelectors = {
  noteInput: 'main div:has(> label:text-is("Note")) > :is(input, textarea)',
}

// ---------------------------------------------------------------------------
// Savings account: create
// ---------------------------------------------------------------------------

/**
 * Create savings account (`/clients/:id/savings-accounts/create`), a
 * form of two steps built on the step-by-step form above. Only the
 * Details step has fields: the Terms step shows the product defaults
 * as placeholders, and Submit is on it.
 */
export interface CreateSavingsAccountSelectors {
  stepDetails: string
  stepTerms: string
  /** Accessible name of the product select. */
  productDropdown: string
  /**
   * The only date input of the form, with no name, id or connected
   * label. It is in the page only after a product is chosen.
   */
  submittedOnDateInput: string
  /** Placeholder of the external id input. */
  externalIdInput: string
}

export const CREATE_SAVINGS_ACCOUNT_SELECTORS: CreateSavingsAccountSelectors = {
  stepDetails: 'DETAILS',
  stepTerms: 'TERMS',
  productDropdown: 'Product Name*',
  submittedOnDateInput: 'input[type="date"]',
  externalIdInput: 'External Id',
}

// ---------------------------------------------------------------------------
// Client page: new account applications and the savings accounts table
// ---------------------------------------------------------------------------

export interface ClientApplicationsSelectors {
  /** Entry of the header menu that opens the list of applications. */
  applicationsSubmenuTrigger: string
  newSavingsAccountMenuItem: string
  /** The table that follows the "Saving Accounts" heading. */
  savingsAccountsTable: string
}

export const CLIENT_APPLICATIONS_SELECTORS: ClientApplicationsSelectors = {
  applicationsSubmenuTrigger: 'Applications',
  newSavingsAccountMenuItem: 'New Savings Account',
  savingsAccountsTable:
    'xpath=//main//h2[normalize-space()="Saving Accounts"]/parent::div/following-sibling::div[1]//table',
}

// ---------------------------------------------------------------------------
// Client view: the Actions submenu and the Personal Data tab
// ---------------------------------------------------------------------------

export interface ClientViewDetailSelectors {
  /**
   * The status line once the client has arrived. Until then the page
   * shows "Status:" followed by a dash.
   */
  loadedStatusText: RegExp
  /** Menu entry that opens the submenu with Close and Transfer Clients. */
  actionsSubmenuTrigger: string
  personalDataTab: string
  /** A field the Personal Data tab shows for every client. */
  personalDataLoadedField: string
  /** The value under "Closed Date". Not there until the client is closed. */
  closedDateValue: string
}

export const CLIENT_VIEW_DETAIL_SELECTORS: ClientViewDetailSelectors = {
  loadedStatusText: /Status:\s*[A-Za-z]/,
  actionsSubmenuTrigger: 'Actions',
  personalDataTab: 'Personal Data',
  personalDataLoadedField: 'main dt:text-is("Display Name")',
  closedDateValue: 'main dt:text-is("Closed Date") + dd',
}

// ---------------------------------------------------------------------------
// Client create form: the message of a refused submit
// ---------------------------------------------------------------------------

/**
 * The form checks its fields when Submit is clicked and shows one
 * message above the buttons. A refusal of the backend is shown in the
 * same place.
 */
export interface CreateClientValidationSelectors {
  validationError: string
}

export const CREATE_CLIENT_VALIDATION_SELECTORS: CreateClientValidationSelectors =
  {
    validationError: 'main [role="alert"]',
  }

// ---------------------------------------------------------------------------
// Client - family members
// ---------------------------------------------------------------------------

/**
 * A control of the family member form, found by the label it sits under.
 * The labels are not tied to their controls. A required label ends with
 * an asterisk, and the form prints a second one after it, so the match
 * allows any number of them.
 */
const familyMemberField = (label: string, control: string): string =>
  `main form div:has(> label:text-matches("^${label}\\\\**$")) ${control}`

/**
 * Family members tab (`/clients/:id/family-members`) and its add and
 * edit form (`.../add`, `.../:memberId/edit`). The members are rows of a
 * table, each with an Edit and a Delete button.
 */
export interface FamilyMembersSelectors {
  addButton: string
  /** One member of the list. */
  memberRow: string
  editButton: string
  deleteButton: string
  firstNameInput: string
  middleNameInput: string
  lastNameInput: string
  qualificationInput: string
  ageInput: string
  relationshipDropdown: string
  genderDropdown: string
  professionDropdown: string
  maritalStatusDropdown: string
  dateOfBirthInput: string
  submitButton: string
  /** The request that brings the options of the four selects. */
  templateRequestPath: string
}

export const FAMILY_MEMBERS_SELECTORS: FamilyMembersSelectors = {
  addButton: 'Add',
  memberRow: 'main tbody tr',
  editButton: 'Edit',
  deleteButton: 'Delete',
  firstNameInput: familyMemberField('First Name', 'input'),
  middleNameInput: familyMemberField('Middle Name', 'input'),
  lastNameInput: familyMemberField('Last Name', 'input'),
  qualificationInput: familyMemberField('Qualification', 'input'),
  ageInput: familyMemberField('Age', 'input'),
  relationshipDropdown: familyMemberField(
    'Relationship',
    'button[role="combobox"]'
  ),
  genderDropdown: familyMemberField('Gender', 'button[role="combobox"]'),
  professionDropdown: familyMemberField(
    'Profession',
    'button[role="combobox"]'
  ),
  maritalStatusDropdown: familyMemberField(
    'Marital Status',
    'button[role="combobox"]'
  ),
  dateOfBirthInput: familyMemberField('Date Of Birth', 'input'),
  submitButton: 'Submit',
  templateRequestPath: '/familymembers/template',
}

// ---------------------------------------------------------------------------
// Client - identifiers
// ---------------------------------------------------------------------------

/**
 * Identities tab (`/clients/:id/identities`). Each identifier is a
 * block of its own, not a table row. Add opens a dialog whose fields
 * have connected labels; Delete asks in an alert dialog.
 */
export interface ClientIdentifiersSelectors {
  addButton: string
  /** One identifier of the list. */
  row: string
  /** "Delete Passport identifier": the name holds the document type. */
  deleteRowButton: RegExp
  /** Title of the add dialog. */
  addDialogTitle: string
  documentTypeDropdown: string
  statusDropdown: string
  documentKeyInput: string
  descriptionInput: string
  dialogSubmitButton: string
  confirmDialogRole: 'alertdialog'
  confirmDeleteButton: string
}

export const CLIENT_IDENTIFIERS_SELECTORS: ClientIdentifiersSelectors = {
  addButton: 'Add',
  row: 'main section',
  deleteRowButton: /^Delete .*identifier$/,
  addDialogTitle: 'Add Identifier',
  documentTypeDropdown: 'Document Type',
  statusDropdown: 'Status',
  documentKeyInput: 'Document Key',
  descriptionInput: 'Description',
  dialogSubmitButton: 'Submit',
  confirmDialogRole: 'alertdialog',
  confirmDeleteButton: 'Delete',
}

// ---------------------------------------------------------------------------
// Client - notes
// ---------------------------------------------------------------------------

/**
 * Notes tab (`/clients/:id/notes`). A note is added with the input on
 * top, edited in its own row and deleted after a browser confirm.
 */
export interface ClientNotesSelectors {
  /** Placeholder of the add input. */
  noteInput: string
  addButton: string
  /**
   * One note of the list. The rows have no role and no test id: a row is
   * the block that holds the note text on one side and its two buttons
   * (Edit and Delete, or Save and Cancel) on the other. The two buttons
   * tell a row from the tab itself, which has the Add button and, while
   * the list is empty or loading, a line of text.
   */
  noteItem: string
  editButton: string
  deleteButton: string
  /** Accessible name of the input a note is edited in. */
  editInput: string
  saveButton: string
}

export const CLIENT_NOTES_SELECTORS: ClientNotesSelectors = {
  noteInput: 'Write a note ....',
  addButton: '+ Add',
  noteItem: 'main div:has(> div > p):has(> div > button + button)',
  editButton: 'Edit',
  deleteButton: 'Delete',
  editInput: 'Edit',
  saveButton: 'Save',
}

// ---------------------------------------------------------------------------
// Client - charges
// ---------------------------------------------------------------------------

/**
 * Add client charge form (`/clients/:id/actions/add-charge`). The fields
 * have connected labels and are found by them. Charge calculation and
 * charge time type are disabled inputs that show the chosen charge.
 */
export interface AddChargeSelectors {
  chargeDropdown: string
  amountInput: string
  chargeCalculationTypeInput: string
  chargeTimeTypeInput: string
  dueDateInput: string
  /**
   * This form has no "due on month and day" and no "repeats every"
   * field: it shows the same four inputs for every charge. Both
   * selectors stand for any other input of the form, so a check that
   * they are hidden says that the form shows no field besides those
   * four. Nothing matches them today.
   */
  feeOnMonthDayInput: string
  feeIntervalInput: string
  submitButton: string
  cancelButton: string
}

/** An input of the add charge form that is not one of its four. */
const ADD_CHARGE_OTHER_INPUT =
  'main form input:not(#amount):not(#chargeCalculation):not(#chargeTimeType):not(#dueDate)'

export const ADD_CHARGE_SELECTORS: AddChargeSelectors = {
  chargeDropdown: 'Charge*',
  amountInput: 'Amount*',
  chargeCalculationTypeInput: 'Charge Calculation',
  chargeTimeTypeInput: 'Charge time type',
  dueDateInput: 'Due for collection on*',
  feeOnMonthDayInput: ADD_CHARGE_OTHER_INPUT,
  feeIntervalInput: ADD_CHARGE_OTHER_INPUT,
  submitButton: 'Submit',
  cancelButton: 'Cancel',
}

/** The "Upcoming Charges" table on the client page. */
export interface ClientChargesSelectors {
  /** A row of the table that follows the "Upcoming Charges" heading. */
  chargeRow: string
}

export const CLIENT_CHARGES_SELECTORS: ClientChargesSelectors = {
  chargeRow:
    'xpath=//main//h2[normalize-space()="Upcoming Charges"]/parent::div/following-sibling::div[1]//table/tbody/tr',
}

/**
 * One charge of a client (`/clients/:clientId/charges/:chargeId`). Waive
 * and Delete ask in an alert dialog whose confirm button has the name of
 * the button that opened it.
 */
export interface ChargeViewSelectors {
  payButton: string
  waiveButton: string
  deleteButton: string
  confirmDialogRole: 'alertdialog'
  /** Heading of the page shown for a path that has no route. */
  notFoundHeading: string
}

export const CHARGE_VIEW_SELECTORS: ChargeViewSelectors = {
  payButton: 'Pay',
  waiveButton: 'Waive Charge',
  deleteButton: 'Delete',
  confirmDialogRole: 'alertdialog',
  notFoundHeading: '404',
}

// ---------------------------------------------------------------------------
// Login - page layout
// ---------------------------------------------------------------------------

/**
 * The blocks of the login page. They have only utility classes and no
 * test id, so each block is found by what it holds: the hero panel by
 * its cover image, the login panel and the card by the logo, the footer
 * by its version lines.
 */
export interface LoginLayoutSelectors {
  /** The page: hero panel and login panel side by side. */
  wrapper: string
  /** Cover image and intro text. Shown from 1024px width up. */
  heroPanel: string
  /** The column with the settings bar, the card and the footer. */
  loginPanel: string
  /** Logo, tenant, form and resources. */
  loginCard: string
  logo: string
  form: string
  /** The row of the Resources, Community and Contribute menus. */
  resources: string
  footer: string
}

export const LOGIN_LAYOUT_SELECTORS: LoginLayoutSelectors = {
  wrapper: 'div:has(> div > img[alt="mainImg"])',
  heroPanel: 'div:has(> img[alt="mainImg"])',
  loginPanel: 'div:has(> div > img[alt="mifosLogo"])',
  loginCard: 'div:has(> img[alt="mifosLogo"])',
  logo: 'img[alt="mifosLogo"]',
  form: 'form:has(input[name="username"])',
  resources: 'div:has(> button:text-is("Resources"))',
  footer: 'div:has(> p:has-text("Fineract:"))',
}

// ---------------------------------------------------------------------------
// Group - create form
// ---------------------------------------------------------------------------

/** A text or date input of the create group form, by the label above it. */
const groupFormInput = (label: string): string =>
  `main form div:has(> label:text-is("${label}")) > input`

/**
 * Create group form (`/groups/create`). The two selects have a connected
 * label and are found by it. The inputs do not, so they are found by the
 * label they sit under. The form has no client member picker.
 */
export interface CreateGroupSelectors {
  nameInput: string
  /** Accessible name of the office select. */
  officeDropdown: string
  /** Accessible name of the staff select. */
  staffDropdown: string
  submittedOnDateInput: string
  /** The only checkbox of the form. Its label is not connected to it. */
  activeCheckbox: string
  /** Only in the page while Active is ticked. */
  activationDateInput: string
  externalIdInput: string
  submitButton: string
  cancelButton: string
}

export const CREATE_GROUP_SELECTORS: CreateGroupSelectors = {
  nameInput: groupFormInput('Name*'),
  officeDropdown: 'Office*',
  staffDropdown: 'Staff',
  submittedOnDateInput: groupFormInput('Submitted On*'),
  activeCheckbox: 'main form button[role="checkbox"]',
  activationDateInput: groupFormInput('Activation Date'),
  externalIdInput: groupFormInput('External Id'),
  submitButton: 'Submit',
  cancelButton: 'Cancel',
}

// ---------------------------------------------------------------------------
// Group - view / general tab
// ---------------------------------------------------------------------------

/**
 * Group page (`/groups/:id/general`). The status is a coloured dot, so
 * the menu tells Pending from Active: "Activate" is offered only for a
 * pending group.
 */
export interface GroupViewSelectors {
  actionsMenuButton: string
  /** Menu item, present only while the group is pending. */
  activateMenuItem: string
  manageMembersMenuItem: string
  editMenuItem: string
  groupNameHeading: string
  /** What the heading shows until the group is loaded. */
  headingWhileLoading: string
  /** The table that follows the "Client Members" heading. */
  clientMembersTable: string
  /** A member row. A group with no members has one row with a message. */
  clientMembersRow: string
}

export const GROUP_VIEW_SELECTORS: GroupViewSelectors = {
  actionsMenuButton: HEADER_ACTIONS_BUTTON,
  activateMenuItem: 'Activate',
  manageMembersMenuItem: 'Manage Members',
  editMenuItem: 'Edit',
  groupNameHeading: 'main h1',
  headingWhileLoading: 'Groups',
  clientMembersTable:
    'xpath=//main//h2[normalize-space()="Client Members"]/following-sibling::div[1]//table',
  clientMembersRow: 'tbody tr:not(:has(td[colspan]))',
}

// ---------------------------------------------------------------------------
// Group - manage members action
// ---------------------------------------------------------------------------

/**
 * Manage Members screen (`/groups/:id/actions/manage-members`). Each add
 * and each remove is sent to the server at once. Removing asks through a
 * browser confirm, not through a dialog of the app.
 */
export interface ManageGroupMembersSelectors {
  /** Placeholder of the client search box. */
  clientSearchInput: string
  /** The search results: plain buttons listed under the search box. */
  clientOption: string
  /** Accessible name of the icon button that adds the chosen client. */
  addClientButton: string
  /** A row of the list under the "Client Members" heading. */
  memberItem: string
  /** Accessible name of the icon button in a member row. */
  removeMemberButton: string
}

export const MANAGE_GROUP_MEMBERS_SELECTORS: ManageGroupMembersSelectors = {
  clientSearchInput: 'Type to search clients',
  clientOption: 'main div:has(> input) > div > button',
  addClientButton: 'Add client to group',
  memberItem:
    'xpath=//main//h3[normalize-space()="Client Members"]/parent::div/following-sibling::div[1]//li',
  removeMemberButton: 'Remove client from group',
}

// ---------------------------------------------------------------------------
// System - audit trails
// ---------------------------------------------------------------------------

export interface AuditTrailsSelectors {
  heading: string
  /** Labels of the filter dropdowns. */
  userDropdown: string
  entityDropdown: string
  resourceIdInput: string
  fromDateInput: string
  toDateInput: string
  searchButton: string
  nextPageButton: string
  /** A row of the table that is an audit entry, not a message. */
  entryRow: string
  /** "27 entries, Page 2 of 3". */
  pagerText: RegExp
  loadingText: string
  dateRangeError: string
  loadError: string
}

export const AUDIT_TRAILS_SELECTORS: AuditTrailsSelectors = {
  heading: 'Audit Trails',
  userDropdown: 'User',
  entityDropdown: 'Entity',
  resourceIdInput: 'Resource ID',
  fromDateInput: 'From Date',
  toDateInput: 'To Date',
  searchButton: 'Search',
  nextPageButton: 'Next',
  // The "Loading..." and "No audit entries" rows have one cell.
  entryRow: 'main tbody tr:has(td:nth-child(2))',
  pagerText: /\d+ entries \u2022 Page \d+ of \d+/,
  loadingText: 'Loading...',
  dateRangeError: 'From Date must be on or before To Date.',
  loadError: 'Failed to load audit trails.',
}

/** The fields of an audit entry, by the name the page object uses. */
export type AuditTrailEntryField =
  | 'id'
  | 'action'
  | 'entity'
  | 'resourceId'
  | 'status'
  | 'madeBy'
  | 'madeOn'
  | 'checker'
  | 'checkedOn'

/** System > Audit Trails > one entry (`/system/audit-trails/:id`). */
export interface AuditTrailEntrySelectors {
  /** Level-one heading: "Audit 12". */
  heading: (id: number) => string
  backButton: string
  /** A label with its value in the list of fields. */
  fieldRow: string
  /** The value inside a field row. */
  fieldValue: string
  /** Label of each field. */
  fieldLabels: Record<AuditTrailEntryField, string>
  /** The box that shows the stored command. */
  commandSection: string
  /** The view of the command as the stored text. The other is a tree. */
  commandRawMode: string
  /** A bold element, which markup in a stored value would draw. */
  boldMarkup: string
  loadingText: string
}

export const AUDIT_TRAIL_ENTRY_SELECTORS: AuditTrailEntrySelectors = {
  heading: id => `Audit ${id}`,
  backButton: 'Back',
  fieldRow: 'main dl > div',
  fieldValue: 'dd',
  fieldLabels: {
    id: 'ID',
    action: 'Action',
    entity: 'Entity',
    resourceId: 'Resource ID',
    status: 'Status',
    madeBy: 'Made By',
    madeOn: 'Made On',
    checker: 'Checker',
    checkedOn: 'Checked On',
  },
  commandSection: 'main div:has(> h2)',
  commandRawMode: 'Raw',
  boldMarkup: 'b, strong',
  loadingText: 'Loading...',
}

// ---------------------------------------------------------------------------
// Documents tab (loan, client, savings)
// ---------------------------------------------------------------------------

export interface EntityDocumentsSelectors {
  heading: string
  addButton: string
  nameInput: string
  fileInput: string
  uploadButton: string
  previewButton: string
  downloadButton: string
  deleteButton: string
  /** The viewer of a PDF in the preview dialog. */
  previewPdf: string
  previewCloseButton: string
  loadingText: string
  /** Text of the browser confirm that Delete opens. */
  confirmDeleteMessage: string
  /** A row of the table that is a document, not a message. */
  documentRow: string
}

export const ENTITY_DOCUMENTS_SELECTORS: EntityDocumentsSelectors = {
  heading: 'Documents',
  addButton: 'Add',
  nameInput: 'Name',
  fileInput: 'File',
  uploadButton: 'Upload',
  previewButton: 'Preview',
  downloadButton: 'Download',
  deleteButton: 'Delete',
  previewPdf: 'embed[type="application/pdf"]',
  // The dialog also has an "x" button with the same name.
  previewCloseButton: '[data-slot="dialog-footer"] button:has-text("Close")',
  loadingText: 'Loading...',
  confirmDeleteMessage: 'Delete this document?',
  documentRow: 'main tbody tr:has(td:nth-child(2))',
}

// ---------------------------------------------------------------------------
// Loans list
// ---------------------------------------------------------------------------

export interface LoansListSelectors {
  searchInput: string
  /** A row of the table that is a loan, not the "No results" message. */
  loanRow: string
  /** "96 loans" next to the search box. */
  countText: RegExp
  loadingText: string
  /** The same text with the language set to es-ES. */
  loadingTextSpanish: string
  loadingMoreText: string
  loadError: string
  partialLoadText: string
  datatableColumnsFailedText: string
  retryButton: string
  exportButton: string
  noResultsText: string
  /** "Showing 10 of 96 items, Page 1 of 10". */
  pageInfoText: RegExp
  itemsPerPageDropdown: string
  nextPageButton: string
  officeDropdown: string
  productDropdown: string
  showClosedSwitch: string
  /** localStorage key of the columns the list shows. */
  columnsStorageKey: string
  /** Header of the column with the account number. */
  loanAccountColumn: string
  /** The element that carries the theme class and the language. */
  documentRoot: string
  /** Class of the document root in the dark theme. */
  darkThemeClass: RegExp
}

export const LOANS_LIST_SELECTORS: LoansListSelectors = {
  searchInput: 'Search by account number, borrower, or product',
  loanRow: 'main tbody tr:has(td:nth-child(2))',
  countText: /^[\d,.]+ loans?$/,
  loadingText: 'Loading...',
  loadingTextSpanish: 'Cargando...',
  loadingMoreText: 'Loading more loans\u2026',
  loadError: 'Failed to load loans. Please try again.',
  partialLoadText:
    'Some loans could not be loaded, so this list may be incomplete.',
  datatableColumnsFailedText: 'Some data table columns could not be loaded.',
  retryButton: 'Retry',
  exportButton: 'Export',
  noResultsText: 'No results found.',
  pageInfoText: /Showing \d+ of [\d,.]+ items \u2022 Page \d+ of \d+/,
  itemsPerPageDropdown: 'Items per page',
  nextPageButton: 'Next',
  officeDropdown: 'Office',
  productDropdown: 'Loan Product',
  showClosedSwitch: 'Show Closed Accounts',
  columnsStorageKey: 'mifosXLoansListColumns',
  loanAccountColumn: 'Loan Account',
  documentRoot: 'html',
  darkThemeClass: /\bdark\b/,
}

// ---------------------------------------------------------------------------
// Clients list - status filter
// ---------------------------------------------------------------------------

export interface ClientsListStatusSelectors {
  filtersButton: string
  /** Name of the "Pending review" button, which ends with its count. */
  pendingStatusButton: RegExp
  /** "42694 clients" above the table. */
  countText: RegExp
  /** A row of the table that is a client. */
  clientRow: string
}

export const CLIENTS_LIST_STATUS_SELECTORS: ClientsListStatusSelectors = {
  filtersButton: 'Filters',
  pendingStatusButton: /^Pending review/,
  countText: /^\d+ clients?$/,
  clientRow: 'main tbody tr:has(td:nth-child(2))',
}

// ---------------------------------------------------------------------------
// Client - address tab
// ---------------------------------------------------------------------------

export interface ClientAddressTabSelectors {
  heading: string
  addButton: string
  /** Name of the active switch of an address, from its type. */
  activeSwitch: (addressType: string) => string
  editButton: (addressType: string) => string
  statusActiveText: string
  statusInactiveText: string
  loadFailedText: string
  /** The message under the heading when the active switch was refused. */
  toggleError: string
  /** Shown when the address types and fields could not be read. */
  settingsFailedText: string
  /** Reads the address types and fields again. */
  settingsRetryButton: string
  addDialogName: string
  /** The save button of the Add dialog. */
  dialogSubmitButton: string
  /** Shown under the type dropdown when no address type is set up. */
  noAddressTypesText: string
  /** The message of the Add dialog when no type is chosen. */
  missingTypeError: string
}

export const CLIENT_ADDRESS_TAB_SELECTORS: ClientAddressTabSelectors = {
  heading: 'Client Address Details',
  addButton: 'Add',
  activeSwitch: addressType => `${addressType} address active`,
  editButton: addressType => `Edit ${addressType} address`,
  statusActiveText: 'Active',
  statusInactiveText: 'Inactive',
  loadFailedText: 'Could not load the addresses for this client.',
  toggleError: 'main p[role="alert"]',
  settingsFailedText:
    'Could not load the address types and fields, so addresses cannot be added or edited.',
  settingsRetryButton: 'Retry',
  addDialogName: 'Add Client Address',
  dialogSubmitButton: 'Submit',
  noAddressTypesText:
    'No address types are set up. Add values to the ADDRESS_TYPE code first.',
  missingTypeError: 'Please fill in: Address Type.',
}

// ---------------------------------------------------------------------------
// Checker Inbox and Tasks
// ---------------------------------------------------------------------------

/** The tabs of Checker Inbox and Tasks, by the name the page objects use. */
export type CheckerTasksTab =
  | 'checkerInbox'
  | 'clientApproval'
  | 'loanApproval'
  | 'loanDisbursal'
  | 'rescheduleLoan'

/** The tab bar above every Checker Inbox and Tasks page. */
export interface CheckerTasksTabsSelectors {
  /** Level-one heading of the page. */
  heading: string
  /** Name of each tab link. */
  tabs: Record<CheckerTasksTab, string>
}

export const CHECKER_TASKS_TABS_SELECTORS: CheckerTasksTabsSelectors = {
  heading: 'Checker Inbox and Tasks',
  tabs: {
    checkerInbox: 'Checker Inbox',
    clientApproval: 'Client Approval',
    loanApproval: 'Loan Approval',
    loanDisbursal: 'Loan Disbursal',
    rescheduleLoan: 'Reschedule Loan',
  },
}

/** What a checker can do with the selected entries. */
export type CheckerDecision = 'approve' | 'reject' | 'delete'

/**
 * Checker Inbox tab (`/checker-inbox-and-tasks/checker-inbox`).
 *
 * The filters have connected labels and every checkbox has a name, so
 * they are found by those. The line that counts the selection and the
 * error line have no role, so they are found by CSS.
 */
export interface CheckerInboxSelectors {
  makerDropdown: string
  actionDropdown: string
  entityDropdown: string
  resourceIdInput: string
  fromDateInput: string
  toDateInput: string
  searchButton: string
  resetButton: string
  /** Buttons above the table, and the confirm button of the dialog. */
  decisionButtons: Record<CheckerDecision, string>
  /** The confirm button of the dialog while the requests are running. */
  decisionInProgressButtons: Record<CheckerDecision, string>
  selectAllCheckbox: string
  /** Name of the checkbox of one entry. */
  entryCheckbox: (id: number) => string
  /** Name of the checkbox of any entry. */
  anyEntryCheckbox: RegExp
  /** The line that says how many entries are selected. */
  selectionSummary: string
  /** Shown when a search or a load failed. */
  errorMessage: string
  /** The outcome of the last approve, reject or delete. */
  resultRole: 'status'
  confirmDialogRole: 'alertdialog'
  cancelButton: string
}

export const CHECKER_INBOX_SELECTORS: CheckerInboxSelectors = {
  makerDropdown: 'Maker',
  actionDropdown: 'Action',
  entityDropdown: 'Entity',
  resourceIdInput: 'Resource ID',
  fromDateInput: 'From Date',
  toDateInput: 'To Date',
  searchButton: 'Search',
  resetButton: 'Reset',
  decisionButtons: {
    approve: 'Approve',
    reject: 'Reject',
    delete: 'Delete',
  },
  decisionInProgressButtons: {
    approve: 'Approving...',
    reject: 'Rejecting...',
    delete: 'Deleting...',
  },
  selectAllCheckbox: 'Select all entries',
  entryCheckbox: id => `Select entry ${id}`,
  anyEntryCheckbox: /^Select entry \d+$/,
  selectionSummary: 'p[aria-live="polite"]',
  errorMessage: 'div.border-red-300',
  resultRole: 'status',
  confirmDialogRole: 'alertdialog',
  cancelButton: 'Cancel',
}

/**
 * Client Approval and Loan Approval tabs. Both are a name filter, one
 * Approve button and one table per office. The checkboxes have no name,
 * so a row is found by its account number.
 */
export interface ApprovalTabSelectors {
  /** Placeholder of the name filter. */
  nameFilter: string
  approveButton: string
  /** The confirm button of the dialog while the batch is running. */
  approveInProgressButton: string
  /** One row of a pending client or loan. */
  row: string
  /** Heading above the table of one office. */
  officeHeadingLevel: 3
  /** Shown when nothing is pending. */
  emptyMessage: string
  /** Shown after a batch that Fineract accepted. */
  successRole: 'status'
  /** Shown when the list did not load or the batch failed. */
  errorRole: 'alert'
  retryButton: string
  confirmDialogRole: 'alertdialog'
  cancelButton: string
}

export const CLIENT_APPROVAL_SELECTORS: ApprovalTabSelectors = {
  nameFilter: 'Filter by name',
  approveButton: 'Approve',
  approveInProgressButton: 'Loading...',
  row: 'tbody tr',
  officeHeadingLevel: 3,
  emptyMessage: 'No pending clients for approval.',
  successRole: 'status',
  errorRole: 'alert',
  retryButton: 'Try again',
  confirmDialogRole: 'alertdialog',
  cancelButton: 'Cancel',
}

export const LOAN_APPROVAL_SELECTORS: ApprovalTabSelectors = {
  nameFilter: 'Filter by client name',
  approveButton: 'Approve',
  approveInProgressButton: 'Loading...',
  row: 'tbody tr',
  officeHeadingLevel: 3,
  emptyMessage: 'No pending loans for approval.',
  successRole: 'status',
  errorRole: 'alert',
  retryButton: 'Try again',
  confirmDialogRole: 'alertdialog',
  cancelButton: 'Cancel',
}

// ---------------------------------------------------------------------------
// Copilot
// ---------------------------------------------------------------------------

/** Where the Copilot panel sits. The value is its `data-mode`. */
export type CopilotDisplayMode = 'floating' | 'docked' | 'fullscreen'

/**
 * The Copilot: its button in the corner of every signed-in page and the
 * panel it opens. Every control has a name, so they are found by role.
 */
export interface CopilotSelectors {
  /** Name of the corner button while the panel is closed. */
  launcherButton: string
  /** Name of the panel, a non-modal dialog. */
  panelName: string
  /** Attribute of the panel that holds the display mode. */
  displayModeAttribute: string
  displayOptionsButton: string
  /** Menu item of each display mode. */
  displayModeOptions: Record<CopilotDisplayMode, string>
  messageInput: string
  /** The questions and answers. */
  conversationRole: 'log'
  /** Shown above the input when a message was not sent. */
  refusalRole: 'alert'
  copyButton: string
  /** Name of the copy button for two seconds after a copy. */
  copiedButton: string
  askAgainButton: string
  /** "2 of 2" under a question that was answered more than once. */
  answerPage: (current: number, total: number) => string
  /** Words of an answer that its Markdown marks as bold. */
  answerEmphasis: string
}

export const COPILOT_SELECTORS: CopilotSelectors = {
  launcherButton: 'Open Mifos X Copilot',
  panelName: 'Mifos X Copilot',
  displayModeAttribute: 'data-mode',
  displayOptionsButton: 'Display options',
  displayModeOptions: {
    floating: 'Floating',
    docked: 'Docked to the side',
    fullscreen: 'Full screen',
  },
  messageInput: 'Message to Mifos X Copilot',
  conversationRole: 'log',
  refusalRole: 'alert',
  copyButton: 'Copy answer',
  copiedButton: 'Copied',
  askAgainButton: 'Ask again',
  answerPage: (current, total) => `${current} of ${total}`,
  answerEmphasis: '[data-streamdown="strong"]',
}
