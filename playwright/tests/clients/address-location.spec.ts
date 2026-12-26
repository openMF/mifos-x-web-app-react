/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Page, test } from '@playwright/test'
import {
  mockFineract,
  seedMockedSession,
  type MockedFineract,
} from '../../fixtures/mocked-session'
import { ClientAddressTabPage } from '../../pages/clients/client-address-tab.page'

/**
 * React version of `clients/address-location.spec.ts` in openMF/web-app.
 * The subject of that spec is the latitude and longitude of an address
 * and its map. The address tab of this app has neither: it lists the
 * addresses with an active switch and an Edit button. What is here is
 * the part that does not need coordinates. The address, the client and
 * the field configuration are the ones of the web-app spec. Every
 * Fineract call is mocked.
 *
 * Reduced tests (web-app title, then what is not here):
 * - "reconciles activation without changing saved coordinates or address
 *   details" is "reconciles activation without changing address
 *   details". No coordinates, and the street is not shown.
 * - "does not expose address data after a denied or missing read
 *   (403/404)": the Angular app removes the tab; this app keeps it and
 *   shows that the addresses could not be loaded.
 * - "handles a missing address template without opening an empty form"
 *   is "handles a missing address template without saving an empty
 *   form". The Angular app disables Add for an empty template. This app
 *   disables Add only while the template cannot be read; with an empty
 *   template the form opens, says that no address types are set up and
 *   saves nothing.
 *
 * Left out:
 * - "responsive address and dialog at 390/768/1280/1920px" (4 tests):
 *   no map and no coordinate fields.
 * - "adds, re-reads, reloads and edits saved coordinates with an
 *   accurate live map": no coordinate fields, no map, no street field.
 * - "validates numeric input, ranges, zero and partial optional pairs":
 *   no coordinate fields.
 * - "honors location configuration ..." (4 tests): no coordinate fields
 *   and no enableClientAddressLocation setting.
 * - "keeps ordinary addresses readable for missing or invalid
 *   coordinates ..." (4 tests): no map, so no notice that it is
 *   unavailable; the coordinates are not read at all.
 * - "retains textual coordinates on tile failure and renders safely
 *   across repeated opens": no map tiles.
 * - "retains backend coordinates when cleared fields are omitted by the
 *   existing API": no coordinate fields.
 * - "shows saved location to read-only users without address write
 *   controls": not part of this port.
 * - "does not display unconfirmed coordinates after persistence failure
 *   ..." (3 tests): no coordinate fields.
 * - "preserves wizard coordinates through navigation, preview, final
 *   creation payload and mocked reload": the create client form has no
 *   address step.
 */

const CLIENT_ID = 7
const ADDRESS_TYPE = 'Home'
const ADDRESSES = `/client/${CLIENT_ID}/addresses`

interface AddressWrite {
  method: string
  payload: Record<string, unknown>
}

interface Contracts {
  api: MockedFineract
  writes: AddressWrite[]
  /** How often the list of addresses was read. */
  readonly addressReads: number
}

/** What the mocked API refuses. A test can change it after the page opened. */
interface ContractOptions {
  /** Status of every address write. */
  writeFailure?: number
  /** Status of every read of the address list. */
  readFailure?: number
  /** `failed`: the template read is a 404. `empty`: it has no options. */
  template?: 'failed' | 'empty'
}

/** A refusal as Fineract sends it, with its error code. */
const refusal = (status: number) => ({
  httpStatusCode: String(status),
  userMessageGlobalisationCode:
    status === 403
      ? 'error.msg.not.authorized'
      : 'error.msg.resource.not.found',
  defaultUserMessage: 'Synthetic address rejected',
  errors: [{ defaultUserMessage: 'Synthetic address rejected' }],
})

/** Synthetic API contracts only. No request reaches a real tenant. */
async function installContracts(
  page: Page,
  options: ContractOptions = {}
): Promise<Contracts> {
  let addresses: Record<string, unknown>[] = [
    {
      addressId: 11,
      addressTypeId: 1,
      addressType: ADDRESS_TYPE,
      street: 'Synthetic Street',
      addressLine1: 'Synthetic building',
      addressLine2: 'Unit 4',
      addressLine3: 'Block A',
      townVillage: 'Synthetic locality',
      city: 'Synthetic City',
      countyDistrict: 'Synthetic district',
      postalCode: '110001',
      stateProvinceId: 2,
      countryId: 3,
      isActive: true,
      createdBy: 'fixture',
      latitude: '28.6139',
      longitude: '77.2090',
    },
  ]
  const writes: AddressWrite[] = []
  let addressReads = 0

  await seedMockedSession(page, {
    username: 'Synthetic reviewer',
    officeName: 'Synthetic office',
  })
  const api = await mockFineract(page, [
    {
      path: ADDRESSES,
      answer: () => {
        addressReads++
        return options.readFailure
          ? { status: options.readFailure, json: refusal(options.readFailure) }
          : { json: addresses }
      },
    },
    {
      method: 'PUT',
      path: ADDRESSES,
      answer: request => {
        const payload = request.postDataJSON() as Record<string, unknown>
        writes.push({ method: 'PUT', payload })
        if (options.writeFailure) {
          return {
            status: options.writeFailure,
            json: refusal(options.writeFailure),
          }
        }
        addresses = addresses.map(address =>
          address.addressId === payload.addressId
            ? { ...address, ...payload }
            : address
        )
        return { json: { resourceId: 11 } }
      },
    },
    {
      path: `/clients/${CLIENT_ID}`,
      answer: {
        json: {
          id: CLIENT_ID,
          displayName: 'Synthetic Customer',
          accountNo: 'C000007',
          officeId: 1,
          officeName: 'Synthetic office',
          groups: [],
          active: true,
          status: { id: 300, value: 'Active' },
          legalForm: { id: 1 },
          timeline: { activatedOnDate: [2026, 11, 24] },
        },
      },
    },
    {
      path: '/client/addresses/template',
      answer: () => {
        if (options.template === 'failed') {
          return { status: 404, json: refusal(404) }
        }
        // The web-app spec sends null here. The app reads an object
        // without options the same way.
        if (options.template === 'empty') return { json: {} }
        return {
          json: {
            addressTypeIdOptions: [{ id: 1, name: ADDRESS_TYPE }],
            stateProvinceIdOptions: [{ id: 2, name: 'Synthetic state' }],
            countryIdOptions: [{ id: 3, name: 'Synthetic country' }],
          },
        }
      },
    },
    {
      path: '/fieldconfiguration/ADDRESS',
      answer: {
        json: [
          'addressType',
          'street',
          'addressLine1',
          'addressLine2',
          'addressLine3',
          'townVillage',
          'city',
          'countyDistrict',
          'postalCode',
          'stateProvinceId',
          'countryId',
          'isActive',
          'latitude',
          'longitude',
        ].map(field => ({ field, isEnabled: true })),
      },
    },
    // The client page asks which data tables are registered for clients.
    { path: '/datatables', answer: { json: [] } },
  ])
  return {
    api,
    writes,
    get addressReads() {
      return addressReads
    },
  }
}

async function openAddress(page: Page): Promise<ClientAddressTabPage> {
  const address = new ClientAddressTabPage(page, CLIENT_ID)
  await address.navigate()
  await expect(address.addressLine('Synthetic building')).toBeVisible({
    timeout: 15000,
  })
  return address
}

for (const readFailure of [403, 404]) {
  test(`does not expose address data after a denied or missing read (${readFailure})`, async ({
    page,
  }) => {
    // The first read is refused: a message, and no row to act on.
    const options: ContractOptions = { readFailure }
    const contracts = await installContracts(page, options)
    const address = new ClientAddressTabPage(page, CLIENT_ID)
    await address.navigate()
    await expect.poll(() => contracts.addressReads).toBeGreaterThan(0)
    await expect(address.loadFailed).toBeVisible()
    await expect(address.activeSwitches).toHaveCount(0)
    expect(contracts.writes).toHaveLength(0)

    // The address is on screen, then the read after a change is refused:
    // what was shown must go.
    options.readFailure = undefined
    await page.reload()
    await address.waitForLoad()
    await expect(address.addressLine('Synthetic building')).toBeVisible()
    await expect(address.addressLine('Synthetic City')).toBeVisible()
    options.readFailure = readFailure
    await address.activeSwitch(ADDRESS_TYPE).click()
    await expect(address.loadFailed).toBeVisible()
    await expect(address.addressLine('Synthetic building')).toHaveCount(0)
    await expect(address.addressLine('Synthetic City')).toHaveCount(0)
    await expect(address.activeSwitches).toHaveCount(0)
    expect(contracts.writes).toHaveLength(1)
    expect(contracts.api.unmatched).toEqual([])
  })
}

test('reconciles activation without changing address details', async ({
  page,
}) => {
  const contracts = await installContracts(page)
  const address = await openAddress(page)
  const toggle = address.activeSwitch(ADDRESS_TYPE)
  await expect(toggle).toBeChecked()
  await expect(address.inactiveStatus).toBeHidden()

  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await expect(address.inactiveStatus).toBeVisible()
  expect(contracts.writes[0].payload).toEqual({
    addressId: 11,
    isActive: false,
  })
  await expect(
    address.addressLine('Synthetic building, Unit 4, Block A')
  ).toBeVisible()
  await expect(
    address.addressLine(
      'Synthetic locality, Synthetic City, Synthetic district, 110001'
    )
  ).toBeVisible()

  await toggle.click()
  await expect(toggle).toBeChecked()
  expect(contracts.writes[1].payload).toEqual({
    addressId: 11,
    isActive: true,
  })
  expect(contracts.writes).toHaveLength(2)
  expect(contracts.api.unmatched).toEqual([])
})

test('retains the saved activation state when its update is denied', async ({
  page,
}) => {
  const contracts = await installContracts(page, { writeFailure: 403 })
  const address = await openAddress(page)
  const toggle = address.activeSwitch(ADDRESS_TYPE)
  await expect(toggle).toBeEnabled()
  const reads = contracts.addressReads

  await toggle.click()
  await expect.poll(() => contracts.writes.length).toBe(1)
  // The switch is disabled while the update is on its way.
  await expect(toggle).toBeEnabled()
  await expect(toggle).toBeChecked()
  await expect(address.inactiveStatus).toBeHidden()
  // The user is told what Fineract answered.
  await expect(address.toggleError).toHaveText('Synthetic address rejected')
  expect(contracts.addressReads).toBe(reads)
  expect(contracts.writes).toHaveLength(1)
  expect(contracts.api.unmatched).toEqual([])
})

test('handles a missing address template without saving an empty form', async ({
  page,
}) => {
  // The template cannot be read: there is no form to open.
  const options: ContractOptions = { template: 'failed' }
  const contracts = await installContracts(page, options)
  const address = await openAddress(page)
  await expect(address.settingsFailed).toBeVisible()
  await expect(address.addButton).toBeDisabled()

  // The template arrives without an address type: the form says so and
  // does not save.
  options.template = 'empty'
  await address.settingsRetryButton.click()
  await expect(address.settingsFailed).toBeHidden()
  await expect(address.addButton).toBeEnabled()
  await address.openAddDialog()
  await expect(address.noAddressTypes).toBeVisible()
  await address.submitAddDialog()
  await expect(address.missingTypeError).toBeVisible()
  await expect(address.addDialog).toBeVisible()
  expect(contracts.writes).toHaveLength(0)
  expect(contracts.api.requests.every(r => r.method() === 'GET')).toBe(true)
  expect(contracts.api.unmatched).toEqual([])
})
