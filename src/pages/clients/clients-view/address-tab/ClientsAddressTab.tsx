/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Pencil, Plus } from 'lucide-react'

import {
  ClientsAddressApi,
  EntityFieldConfigurationApi,
  type AddressData,
  type FieldConfigurationData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getFineractErrorMessage } from '@/lib/password-renewal'

import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import AddressDialog, { type AddressTemplate } from './AddressDialog'

// Built per call so they pick up the current credentials; see EntityDocumentsTab.
const addressApi = () => new ClientsAddressApi(getConfiguration())
const fieldConfigApi = () => new EntityFieldConfigurationApi(getConfiguration())

/** Joins the parts of an address that are filled in, skipping empty ones. */
const joinParts = (parts: (string | undefined)[]) =>
  parts.filter(part => part && part.trim()).join(', ')

/** Which address the add/edit dialog is open for, if it is open at all. */
type DialogTarget = { address?: AddressData } | null

/**
 * What the add/edit dialog needs before it can be used: the options the
 * organisation has set up, and which fields it uses.
 */
type FormSettings =
  | { status: 'loading' }
  | { status: 'failed' }
  | {
      status: 'loaded'
      template: AddressTemplate
      fieldConfig: FieldConfigurationData[]
    }

/**
 * The address tab, started afresh for each client. Without the key, a list,
 * an open dialog or a late response for one client could carry over to the
 * next client when the route changes but the tab stays on screen.
 */
const ClientsAddressTab = () => {
  const { id } = useParams()
  return <ClientAddresses key={id ?? ''} id={id} />
}

const ClientAddresses = ({ id }: { id?: string }) => {
  const { t } = useTranslation('clients')

  const [addresses, setAddresses] = useState<AddressData[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  /** Identifies the newest request, so an older, slower response is discarded. */
  const loadIdRef = useRef(0)
  /**
   * False once this client's tab is gone, so a save or switch change that
   * finishes after the route moved to another client starts no reload.
   */
  const activeRef = useRef(false)

  const [settings, setSettings] = useState<FormSettings>({ status: 'loading' })
  /** Identifies the newest settings request, for the same reason. */
  const settingsIdRef = useRef(0)
  const [dialogTarget, setDialogTarget] = useState<DialogTarget>(null)

  /** The address whose active switch is being saved and reloaded. */
  const [togglingId, setTogglingId] = useState<number | null>(null)
  const [toggleError, setToggleError] = useState<string | null>(null)

  /** The button that opened the dialog, so focus can go back to it. */
  const openerRef = useRef<HTMLElement | null>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  /**
   * The dialog is opened from code, not by a Radix trigger, so Radix does not
   * put focus back when it closes. Return it to the opening button, or to Add
   * when that button is gone or disabled.
   */
  const restoreFocus = (event: Event) => {
    event.preventDefault()
    const opener = openerRef.current
    const usable =
      opener?.isConnected && !(opener as HTMLButtonElement).disabled
    ;(usable ? opener : addButtonRef.current)?.focus()
  }

  useEffect(() => {
    activeRef.current = true
    return () => {
      activeRef.current = false
    }
  }, [])

  const load = useCallback(async () => {
    if (!activeRef.current) return
    const requestId = ++loadIdRef.current
    if (!id) {
      setAddresses([])
      setLoading(false)
      return
    }
    setLoading(true)
    setLoadFailed(false)
    try {
      const res = await addressApi().getAddresses1(Number(id))
      if (requestId === loadIdRef.current) setAddresses(res?.data ?? [])
    } catch (e) {
      if (requestId !== loadIdRef.current) return
      console.error('Failed to load client addresses', e)
      setAddresses([])
      setLoadFailed(true)
    } finally {
      if (requestId === loadIdRef.current) setLoading(false)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  // The address types, states and countries the organisation has set up, and
  // which fields it uses: the same two requests Angular makes for this tab.
  // Add and Edit wait for both, so a save never skips a mandatory field.
  const loadSettings = useCallback(async () => {
    const requestId = ++settingsIdRef.current
    setSettings({ status: 'loading' })
    try {
      const [templateRes, fieldConfigRes] = await Promise.all([
        addressApi().getAddressesTemplate(),
        fieldConfigApi().getAddresses('ADDRESS'),
      ])
      if (requestId !== settingsIdRef.current) return
      setSettings({
        status: 'loaded',
        template: {
          addressTypeIdOptions: templateRes?.data?.addressTypeIdOptions ?? [],
          stateProvinceIdOptions:
            templateRes?.data?.stateProvinceIdOptions ?? [],
          countryIdOptions: templateRes?.data?.countryIdOptions ?? [],
        },
        fieldConfig: fieldConfigRes?.data ?? [],
      })
    } catch (e) {
      if (requestId !== settingsIdRef.current) return
      console.error('Failed to load the address form settings', e)
      setSettings({ status: 'failed' })
    }
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const ready = settings.status === 'loaded'
  // Edit and the switches wait while a status change saves or the list
  // reloads: a row on screen may be older than the saved address, and the
  // dialog or switch would send that old row back.
  const rowsBusy = loading || togglingId !== null
  // Fineract refuses isActive when the organisation has switched it off.
  const showActiveSwitch =
    ready &&
    settings.fieldConfig.some(f => f.field === 'isActive' && f.isEnabled)

  /** Makes an address active or inactive, as the switch on Angular's list does. */
  const toggleActive = async (address: AddressData) => {
    if (!id || !address.addressId) return
    setTogglingId(address.addressId)
    setToggleError(null)
    try {
      await addressApi().updateClientAddress(Number(id), {
        addressId: address.addressId,
        isActive: address.isActive === false,
      })
      await load()
    } catch (e) {
      console.error('Failed to change the address status', e)
      setToggleError(getFineractErrorMessage(e, t('address.toggleFailed')))
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div className="bg-transparent">
      {/* header + Add button */}
      <div className="flex items-center justify-between p-4">
        <h3 className="text-lg font-semibold text-black dark:text-white">
          {t('address.heading')}
        </h3>
        <Button
          className="bg-[#0e77b7] hover:bg-[#0662a3] text-white rounded-md border-0 shadow-none"
          ref={addButtonRef}
          disabled={!id || !ready}
          onClick={e => {
            openerRef.current = e.currentTarget
            setDialogTarget({})
          }}
        >
          <Plus className="mr-1" /> {t('address.addButton')}
        </Button>
      </div>

      {settings.status === 'failed' && (
        <div
          role="alert"
          className="flex items-center gap-3 px-4 pb-2 text-sm text-red-600"
        >
          <span>{t('address.settingsFailed')}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadSettings()}
          >
            {t('address.retry')}
          </Button>
        </div>
      )}

      {toggleError && (
        <p role="alert" className="px-4 pb-2 text-sm text-red-600">
          {toggleError}
        </p>
      )}

      {/* address list */}
      <div className="px-4 pb-4">
        {loading && addresses.length === 0 ? (
          <p className="text-sm text-zinc-500">{t('address.loading')}</p>
        ) : loadFailed ? (
          <p className="text-sm text-red-600">{t('address.loadFailed')}</p>
        ) : addresses.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            {t('address.empty')}
          </p>
        ) : (
          <div className="space-y-3">
            {addresses.map((address, index) => {
              const type = address.addressType || '—'
              const active = address.isActive !== false
              return (
                <div
                  key={address.addressId ?? index}
                  className="rounded-md border border-gray-200 p-4 text-black dark:border-gray-700 dark:text-white"
                >
                  <div className="mb-1 flex items-center justify-between gap-4">
                    <span className="font-medium">{type}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {active
                          ? t('address.statusActive')
                          : t('address.statusInactive')}
                      </span>
                      {showActiveSwitch && (
                        <Switch
                          checked={active}
                          disabled={rowsBusy}
                          aria-label={t('address.toggleActive', { type })}
                          onCheckedChange={() => toggleActive(address)}
                        />
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!ready || rowsBusy}
                        aria-label={t('address.editAddress', { type })}
                        onClick={e => {
                          openerRef.current = e.currentTarget
                          setDialogTarget({ address })
                        }}
                      >
                        <Pencil /> {t('address.edit')}
                      </Button>
                    </div>
                  </div>
                  <p className="text-sm">
                    {joinParts([
                      address.addressLine1,
                      address.addressLine2,
                      address.addressLine3,
                    ]) || '—'}
                  </p>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    {joinParts([
                      address.townVillage,
                      address.city,
                      address.countyDistrict,
                      address.stateName,
                      address.postalCode,
                      address.countryName,
                    ])}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {id && ready && (
        <AddressDialog
          open={dialogTarget !== null}
          onOpenChange={open => {
            if (!open) setDialogTarget(null)
          }}
          clientId={Number(id)}
          address={dialogTarget?.address}
          template={settings.template}
          fieldConfig={settings.fieldConfig}
          onSaved={load}
          onCloseAutoFocus={restoreFocus}
        />
      )}
    </div>
  )
}

export default ClientsAddressTab
