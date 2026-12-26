/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { FAMILY_MEMBERS_SELECTORS } from '../../config/selectors'
import { ROUTES, appRoutePath } from '../../config/routes'
import { selectOption, fillDateField, fillIfVisible } from '../form-helpers'

/** Values of the add and edit family member forms. */
export interface FamilyMemberFormData {
  firstName: string
  lastName: string
  middleName?: string
  qualification?: string
  age?: string
  /** Option label, not id. */
  relationship?: string
  gender?: string
  profession?: string
  maritalStatus?: string
  dateOfBirth?: string
}

/**
 * This form does not enable Submit without an age and a date of birth;
 * the Angular form asks for neither. `fillForm` uses these two when the
 * caller gives none.
 */
const DEFAULT_AGE = '30'
const DEFAULT_DATE_OF_BIRTH = '15 January 1994'

/**
 * The family members tab of a client and its add and edit forms. Public
 * methods match the Angular `FamilyMembersPage` in `openMF/web-app`.
 *
 * The members are rows of a table here, not expansion panels, so there
 * is nothing to expand: the Edit and Delete buttons are in the row.
 */
export class FamilyMembersPage extends BasePage {
  readonly url: string

  constructor(
    page: Page,
    private readonly clientId: number
  ) {
    super(page)
    this.url = ROUTES.clientFamilyMembers(clientId)
  }

  get addButton(): Locator {
    return this.page.getByRole('main').getByRole('button', {
      name: FAMILY_MEMBERS_SELECTORS.addButton,
      exact: true,
    })
  }

  /** All members of the list. */
  get memberPanels(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.memberRow)
  }

  get firstNameInput(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.firstNameInput)
  }

  get middleNameInput(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.middleNameInput)
  }

  get lastNameInput(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.lastNameInput)
  }

  get qualificationInput(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.qualificationInput)
  }

  get ageInput(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.ageInput)
  }

  get relationshipDropdown(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.relationshipDropdown)
  }

  get genderDropdown(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.genderDropdown)
  }

  get professionDropdown(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.professionDropdown)
  }

  get maritalStatusDropdown(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.maritalStatusDropdown)
  }

  get dateOfBirthInput(): Locator {
    return this.page.locator(FAMILY_MEMBERS_SELECTORS.dateOfBirthInput)
  }

  get submitButton(): Locator {
    return this.page.getByRole('main').getByRole('button', {
      name: FAMILY_MEMBERS_SELECTORS.submitButton,
      exact: true,
    })
  }

  /** The member whose row shows this name. */
  memberPanelByName(name: string): Locator {
    return this.memberPanels.filter({ hasText: name }).first()
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/clients/${this.clientId}/family-members`)
    )
  }

  /**
   * Opens the add form and waits for the options of its selects. They
   * come in a request of their own, after the form is shown.
   */
  async openAddForm(): Promise<void> {
    const template = this.page.waitForResponse(
      response =>
        response.url().includes(FAMILY_MEMBERS_SELECTORS.templateRequestPath) &&
        response.request().method() === 'GET',
      { timeout: 30000 }
    )
    await this.page.goto(ROUTES.clientFamilyMemberAdd(this.clientId))
    await (await template).finished()
    await this.waitForVisible(this.firstNameInput, 30000)
  }

  /**
   * The option labels of one of the selects, in the order shown. Empty
   * when the tenant has no code values for it.
   */
  async getDropdownOptions(dropdown: Locator): Promise<string[]> {
    await dropdown.click()
    await expect(dropdown).toHaveAttribute('aria-expanded', 'true')
    const labels = await this.page.getByRole('option').allInnerTexts()
    await this.page.keyboard.press('Escape')
    await expect(dropdown).toHaveAttribute('aria-expanded', 'false')
    return labels.map(label => label.trim())
  }

  async fillForm(data: FamilyMemberFormData): Promise<void> {
    await this.firstNameInput.fill(data.firstName)
    await this.lastNameInput.fill(data.lastName)
    await fillIfVisible(this.middleNameInput, data.middleName)
    await fillIfVisible(this.qualificationInput, data.qualification)
    await this.ageInput.fill(data.age ?? DEFAULT_AGE)

    if (data.relationship) {
      await selectOption(
        this.page,
        this.relationshipDropdown,
        data.relationship
      )
    }
    if (data.gender) {
      await selectOption(this.page, this.genderDropdown, data.gender)
    }
    if (data.profession) {
      await selectOption(this.page, this.professionDropdown, data.profession)
    }
    if (data.maritalStatus) {
      await selectOption(
        this.page,
        this.maritalStatusDropdown,
        data.maritalStatus
      )
    }
    await fillDateField(
      this.dateOfBirthInput,
      data.dateOfBirth ?? DEFAULT_DATE_OF_BIRTH
    )
  }

  /** Submits the add or edit form and waits for the list. */
  async submitForm(): Promise<void> {
    await expect(this.submitButton).toBeEnabled({ timeout: 15000 })
    await this.submitButton.click()
    await this.page.waitForURL(
      url => appRoutePath(url) === ROUTES.clientFamilyMembers(this.clientId),
      { timeout: 30000 }
    )
  }

  /**
   * Nothing to expand here. Kept so that callers written for the Angular
   * panels work: it waits for the member's row and its buttons.
   */
  async expandMember(name: string): Promise<void> {
    const row = this.memberPanelByName(name)
    await expect(row).toBeVisible({ timeout: 30000 })
    await expect(
      row.getByRole('button', {
        name: FAMILY_MEMBERS_SELECTORS.deleteButton,
        exact: true,
      })
    ).toBeVisible({ timeout: 15000 })
  }

  /**
   * Opens the edit form of a member and waits until it shows the
   * member. The form is filled after it appears, and what is typed
   * before that is overwritten.
   */
  async openEditForm(name: string): Promise<void> {
    await this.expandMember(name)
    await this.memberPanelByName(name)
      .getByRole('button', {
        name: FAMILY_MEMBERS_SELECTORS.editButton,
        exact: true,
      })
      .click()
    await this.page.waitForURL(/\/edit$/, { timeout: 30000 })
    await this.waitForVisible(this.firstNameInput, 30000)
    await expect(this.firstNameInput).not.toHaveValue('', { timeout: 30000 })
  }

  /**
   * Deletes a member. The app asks in a browser confirm and then reloads
   * the list. The confirm must come: without it this method fails.
   */
  async deleteMember(name: string): Promise<void> {
    await this.expandMember(name)
    const row = this.memberPanelByName(name)
    // The click does not return while the confirm is open, so the confirm
    // is waited for and accepted alongside it.
    await Promise.all([
      this.page
        .waitForEvent('dialog', { timeout: 15000 })
        .then(dialog => dialog.accept()),
      row
        .getByRole('button', {
          name: FAMILY_MEMBERS_SELECTORS.deleteButton,
          exact: true,
        })
        .click(),
    ])
    await expect(row).toBeHidden({ timeout: 30000 })
  }
}
