/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  Bike,
  Building2,
  Car,
  CreditCard,
  Gauge,
  Gem,
  GraduationCap,
  House,
  Landmark,
  MonitorSmartphone,
  ReceiptText,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Users,
  Wallet,
  Wheat,
  type LucideIcon,
} from 'lucide-react'

/** Groups the landing page filters the cards by. */
export type TemplateCategory =
  | 'retail'
  | 'vehicle'
  | 'secured'
  | 'groupAgri'
  | 'creditBusiness'

export const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  'retail',
  'vehicle',
  'secured',
  'groupAgri',
  'creditBusiness',
]

/** Key of a card under `loanProductTemplates.cards` in the products catalogue. */
export type CardId =
  | 'customAdvanced'
  | 'personal'
  | 'twoWheeler'
  | 'jlg'
  | 'education'
  | 'home'
  | 'mortgage'
  | 'agriculture'
  | 'auto'
  | 'gold'
  | 'consumerDurable'
  | 'loanAgainstSecurities'
  | 'creditCardEmi'
  | 'bnpl'
  | 'invoiceDiscounting'
  | 'merchantCashAdvance'
  | 'lineOfCredit'

export interface ProductCard {
  id: CardId
  icon: LucideIcon
  /** `upcoming` cards are shown but cannot be opened. */
  status: 'active' | 'upcoming'
  /**
   * Absent only for Custom/Advanced: it is not a kind of loan but the
   * full-control mode, so it is pinned first and shown under "All" only.
   */
  category?: TemplateCategory
  /**
   * Path segment of the template's wizard under
   * `/products/loan-products/create`. Absent for cards no template exists for.
   */
  route?: string
}

/**
 * The cards of the Angular web app's loan product landing page, in the same
 * order. A template's card turns `active` once its wizard is ported.
 */
export const PRODUCT_CARDS: readonly ProductCard[] = [
  {
    id: 'customAdvanced',
    icon: SlidersHorizontal,
    status: 'upcoming',
    route: 'custom-advanced',
  },
  {
    id: 'personal',
    icon: Wallet,
    status: 'upcoming',
    category: 'retail',
    route: 'personal-loan',
  },
  {
    id: 'twoWheeler',
    icon: Bike,
    status: 'upcoming',
    category: 'vehicle',
    route: 'two-wheeler-loan',
  },
  {
    id: 'jlg',
    icon: Users,
    status: 'upcoming',
    category: 'groupAgri',
    route: 'jlg-loan',
  },
  {
    id: 'education',
    icon: GraduationCap,
    status: 'upcoming',
    category: 'retail',
    route: 'education-loan',
  },
  {
    id: 'home',
    icon: House,
    status: 'upcoming',
    category: 'secured',
    route: 'home-loan',
  },
  {
    id: 'mortgage',
    icon: Building2,
    status: 'upcoming',
    category: 'secured',
    route: 'mortgage-loan',
  },
  {
    id: 'agriculture',
    icon: Wheat,
    status: 'upcoming',
    category: 'groupAgri',
    route: 'agriculture-loan',
  },
  {
    id: 'auto',
    icon: Car,
    status: 'upcoming',
    category: 'vehicle',
    route: 'auto-loan',
  },
  {
    id: 'gold',
    icon: Gem,
    status: 'upcoming',
    category: 'secured',
    route: 'gold-loan',
  },
  {
    id: 'consumerDurable',
    icon: MonitorSmartphone,
    status: 'upcoming',
    category: 'vehicle',
    route: 'consumer-durable-loan',
  },
  {
    id: 'loanAgainstSecurities',
    icon: Landmark,
    status: 'upcoming',
    category: 'secured',
    route: 'loan-against-securities',
  },
  {
    id: 'creditCardEmi',
    icon: CreditCard,
    status: 'upcoming',
    category: 'creditBusiness',
    route: 'credit-card-emi-loan',
  },
  {
    id: 'bnpl',
    icon: ShoppingCart,
    status: 'upcoming',
    category: 'retail',
    route: 'bnpl-loan',
  },
  {
    id: 'invoiceDiscounting',
    icon: ReceiptText,
    status: 'upcoming',
    category: 'creditBusiness',
  },
  {
    id: 'merchantCashAdvance',
    icon: Store,
    status: 'upcoming',
    category: 'creditBusiness',
  },
  {
    id: 'lineOfCredit',
    icon: Gauge,
    status: 'upcoming',
    category: 'creditBusiness',
  },
]

/**
 * Translation key of a card's name or description. Typed as the union of the
 * real keys, so the typed `t` accepts it and a missing card text fails to
 * compile.
 */
export type CardTextKey =
  `loanProductTemplates.cards.${CardId}.${'name' | 'description'}`

export const cardTextKey = (
  id: CardId,
  part: 'name' | 'description'
): CardTextKey => `loanProductTemplates.cards.${id}.${part}`

/**
 * Whether any template can be opened. The Loan Products list offers
 * "Create Loan Product (Convenient)" only then, so nobody lands on a page of
 * cards that are all upcoming.
 */
export const hasActiveTemplate = (
  cards: readonly ProductCard[] = PRODUCT_CARDS
) => cards.some(card => card.status === 'active')
