/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { Outlet, useLocation, useParams } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircle } from '@fortawesome/free-solid-svg-icons'
import { Building2, Menu } from 'lucide-react'

import { ClientApi, type GetClientsClientIdResponse } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import RouteSuccessMessage from '@/components/custom/route-success-message/RouteSuccessMessage'
import AppTabs from '@/components/custom/tabs/AppTabs'
import {
  useEntityDatatables,
  type EntityDatatable,
} from '@/components/datatables/useEntityDatatables'
import Dropdown from '@/components/custom/navbar/Dropdown'
import { CLIENT_ACTION_PERMISSIONS } from '@/lib/route-permissions'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date-utils'
import { isLegalEntity } from './general-data-tab/generalDataUtils'
import DeleteClientDialog from './client-actions/DeleteClientDialog'

const clientsApi = new ClientApi(getConfiguration())

/**
 * Fineract sends the client's legal form, staff name, mobile number, the
 * groups it belongs to and the status label; the generated type leaves them
 * out (see ISSUES.md).
 */
type ClientWithLegalForm = GetClientsClientIdResponse & {
  status?: GetClientsClientIdResponse['status'] & { value?: string }
  legalForm?: { id?: number } | null
  staffId?: number | null
  staffName?: string | null
  mobileNo?: string | null
  groups?: Array<{ id?: number; name?: string }> | null
}

/** Fineract's legal form id for a person; any other legal form is an entity. */
const LEGAL_FORM_PERSON = 1

/**
 * The data tables that apply to this client. A client data table can be
 * limited to persons or to entities, and is then hidden for the other kind, as
 * in the Angular web app. Until the client has loaded only the unrestricted
 * tables are listed, so a tab cannot appear and then vanish.
 */
const datatablesForClient = (
  datatables: EntityDatatable[],
  client?: ClientWithLegalForm
): EntityDatatable[] => {
  if (!client) return datatables.filter(table => !table.entitySubType)
  const legalFormId = client.legalForm?.id
  // A client without a legal form sees every table, as in the Angular app.
  if (!legalFormId) return datatables
  const subtype = legalFormId === LEGAL_FORM_PERSON ? 'person' : 'entity'
  return datatables.filter(
    table =>
      !table.entitySubType || table.entitySubType.toLowerCase() === subtype
  )
}

const ClientsView = () => {
  const { id } = useParams()
  const [client, setClient] = useState<ClientWithLegalForm>()
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const datatables = useEntityDatatables('m_client')
  const { pathname } = useLocation()

  // Derive the active tab from the URL segment after /clients/:id
  const [tabSegment, subSegment] = pathname
    .split(`/clients/${id}/`)[1]
    ?.split('/') ?? ['', '']
  const tabLabels: Record<string, string> = {
    general: t('view.tabs.general'),
    'personal-data': t('view.tabs.personalData'),
    'general-data': t('view.tabs.generalData'),
    address: t('view.tabs.address'),
    'family-members': t('view.tabs.familyMembers'),
    identities: t('view.tabs.identities'),
    documents: t('view.tabs.documents'),
    notes: t('view.tabs.notes'),
  }
  const activeTabLabel = tabLabels[tabSegment ?? '']

  /** The groups the client belongs to, as the Angular app's "Member Of" */
  const memberOf = (client?.groups ?? [])
    .map(group => group.name)
    .filter(Boolean)
    .join(', ')

  const [isDeleteOpen, setIsDeleteOpen] = useState(false)

  /**
   * Fineract client status 100 = pending, 300 = active, 303 = transfer in
   * progress, 304 = transfer on hold, 600 = closed, 700 = rejected
   */
  const isPending = client?.status?.id === 100
  const isActive = client?.status?.id === 300
  const isTransferring = client?.status?.id === 303
  const isTransferOnHold = client?.status?.id === 304
  const isClosed = client?.status?.id === 600
  const isRejected = client?.status?.id === 700

  const actionLink = (action: keyof typeof CLIENT_ACTION_PERMISSIONS) => ({
    path: `clients/${client?.id}/actions/${action}`,
    permission: CLIENT_ACTION_PERMISSIONS[action],
  })

  useEffect(() => {
    let stale = false
    setClient(undefined)
    // A confirmation asked for one client must not stay open for the next
    setIsDeleteOpen(false)

    const fetchClient = async () => {
      try {
        const res = await clientsApi.retrieveOne11(Number(id))
        if (!stale) {
          setClient(res.data)
        }
      } catch (err) {
        if (!stale) {
          console.error('Failed to fetch client', err)
        }
      }
    }
    if (id) {
      fetchClient()
    }

    return () => {
      stale = true
    }
  }, [id])

  return (
    <div className="px-6 py-8 max-w-7xl mx-auto">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        title={client?.displayName || t('client')}
        titleLiteral={Boolean(client?.displayName)}
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/clients' },
          {
            label: client?.displayName ?? '',
            href: `/clients/${id}/general`,
            literal: true,
          },
          ...(activeTabLabel
            ? [
                {
                  label: activeTabLabel,
                  href: `/clients/${id}/${tabSegment}`,
                },
              ]
            : []),
          ...(tabSegment === 'family-members' && subSegment === 'add'
            ? [{ label: t('familyMembers.addButton') }]
            : []),
          ...(tabSegment === 'family-members' && pathname.endsWith('/edit')
            ? [{ label: t('familyMembers.editButton') }]
            : []),
        ]}
      />

      <RouteSuccessMessage className="mt-6" />

      {/* Header */}
      <div className="bg-[#0e77b7] text-white p-6 mt-6 rounded-t-lg flex justify-between items-start relative">
        <div className="space-y-2">
          <Building2 className="text-black w-10 h-10" />
          <div className="text-xl font-semibold flex items-center gap-2">
            <FontAwesomeIcon
              icon={faCircle}
              className={`${client?.status?.id === 300 ? 'text-green-400' : 'text-yellow-400'} w-3 h-3`}
            />
            <span>
              {t('clientName')} {client?.displayName ?? '—'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-16 gap-y-2 mt-4">
            <div>
              <div className="font-semibold">{t('view.office')}</div>
              <div>{client?.officeName ?? '—'}</div>
            </div>
            <div>
              <div className="font-semibold">{t('view.memberOf')}</div>
              <div>{memberOf || '—'}</div>
            </div>
            <div>
              <div className="font-semibold">{t('client')}</div>
              <div>{client?.accountNo ?? '—'}</div>
            </div>
            <div>
              <div className="font-semibold">{t('view.mobileNumber')}</div>
              <div>{client?.mobileNo || '—'}</div>
            </div>
            <div>
              <div className="font-semibold">{t('view.externalId')}</div>
              <div>{client?.externalId ?? '—'}</div>
            </div>
            <div>
              <div className="font-semibold">{t('view.email')}</div>
              <div>{client?.emailAddress ?? '—'}</div>
            </div>
            <div>
              <div className="font-semibold">{t('view.activationDate')}</div>
              <div>
                {formatDate(client?.activationDate as number[] | undefined)}
              </div>
            </div>
            <div>
              <div className="font-semibold">{t('view.staff')}</div>
              <div>{client?.staffName || '—'}</div>
            </div>
          </div>
        </div>

        <div className="flex flex-col h-full">
          <div className="flex justify-end">
            <Dropdown
              name={
                <span className="flex items-center gap-2">
                  <Menu />
                </span>
              }
              options={[
                // A pending client is activated from here, as in the Angular app
                ...(isPending
                  ? [
                      {
                        label: t('view.menu.activate'),
                        path: `clients/${client?.id}/actions/activate`,
                        permission: CLIENT_ACTION_PERMISSIONS.activate,
                      },
                      {
                        label: t('view.menu.reject'),
                        path: `clients/${client?.id}/actions/reject`,
                        permission: CLIENT_ACTION_PERMISSIONS.reject,
                      },
                      {
                        label: t('view.menu.withdraw'),
                        path: `clients/${client?.id}/actions/withdraw`,
                        permission: CLIENT_ACTION_PERMISSIONS.withdraw,
                      },
                    ]
                  : []),
                {
                  label: t('view.menu.edit'),
                  path: `clients/${id}/edit`,
                  permission: 'UPDATE_CLIENT',
                },
                // Fineract only accepts account applications for active clients
                ...(isActive
                  ? [
                      {
                        label: t('view.menu.applications'),
                        children: [
                          {
                            label: t('view.menu.newLoanAccount'),
                            path: `clients/${id}/loans-accounts/create`,
                          },
                          {
                            label: t('view.menu.newSavingsAccount'),
                            path: `clients/${id}/savings-accounts/create`,
                            permission: 'CREATE_SAVINGSACCOUNT',
                          },
                          {
                            label: t('view.menu.newShareAccount'),
                            path: `clients/${id}/shares-accounts/create`,
                            permission: 'CREATE_SHAREACCOUNT',
                          },
                          {
                            label: t('view.menu.newRecurringDepositAccount'),
                            path: `clients/${id}/recurring-deposits-accounts/create`,
                            permission: 'CREATE_RECURRINGDEPOSITACCOUNT',
                          },
                          {
                            label: t('view.menu.newFixedDepositAccount'),
                            path: `clients/${id}/fixed-deposits-accounts/create`,
                            permission: 'CREATE_FIXEDDEPOSITACCOUNT',
                          },
                        ],
                      },
                    ]
                  : []),
                {
                  label: t('view.menu.actions'),
                  children: [
                    ...(isPending
                      ? [
                          {
                            label: t('view.menu.delete'),
                            onClick: () => setIsDeleteOpen(true),
                            permission: 'DELETE_CLIENT',
                          },
                        ]
                      : []),
                    ...(isClosed
                      ? [
                          {
                            label: t('view.menu.reactivate'),
                            ...actionLink('reactivate'),
                          },
                        ]
                      : []),
                    ...(isRejected
                      ? [
                          {
                            label: t('view.menu.undoRejection'),
                            ...actionLink('undo-rejection'),
                          },
                        ]
                      : []),
                    ...(isTransferring
                      ? [
                          {
                            label: t('view.menu.undoTransfer'),
                            ...actionLink('undo-transfer'),
                          },
                          {
                            label: t('view.menu.acceptTransfer'),
                            ...actionLink('accept-transfer'),
                          },
                          {
                            label: t('view.menu.rejectTransfer'),
                            ...actionLink('reject-transfer'),
                          },
                        ]
                      : []),
                    ...(isActive
                      ? [
                          {
                            label: t('view.menu.close'),
                            path: `clients/${client?.id}/actions/close`,
                            permission: CLIENT_ACTION_PERMISSIONS.close,
                          },
                        ]
                      : []),
                    // A rejected transfer leaves the client on hold, from
                    // where it can be proposed again
                    ...(isActive || isTransferOnHold
                      ? [
                          {
                            label: t('view.menu.transferClients'),
                            path: `clients/${client?.id}/actions/transfer-client`,
                            permission:
                              CLIENT_ACTION_PERMISSIONS['transfer-client'],
                          },
                        ]
                      : [
                          {
                            label: t('view.menu.transferClients'),
                            path: 'signature',
                            disabled: true,
                          },
                        ]),
                  ],
                },
                ...(client
                  ? [
                      {
                        label:
                          client.staffId != null
                            ? t('view.menu.unassignStaff')
                            : t('view.menu.assignStaff'),
                        path:
                          client.staffId != null
                            ? `clients/${client.id}/actions/unassign-staff`
                            : `clients/${client.id}/actions/assign-staff`,
                        permission:
                          client.staffId != null
                            ? CLIENT_ACTION_PERMISSIONS['unassign-staff']
                            : CLIENT_ACTION_PERMISSIONS['assign-staff'],
                      },
                    ]
                  : []),
                {
                  label: t('view.menu.more'),
                  children: [
                    ...(isActive
                      ? [
                          {
                            label: t('view.menu.addCharge'),
                            path: `clients/${id}/actions/add-charge`,
                            permission: CLIENT_ACTION_PERMISSIONS['add-charge'],
                          },
                        ]
                      : []),
                    {
                      label: t('view.menu.createCollateral'),
                      path: `clients/${id}/actions/create-collateral`,
                    },
                    {
                      label: t('view.menu.survey'),
                      path: `clients/${id}/actions/survey`,
                    },
                    {
                      label: t('view.menu.uploadDefaultSavings'),
                      path: 'signature',
                      disabled: true,
                    },
                    {
                      label: t('view.menu.uploadSignature'),
                      path: 'signature',
                      disabled: true,
                    },
                    {
                      label: t('view.menu.deleteSignature'),
                      path: 'signature',
                      disabled: true,
                    },
                    {
                      label: t('view.menu.clientScreenReports'),
                      path: 'signature',
                      disabled: true,
                    },
                    {
                      label: t('view.menu.createStandingInstructions'),
                      path: 'signature',
                      disabled: true,
                    },
                    {
                      label: t('view.menu.viewStandingInstructions'),
                      path: `clients/${id}/standing-instructions`,
                    },
                  ],
                },
              ]}
            />
          </div>

          <div className="mt-30 bg-[#0662a3] px-4 py-2 rounded-md text-sm font-medium text-white">
            <div>
              {t('view.status')} {client?.status?.value ?? '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <AppTabs
        // Built from the route id: the tabs show before the client has loaded,
        // and `client?.id` would put `undefined` in the link.
        tabs={[
          {
            label: t('view.tabs.general'),
            href: `clients/${id}/general`,
          },
          {
            label: t('view.tabs.personalData'),
            href: `clients/${id}/personal-data`,
          },
          // Only legal entities have the KYC data this tab shows.
          ...(isLegalEntity(client)
            ? [
                {
                  label: t('view.tabs.generalData'),
                  href: `clients/${id}/general-data`,
                },
              ]
            : []),
          {
            label: t('view.tabs.address'),
            href: `clients/${id}/address`,
          },
          {
            label: t('view.tabs.familyMembers'),
            href: `clients/${id}/family-members`,
          },
          {
            label: t('view.tabs.identities'),
            href: `clients/${id}/identities`,
          },
          {
            label: t('view.tabs.documents'),
            href: `clients/${id}/documents`,
          },
          { label: t('view.tabs.notes'), href: `clients/${id}/notes` },
          ...datatablesForClient(datatables, client).map(datatable => ({
            label: datatable.label,
            href: `clients/${id}/datatables/${encodeURIComponent(datatable.name)}`,
          })),
        ]}
      />

      <div className="bg-white dark:bg-zinc-800 rounded-b-lg border p-6 border-zinc-200 dark:border-zinc-700 shadow-sm">
        <Outlet />
      </div>

      <DeleteClientDialog
        key={id}
        clientId={client?.id}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
      />
    </div>
  )
}

export default ClientsView
