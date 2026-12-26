/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

// Test data for trying the Copilot against a real gateway.
//
// The public sandbox is wiped from time to time, and the Copilot needs
// records to talk about. This creates one loan product and three clients
// named "<first> Copilot Test", each with one loan: waiting for approval,
// approved but not disbursed, and active with one repayment. Run it again
// at any time: it reuses what it finds.
//
//   node scripts/copilot-sandbox-seed.mjs
//
// It writes only to https://sandbox.mifos.community unless
// COPILOT_SEED_URL names another server AND COPILOT_SEED_ALLOW=1 is set, so
// a real institution is never filled with test data by mistake.

const SANDBOX = 'https://sandbox.mifos.community'
const target = (process.env.COPILOT_SEED_URL ?? SANDBOX).replace(/\/+$/, '')
if (target !== SANDBOX && process.env.COPILOT_SEED_ALLOW !== '1') {
  console.error(
    `Refusing to seed ${target}: set COPILOT_SEED_ALLOW=1 if it is a test server.`
  )
  process.exit(1)
}

const BASE = `${target}/fineract-provider/api/v1`
const USER = process.env.COPILOT_SEED_USER ?? 'mifos'
const PASSWORD = process.env.COPILOT_SEED_PASSWORD ?? 'password'
const TENANT = process.env.COPILOT_SEED_TENANT ?? 'default'
const AUTH = Buffer.from(`${USER}:${PASSWORD}`).toString('base64')
// The sandbox runs on UTC. A local date can already be its tomorrow, which
// Fineract refuses as a date in the future.
const TODAY = new Date().toLocaleDateString('en-GB', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: process.env.COPILOT_SEED_TZ ?? 'UTC',
})
const DATE = { locale: 'en', dateFormat: 'dd MMMM yyyy' }
const PRODUCT = 'Copilot Test Loan'

async function call(method, path, body) {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: `Basic ${AUTH}`,
      'Fineract-Platform-TenantId': TENANT,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) {
    console.error(`${method} ${path} failed: ${response.status}`)
    console.error(text.slice(0, 800))
    process.exit(1)
  }
  return text ? JSON.parse(text) : {}
}

async function productId() {
  const products = await call('GET', '/loanproducts')
  const existing = products.find(product => product.name === PRODUCT)
  if (existing) return existing.id
  const created = await call('POST', '/loanproducts', {
    name: PRODUCT,
    shortName: 'CTL1',
    currencyCode: 'USD',
    digitsAfterDecimal: 2,
    inMultiplesOf: 0,
    principal: 1000,
    minPrincipal: 100,
    maxPrincipal: 10000,
    numberOfRepayments: 6,
    repaymentEvery: 1,
    repaymentFrequencyType: 2,
    interestRatePerPeriod: 1.5,
    interestRateFrequencyType: 2,
    amortizationType: 1,
    interestType: 0,
    interestCalculationPeriodType: 1,
    transactionProcessingStrategyCode: 'mifos-standard-strategy',
    loanScheduleType: 'CUMULATIVE',
    accountingRule: 1,
    daysInYearType: 1,
    daysInMonthType: 1,
    isInterestRecalculationEnabled: false,
    locale: 'en',
  })
  return created.resourceId
}

async function clientId(first) {
  const name = `${first} Copilot Test`
  const found = await call(
    'GET',
    `/clients?displayName=${encodeURIComponent(name)}`
  )
  const existing = (found.pageItems ?? []).find(c => c.displayName === name)
  if (existing) return [existing.id, false]
  const created = await call('POST', '/clients', {
    officeId: 1,
    legalFormId: 1,
    firstname: first,
    lastname: 'Copilot Test',
    active: true,
    activationDate: TODAY,
    ...DATE,
  })
  return [created.clientId, true]
}

async function loanFor(client, product, principal) {
  const accounts = await call('GET', `/clients/${client}/accounts`)
  const loans = accounts.loanAccounts ?? []
  const existing = loans.find(loan => loan.productId === product)
  if (existing) return existing.id
  const created = await call('POST', '/loans', {
    clientId: client,
    productId: product,
    principal,
    loanTermFrequency: 6,
    loanTermFrequencyType: 2,
    numberOfRepayments: 6,
    repaymentEvery: 1,
    repaymentFrequencyType: 2,
    interestRatePerPeriod: 1.5,
    amortizationType: 1,
    interestType: 0,
    interestCalculationPeriodType: 1,
    transactionProcessingStrategyCode: 'mifos-standard-strategy',
    expectedDisbursementDate: TODAY,
    submittedOnDate: TODAY,
    loanType: 'individual',
    ...DATE,
  })
  return created.loanId
}

const product = await productId()
console.log(`product ${product}: ${PRODUCT}`)
const plan = [
  ['Asha', 1500, 'pending'],
  ['Ravi', 2000, 'approved'],
  ['Meera', 2500, 'active'],
]
for (const [first, principal, state] of plan) {
  const [client, newClient] = await clientId(first)
  const loan = await loanFor(client, product, principal)
  const loanPath = `/loans/${loan}`
  let snapshot = await call('GET', loanPath)
  if (snapshot.status.pendingApproval && state !== 'pending') {
    await call('POST', `${loanPath}?command=approve`, {
      approvedOnDate: TODAY,
      ...DATE,
    })
    snapshot = await call('GET', loanPath)
  }
  if (snapshot.status.waitingForDisbursal && state === 'active') {
    await call('POST', `${loanPath}?command=disburse`, {
      actualDisbursementDate: TODAY,
      ...DATE,
    })
    snapshot = await call('GET', loanPath)
  }
  const expectedStatus = {
    pending: 'pendingApproval',
    approved: 'waitingForDisbursal',
    active: 'active',
  }[state]
  if (!snapshot.status[expectedStatus]) {
    throw new Error(
      `Seed loan ${loan} is ${snapshot.status.value}, expected ${state}.`
    )
  }
  if (state === 'active') {
    const { transactions = [] } = await call(
      'GET',
      `${loanPath}?associations=transactions`
    )
    // Look across dates so a rerun on another day does not add a duplicate.
    if (
      !transactions.some(
        tx => tx.type?.repayment && !tx.manuallyReversed && tx.amount === 300
      )
    ) {
      await call('POST', `${loanPath}/transactions?command=repayment`, {
        transactionDate: TODAY,
        transactionAmount: 300,
        ...DATE,
      })
    }
  }
  console.log(
    `client ${client} ${first} Copilot Test${newClient ? ' (new)' : ''}: loan ${loan}, ${snapshot.status.value}`
  )
  if (state === 'pending') {
    console.log(`COPILOT_CLIENT_ID=${client} COPILOT_PENDING_LOAN_ID=${loan}`)
  }
}
