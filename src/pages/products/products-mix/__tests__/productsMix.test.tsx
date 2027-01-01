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
import { AxiosError, type AxiosResponse } from 'axios'
import i18next from 'i18next'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { api, permissions } = vi.hoisted(() => ({
  api: {
    list: vi.fn(),
    get: vi.fn(),
    template: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
  permissions: { denied: [] as string[] },
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  LoanProductsApi: class {
    retrieveAllLoanProducts = api.list
    retrieveTemplate11 = api.template
  },
  ProductMixApi: class {
    retrieveTemplate12 = api.get
    createProductMix = api.create
    updateProductMix = api.update
    deleteProductMix = api.remove
  },
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    can: (permission?: string) => !permissions.denied.includes(permission!),
  }),
}))

import productsLocale from '@/locales/en-US/products.json'
import CreateProductMix from '../CreateProductMix'
import EditProductMix from '../EditProductMix'
import ProductsMix from '../ProductsMix'
import ViewProductMix from '../ViewProductMix'

i18next.addResourceBundle('en-US', 'products', productsLocale)

const micro = { id: 1, name: 'Micro Business Loan' }
const agri = { id: 2, name: 'Group Agri Loan' }
const education = { id: 3, name: 'Education Loan' }
const home = { id: 4, name: 'Home Improvement Loan' }

// As Fineract sends it: the product itself is in the allowed products
const mix = {
  productId: 1,
  productName: micro.name,
  restrictedProducts: [agri, education],
  allowedProducts: [micro, home],
}

const apiError = (status: number, message?: string) =>
  new AxiosError('refused', undefined, undefined, undefined, {
    status,
    data: message ? { errors: [{ defaultUserMessage: message }] } : {},
  } as AxiosResponse)

let goTo: (path: string) => void
let currentPath: string
const Location = () => {
  goTo = useNavigate()
  currentPath = useLocation().pathname
  return null
}

const deferred = () => {
  let resolve!: (value: unknown) => void
  const promise = new Promise(r => (resolve = r))
  return { promise, resolve }
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Location />
      <Routes>
        <Route path="/products/products-mix" element={<ProductsMix />} />
        <Route
          path="/products/products-mix/create"
          element={<CreateProductMix />}
        />
        <Route path="/products/products-mix/:id" element={<ViewProductMix />} />
        <Route
          path="/products/products-mix/:id/edit"
          element={<EditProductMix />}
        />
      </Routes>
    </MemoryRouter>
  )

beforeEach(() => {
  vi.resetAllMocks()
  permissions.denied = []
  api.list.mockResolvedValue({ data: [mix] })
  api.get.mockResolvedValue({ data: mix })
})

afterEach(cleanup)

describe('ProductsMix', () => {
  it('opens the product mix of the clicked row', async () => {
    renderAt('/products/products-mix')
    fireEvent.click(await screen.findByText(micro.name))

    expect(
      await screen.findByRole('region', { name: 'Restricted Products' })
    ).toBeTruthy()
    expect(api.get).toHaveBeenCalledWith(1)
  })

  it('links each product mix by name, for keyboard users', async () => {
    renderAt('/products/products-mix')
    const link = await screen.findByRole('link', { name: micro.name })

    expect(link.getAttribute('href')).toBe('/products/products-mix/1')
  })

  it('does not load the list again when the language changes', async () => {
    renderAt('/products/products-mix')
    await screen.findByRole('link', { name: micro.name })
    const language = i18next.language
    await act(async () => {
      await i18next.changeLanguage('fr-FR')
    })
    await act(async () => {
      await i18next.changeLanguage(language)
    })

    expect(api.list).toHaveBeenCalledTimes(1)
  })

  it('shows an error alert when loading product mixes fails', async () => {
    api.list.mockRejectedValue(apiError(500))
    renderAt('/products/products-mix')

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to load the product mix.'
    )
  })
})

describe('ViewProductMix', () => {
  const region = (name: string) => screen.findByRole('region', { name })
  const names = (list: HTMLElement) =>
    within(list)
      .getAllByRole('listitem')
      .map(item => item.textContent)

  const confirmDelete = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog')
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    })
    return dialog
  }

  it('lists the restricted and allowed products, without the product itself', async () => {
    renderAt('/products/products-mix/1')

    expect(names(await region('Restricted Products'))).toEqual([
      agri.name,
      education.name,
    ])
    expect(names(await region('Allowed Products'))).toEqual([home.name])
  })

  it('says when the loan product has no product mix', async () => {
    api.get.mockResolvedValue({
      data: { restrictedProducts: [], allowedProducts: [micro, agri] },
    })
    renderAt('/products/products-mix/4')

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This loan product has no product mix.'
    )
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
  })

  it('deletes the product mix after confirming, and returns to the list', async () => {
    api.remove.mockResolvedValue({ data: {} })
    renderAt('/products/products-mix/1')
    await confirmDelete()

    expect((await screen.findByRole('status')).textContent).toBe(
      'Product mix deleted successfully.'
    )
    expect(api.remove).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('keeps the dialog open with the message of Fineract when the delete fails', async () => {
    api.remove.mockRejectedValue(apiError(404, 'No product mixes are defined'))
    renderAt('/products/products-mix/1')
    const dialog = await confirmDelete()

    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'No product mixes are defined'
    )
  })

  it('stays on the page the user went to while the delete was pending', async () => {
    const pending = deferred()
    api.remove.mockReturnValue(pending.promise)
    renderAt('/products/products-mix/1')
    await confirmDelete()
    act(() => goTo('/products/products-mix/2'))
    await act(async () => pending.resolve({ data: {} }))

    expect(currentPath).toBe('/products/products-mix/2')
  })

  it('hides Edit and Delete without their permissions', async () => {
    permissions.denied = ['UPDATE_PRODUCTMIX', 'DELETE_PRODUCTMIX']
    renderAt('/products/products-mix/1')
    await region('Restricted Products')

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
  })
})

describe('EditProductMix', () => {
  const toggle = async (...products: string[]) => {
    fireEvent.click(await screen.findByLabelText('Restricted Products *'))
    for (const name of products) {
      fireEvent.click(await screen.findByRole('checkbox', { name }))
    }
  }
  const submit = () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'Submit', hidden: true })
    )

  it('starts from the current restrictions and saves the whole list', async () => {
    api.update.mockResolvedValue({ data: {} })
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    await toggle(home.name)
    expect(screen.queryByRole('checkbox', { name: micro.name })).toBeNull()
    submit()

    expect((await screen.findByRole('status')).textContent).toBe(
      'Product mix updated successfully.'
    )
    expect(api.update).toHaveBeenCalledExactlyOnceWith(1, {
      restrictedProducts: [2, 3, 4],
    })
  })

  it('locks the products while the update is pending', async () => {
    api.update.mockReturnValue(new Promise(() => {}))
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    await toggle(home.name)
    submit()

    await waitFor(() =>
      expect(
        screen
          .getByLabelText('Restricted Products *', { selector: 'button' })
          .hasAttribute('disabled')
      ).toBe(true)
    )
    const agriBox = screen.getByRole('checkbox', { name: agri.name })
    expect(agriBox.hasAttribute('disabled')).toBe(true)
    fireEvent.click(agriBox)
    expect(agriBox.getAttribute('aria-checked')).toBe('true')
  })

  it('cannot be submitted without a restricted product', async () => {
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    await toggle(agri.name, education.name)

    expect(
      screen
        .getByRole('button', { name: 'Submit', hidden: true })
        .hasAttribute('disabled')
    ).toBe(true)
  })

  it('reports a removed product that its own product mix still restricts', async () => {
    api.update.mockResolvedValue({
      data: { changes: { removedProductsForMix: [2] } },
    })
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    await toggle(agri.name)
    submit()

    expect(
      (await screen.findByRole('alert', { hidden: true })).textContent
    ).toBe(
      'The product mix was saved, but Group Agri Loan is still restricted because its own product mix restricts Micro Business Loan. Remove the restriction there too.'
    )
    expect(api.update).toHaveBeenCalledExactlyOnceWith(1, {
      restrictedProducts: [3],
    })
  })

  it('says so when the saved restrictions cannot be checked, and reloads them', async () => {
    api.update.mockResolvedValue({ data: {} })
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    api.get.mockRejectedValueOnce(apiError(500))
    await toggle(agri.name)
    submit()

    expect(
      (await screen.findByRole('alert', { hidden: true })).textContent
    ).toContain('the resulting restrictions could not be checked')
    expect(currentPath).toBe('/products/products-mix/1/edit')

    fireEvent.click(
      screen.getByRole('button', { name: 'Reload', hidden: true })
    )
    await waitFor(() =>
      expect(screen.queryByRole('alert', { hidden: true })).toBeNull()
    )
    expect(api.get).toHaveBeenCalledTimes(3)
  })

  it('keeps Reload when loading the product mix fails', async () => {
    api.get.mockRejectedValueOnce(apiError(500))
    api.get.mockRejectedValueOnce(apiError(500))
    renderAt('/products/products-mix/1/edit')
    fireEvent.click(await screen.findByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    fireEvent.click(await screen.findByRole('button', { name: 'Reload' }))

    await screen.findByDisplayValue(micro.name)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('stays on the page the user went to while the update was pending', async () => {
    const pending = deferred()
    api.update.mockReturnValue(pending.promise)
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    submit()
    await waitFor(() => expect(api.update).toHaveBeenCalled())
    act(() => goTo('/products/products-mix'))
    await act(async () => pending.resolve({ data: {} }))

    expect(currentPath).toBe('/products/products-mix')
  })

  it('keeps the unsaved selection when the language changes', async () => {
    api.update.mockResolvedValue({ data: {} })
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    await toggle(home.name)
    const language = i18next.language
    await act(async () => {
      await i18next.changeLanguage('fr-FR')
    })
    await act(async () => {
      await i18next.changeLanguage(language)
    })
    submit()

    await waitFor(() =>
      expect(api.update).toHaveBeenCalledExactlyOnceWith(1, {
        restrictedProducts: [2, 3, 4],
      })
    )
    expect(api.get.mock.calls.length).toBeLessThanOrEqual(2)
  })

  it('confirms a removal that took effect', async () => {
    api.update.mockResolvedValue({ data: {} })
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    api.get.mockResolvedValue({
      data: { ...mix, restrictedProducts: [education] },
    })
    await toggle(agri.name)
    submit()

    expect((await screen.findByRole('status')).textContent).toBe(
      'Product mix updated successfully.'
    )
  })

  it('explains the 501 of Fineract versions without FINERACT-2979', async () => {
    api.update.mockRejectedValue(apiError(501))
    renderAt('/products/products-mix/1/edit')
    await screen.findByDisplayValue(micro.name)
    submit()

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'This version of Fineract cannot update a product mix'
      )
    )
  })
})

describe('CreateProductMix', () => {
  // Chooses a product, which selects its current restrictions, and submits
  const submitProduct = async () => {
    api.template.mockResolvedValue({ data: { productOptions: [micro, home] } })
    renderAt('/products/products-mix/create')

    const product = await screen.findByRole('combobox')
    await waitFor(() => expect(product.hasAttribute('disabled')).toBe(false))
    fireEvent.keyDown(product, { key: 'ArrowDown' })
    fireEvent.click(await screen.findByRole('option', { name: micro.name }))
    const submit = await screen.findByRole('button', { name: 'Submit' })
    await waitFor(() => expect(submit.hasAttribute('disabled')).toBe(false))
    fireEvent.click(submit)
    await waitFor(() => expect(api.create).toHaveBeenCalledOnce())
  }
  const locked = () =>
    [
      screen.getByRole('combobox'),
      screen.getByLabelText('Restricted Products *', { selector: 'button' }),
    ].map(control => control.hasAttribute('disabled'))

  it('locks the product and the restrictions while the create is pending', async () => {
    api.create.mockReturnValue(new Promise(() => {}))
    await submitProduct()

    expect(locked()).toEqual([true, true])
  })

  it('shows the message of Fineract and unlocks when the create fails', async () => {
    api.create.mockRejectedValue(apiError(400, 'The mix is not valid'))
    await submitProduct()

    await screen.findByText('The mix is not valid')
    expect(locked()).toEqual([false, false])
  })
})
