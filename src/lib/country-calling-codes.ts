/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { COUNTRY_CODES } from '@/lib/oidc-user-constants'

/** A country's dialing code, keyed by its ISO 3166-1 alpha-2 code. */
export interface CountryCallingCode {
  /** Unique, so it is the option value: several countries share a code. */
  isoCode: string
  /** Includes the leading '+'. */
  dialCode: string
}

/** The country list shared with the user forms, without its repeated entry. */
export const COUNTRY_CALLING_CODES: CountryCallingCode[] = COUNTRY_CODES.reduce<
  CountryCallingCode[]
>((codes, country) => {
  if (!codes.some(code => code.isoCode === country.key)) {
    codes.push({ isoCode: country.key, dialCode: country.code })
  }
  return codes
}, [])

/**
 * The countries whose numbers in national format start with 0, which must
 * not follow the dialing code: GB's 07700900123 is +447700900123, not
 * +4407700900123.
 */
const ZERO_TRUNK_PREFIX = [
  'AE',
  'AF',
  'AL',
  'AM',
  'AR',
  'AT',
  'AU',
  'AZ',
  'BA',
  'BD',
  'BE',
  'BG',
  'BO',
  'BR',
  'CH',
  'CN',
  'CO',
  'CU',
  'DE',
  'DZ',
  'EG',
  'ET',
  'FI',
  'FR',
  'GB',
  'GE',
  'GH',
  'HR',
  'ID',
  'IE',
  'IL',
  'IN',
  'IQ',
  'IR',
  'JO',
  'JP',
  'KE',
  'KG',
  'KH',
  'KR',
  'LB',
  'LK',
  'LY',
  'MA',
  'MC',
  'MD',
  'MK',
  'MN',
  'MY',
  'NG',
  'NL',
  'NP',
  'NZ',
  'PE',
  'PH',
  'PK',
  'PY',
  'RO',
  'RS',
  'SA',
  'SE',
  'SI',
  'SK',
  'TH',
  'TR',
  'TW',
  'UA',
  'UG',
  'UY',
  'VE',
  'VN',
  'YE',
  'ZA',
  'ZM',
  'ZW',
]

/**
 * National trunk prefixes, by ISO code, for every country in the list that
 * has one, from libphonenumber's metadata (`nationalPrefix`, and
 * `nationalPrefixForParsing` where a country accepts more than one).
 * Countries without one, such as Italy, Spain and Mexico, are left out, so
 * their numbers are kept as typed: an Italian number keeps its leading 0
 * after +39. The Angular web app's shorter list still strips a 0 for Italy
 * and Mexico, so the two apps store different numbers for those countries.
 * The order written here does not matter: `stripTrunkPrefix` tries the
 * longest prefix first.
 */
const NATIONAL_TRUNK_PREFIXES: Record<string, string[]> = {
  ...Object.fromEntries(ZERO_TRUNK_PREFIX.map(isoCode => [isoCode, ['0']])),
  BY: ['80', '8', '0'],
  CA: ['1'],
  HU: ['06'],
  LT: ['0', '8'],
  RU: ['8'],
  US: ['1'],
}

/**
 * National numbers that carry more than a trunk prefix, from libphonenumber's
 * `nationalPrefixForParsing` and `nationalPrefixTransformRule`. In Brazil a
 * number can be dialled with a carrier code after the 0 (or 90): 0 21
 * 11987654321 is carrier 21 and +55 11987654321, so both are dropped. The
 * length of what follows tells the two apart: 0 21 987654321 is the area
 * code 21, not a carrier.
 */
const NATIONAL_NUMBER_RULES: Record<string, RegExp> = {
  BR: /^(?:0|90)(?:1[245]|2[1-35]|31|4[13]|[56]5|99)(\d{10,11})$/,
}

/** The dialing code for an ISO country code, or '' when it is unknown. */
export const dialCodeForIsoCode = (isoCode?: string): string =>
  COUNTRY_CALLING_CODES.find(code => code.isoCode === isoCode)?.dialCode ?? ''

/**
 * Joins the picked country's dialing code and the number typed next to it
 * into the one `mobileNo` Fineract stores, as the Angular web app does. With
 * no country picked, or a number that already starts with '+', the number is
 * sent as typed.
 */
export const composeMobileNumber = (
  isoCode?: string,
  localNumber?: string
): string => {
  const number = (localNumber ?? '').trim()
  if (!number || number.startsWith('+')) return number
  const dialCode = dialCodeForIsoCode(isoCode)
  if (!dialCode) return number
  const rule = isoCode ? NATIONAL_NUMBER_RULES[isoCode] : undefined
  const ruleMatch = rule?.exec(number)
  if (ruleMatch) return `${dialCode}${ruleMatch[1]}`
  const prefixes = isoCode ? NATIONAL_TRUNK_PREFIXES[isoCode] : undefined
  return `${dialCode}${stripTrunkPrefix(number, prefixes)}`
}

/**
 * Drops the longest of the prefixes the number starts with. Trying the
 * longest first means Belarus's 80 wins over 8 whatever order the prefixes
 * are written in: 80291234567 is 291234567, not 0291234567.
 */
export const stripTrunkPrefix = (
  number: string,
  prefixes: string[] = []
): string => {
  const prefix = [...prefixes]
    .sort((a, b) => b.length - a.length)
    .find(candidate => number.startsWith(candidate))
  return prefix ? number.slice(prefix.length) : number
}

/** The country's name in the given language, or its code if unknown. */
export const countryName = (isoCode: string, locale: string): string => {
  try {
    return (
      new Intl.DisplayNames([locale], { type: 'region' }).of(isoCode) ?? isoCode
    )
  } catch {
    return isoCode
  }
}
