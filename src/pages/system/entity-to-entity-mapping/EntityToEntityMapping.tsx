/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  ChargesApi,
  FineractEntityApi,
  LoanProductsApi,
  OfficesApi,
  RolesApi,
  SavingsProductApi,
} from '@/fineract-api'
import { dateArrayToInputValue, formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'

const entityApi = new FineractEntityApi(getConfiguration())
const officesApi = new OfficesApi(getConfiguration())
const rolesApi = new RolesApi(getConfiguration())
const loanProductsApi = new LoanProductsApi(getConfiguration())
const savingsProductApi = new SavingsProductApi(getConfiguration())
const chargesApi = new ChargesApi(getConfiguration())

type Named = { id: number; name: string }
type MappingType = { id: number; mappingTypes: string }
type Mapping = {
  mapId: number
  fromId: number
  toId: number
  fromEntity: string
  toEntity: string
  startDate?: number[]
  endDate?: number[]
}
type MappingForm = {
  fromId: string
  toId: string
  startDate: string
  endDate: string
}

const loadOffices = async () => (await officesApi.retrieveOffices()).data
const loadRoles = async () => (await rolesApi.retrieveAllRoles()).data
const loadLoanProducts = async () =>
  (await loanProductsApi.retrieveAllLoanProducts()).data
const loadSavingsProducts = async () =>
  (await savingsProductApi.retrieveAll34()).data
const loadCharges = async () => (await chargesApi.retrieveAllCharges()).data

// Same mapping ids Fineract checks in FineractEntityDataValidator.checkForEntity
const MAPPING_ENTITIES: Record<
  number,
  {
    from: string
    to: string
    loadFrom: () => Promise<unknown>
    loadTo: () => Promise<unknown>
  }
> = {
  1: {
    from: 'Office',
    to: 'Loan Products',
    loadFrom: loadOffices,
    loadTo: loadLoanProducts,
  },
  2: {
    from: 'Office',
    to: 'Savings Products',
    loadFrom: loadOffices,
    loadTo: loadSavingsProducts,
  },
  3: {
    from: 'Office',
    to: 'Charges',
    loadFrom: loadOffices,
    loadTo: loadCharges,
  },
  4: {
    from: 'Role',
    to: 'Loan Products',
    loadFrom: loadRoles,
    loadTo: loadLoanProducts,
  },
  5: {
    from: 'Role',
    to: 'Savings Products',
    loadFrom: loadRoles,
    loadTo: loadSavingsProducts,
  },
}

const MAPPING_LABELS: Record<string, string> = {
  office_access_to_loan_products: 'Offices --> Loan Products',
  office_access_to_savings_products: 'Offices --> Savings Products',
  'office_access_to_fees/charges': 'Offices --> Charges/Fees',
  role_access_to_loan_products: 'Roles --> Loan Products',
  role_access_to_savings_products: 'Roles --> Savings Products',
}

const emptyForm: MappingForm = {
  fromId: '',
  toId: '',
  startDate: '',
  endDate: '',
}

const selectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm'

// The generated client types these bodies as strings, so the JSON is built here.
// On update a cleared date is sent as null, which is how Fineract clears it.
const toPayload = (form: MappingForm, isUpdate: boolean) =>
  JSON.stringify({
    fromId: Number(form.fromId),
    toId: Number(form.toId),
    ...((form.startDate || isUpdate) && { startDate: form.startDate || null }),
    ...((form.endDate || isUpdate) && { endDate: form.endDate || null }),
    dateFormat: 'yyyy-MM-dd',
    locale: 'en',
  })

const EntityToEntityMapping = () => {
  const [mappingTypes, setMappingTypes] = useState<MappingType[]>([])
  const [selectedType, setSelectedType] = useState<number | null>(null)
  const [fromOptions, setFromOptions] = useState<Named[]>([])
  const [toOptions, setToOptions] = useState<Named[]>([])
  const [filterFromId, setFilterFromId] = useState('0')
  const [filterToId, setFilterToId] = useState('0')
  const [mappings, setMappings] = useState<Mapping[] | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingMapId, setEditingMapId] = useState<number | null>(null)
  const [form, setForm] = useState<MappingForm>(emptyForm)
  const [deleteMapId, setDeleteMapId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [optionsReady, setOptionsReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  // Bumped on every type change / list load so late responses for an older one are dropped
  const typeRequest = useRef(0)
  const listRequest = useRef(0)

  useEffect(() => {
    entityApi
      .retrieveAll7()
      .then(res => setMappingTypes(res.data as unknown as MappingType[]))
      .catch(err => {
        console.error('Failed to load entity mapping types', err)
        setError('Could not load the mapping types.')
      })
  }, [])

  const entities = selectedType ? MAPPING_ENTITIES[selectedType] : undefined

  const selectType = async (typeId: number) => {
    const request = ++typeRequest.current
    listRequest.current++
    setSelectedType(typeId)
    setFilterFromId('0')
    setFilterToId('0')
    setMappings(null)
    setFromOptions([])
    setToOptions([])
    setOptionsReady(false)
    setError('')
    const config = MAPPING_ENTITIES[typeId]
    if (!config) return
    try {
      const [from, to] = await Promise.all([config.loadFrom(), config.loadTo()])
      if (request !== typeRequest.current) return
      setFromOptions(from as Named[])
      setToOptions(to as Named[])
      setOptionsReady(true)
    } catch (err) {
      console.error('Failed to load mapping entities', err)
      if (request !== typeRequest.current) return
      setError('Could not load the entities for this mapping.')
    }
  }

  const loadMappings = async () => {
    if (!selectedType) return
    const request = ++listRequest.current
    try {
      const res = await entityApi.getEntityToEntityMappings(
        selectedType,
        Number(filterFromId),
        Number(filterToId)
      )
      if (request !== listRequest.current) return
      setMappings(res.data as unknown as Mapping[])
      setError('')
    } catch (err) {
      console.error('Failed to load entity mappings', err)
      if (request !== listRequest.current) return
      setError('Could not load the mappings.')
    }
  }

  const openAdd = () => {
    setEditingMapId(null)
    setForm(emptyForm)
    setFormError('')
    setFormOpen(true)
  }

  const openEdit = (mapping: Mapping) => {
    setEditingMapId(mapping.mapId)
    setForm({
      fromId: String(mapping.fromId),
      toId: String(mapping.toId),
      startDate: dateArrayToInputValue(mapping.startDate),
      endDate: dateArrayToInputValue(mapping.endDate),
    })
    setFormError('')
    setFormOpen(true)
  }

  const updateForm = (change: Partial<MappingForm>) => {
    setForm({ ...form, ...change })
    setFormError('')
  }

  const saveMapping = async () => {
    if (!selectedType) return
    setSaving(true)
    setFormError('')
    try {
      if (editingMapId) {
        await entityApi.updateMap(editingMapId, toPayload(form, true))
      } else {
        await entityApi.createMap(selectedType, toPayload(form, false))
      }
      setFormOpen(false)
      await loadMappings()
    } catch (err) {
      console.error('Failed to save entity mapping', err)
      setFormError('Could not save the mapping.')
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteMapId) return
    const type = typeRequest.current
    try {
      await entityApi.delete4(deleteMapId)
      setDeleteMapId(null)
      // Skip the refresh if another mapping type was chosen meanwhile
      if (type === typeRequest.current) await loadMappings()
    } catch (err) {
      console.error('Failed to delete entity mapping', err)
      setError('Could not delete the mapping.')
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'System', href: '/system' },
          { label: 'Entity to Entity Mapping', current: true },
        ]}
      />

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="mt-6 bg-white dark:bg-zinc-900 rounded-md border shadow max-w-5xl">
        <div className="px-6 py-4 font-semibold border-b">
          Mapping Between Entities
        </div>

        <div className="divide-y">
          {mappingTypes.map((type, i) => (
            <button
              type="button"
              key={type.id}
              onClick={() => void selectType(type.id)}
              aria-pressed={selectedType === type.id}
              className={`block w-full text-left px-6 py-4 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                selectedType === type.id
                  ? 'bg-zinc-100 dark:bg-zinc-800 font-medium'
                  : i % 2 === 1
                    ? 'bg-zinc-50 dark:bg-zinc-800/40'
                    : ''
              }`}
            >
              {MAPPING_LABELS[type.mappingTypes.trim()] ?? type.mappingTypes}
            </button>
          ))}
        </div>

        {entities && (
          <div className="border-t px-6 py-6 space-y-4">
            <h2 className="font-semibold">
              {entities.from} access to {entities.to}
            </h2>
            <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] items-end">
              <div className="space-y-2">
                <Label htmlFor="filter-from">{entities.from}</Label>
                <select
                  id="filter-from"
                  value={filterFromId}
                  onChange={e => setFilterFromId(e.target.value)}
                  className={selectClass}
                >
                  <option value="0">All</option>
                  {fromOptions.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="filter-to">{entities.to}</Label>
                <select
                  id="filter-to"
                  value={filterToId}
                  onChange={e => setFilterToId(e.target.value)}
                  className={selectClass}
                >
                  <option value="0">All</option>
                  {toOptions.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  disabled={!optionsReady}
                  onClick={() => void loadMappings()}
                >
                  Submit
                </Button>
                {mappings && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!optionsReady}
                    onClick={openAdd}
                  >
                    Add
                  </Button>
                )}
              </div>
            </div>

            {mappings && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{entities.from}</TableHead>
                    <TableHead>{entities.to}</TableHead>
                    <TableHead>Start Date</TableHead>
                    <TableHead>End Date</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mappings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center">
                        No mappings found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    mappings.map(m => (
                      <TableRow key={m.mapId}>
                        <TableCell>{m.fromEntity}</TableCell>
                        <TableCell>{m.toEntity}</TableCell>
                        <TableCell>{formatDate(m.startDate)}</TableCell>
                        <TableCell>{formatDate(m.endDate)}</TableCell>
                        <TableCell className="flex gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit mapping ${m.mapId}`}
                            onClick={() => openEdit(m)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete mapping ${m.mapId}`}
                            onClick={() => setDeleteMapId(m.mapId)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        )}
      </div>

      {entities && (
        <Dialog
          open={formOpen}
          onOpenChange={open => !saving && setFormOpen(open)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingMapId ? 'Edit' : 'Add'} Entity to Entity Mapping
              </DialogTitle>
            </DialogHeader>
            <form
              id="entity-mapping-form"
              className="space-y-4"
              onSubmit={e => {
                e.preventDefault()
                void saveMapping()
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="mapping-from">{entities.from}</Label>
                <select
                  id="mapping-from"
                  required
                  value={form.fromId}
                  onChange={e => updateForm({ fromId: e.target.value })}
                  className={selectClass}
                >
                  <option value="">Select</option>
                  {fromOptions.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="mapping-to">{entities.to}</Label>
                <select
                  id="mapping-to"
                  required
                  value={form.toId}
                  onChange={e => updateForm({ toId: e.target.value })}
                  className={selectClass}
                >
                  <option value="">Select</option>
                  {toOptions.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="mapping-start">Start Date</Label>
                <Input
                  id="mapping-start"
                  type="date"
                  value={form.startDate}
                  onChange={e => updateForm({ startDate: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mapping-end">End Date</Label>
                <Input
                  id="mapping-end"
                  type="date"
                  min={form.startDate || undefined}
                  value={form.endDate}
                  onChange={e => updateForm({ endDate: e.target.value })}
                />
              </div>
            </form>
            {formError && (
              <p role="alert" className="text-sm text-red-600">
                {formError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="entity-mapping-form"
                disabled={saving}
              >
                Confirm
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog
        open={deleteMapId !== null}
        onOpenChange={open => !open && setDeleteMapId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete mapping {deleteMapId}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the access between the two entities.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmDelete()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default EntityToEntityMapping
