/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState, useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { loginUser, RENEW_PASSWORD, TWO_FACTOR } from '@/pages/login/loginSlice'
import { type RootState, type AppDispatch } from '@/app/store'

import mainImg from '@/assets/images/cover_image_resized.webp'
import mifosLogoLight from '@/assets/images/mifos_lg-logo.png'
import mifosLogoDark from '@/assets/images/image-removebg-preview-transparent.png'

import { Sun, Moon, Eye, EyeOff } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation, Trans } from 'react-i18next'
import { LanguageSwitcher } from '@/components/custom/language-switcher/LanguageSwitcher'
import { envConfig } from '@/lib/env-config'
import {
  getServerUrl,
  getTenantId,
  getTenantOptions,
  setTenantId,
} from '@/lib/http-client'
import { isOidcUsable } from '@/lib/oidc-config'
import OidcLoginButton from '@/pages/login/OidcLoginButton'
import ConnectionDetails from '@/pages/login/ConnectionDetails'
import { useTheme } from '@/hooks/use-theme'

const Login = () => {
  const navigate = useNavigate()
  const location = useLocation()
  // Set by the OIDC callback route when the code exchange fails.
  const oidcError = (location.state as { oidcError?: boolean } | null)
    ?.oidcError
  const { t } = useTranslation(['auth', 'common'])
  const { user } = useSelector((state: RootState) => state.auth)

  // Fineract enforces exactly one authentication scheme per server
  // (SecurityValidationConfig refuses to start with both basicauth and oauth2
  // enabled), so a deployment configured for OIDC cannot accept a password
  // sign-in at all. Offer one or the other, never both.
  const oidcOnly = isOidcUsable()

  useEffect(() => {
    if (user) {
      navigate('/home')
    }
  }, [user, navigate])

  const dispatch = useDispatch<AppDispatch>()
  const { loading, error } = useSelector((state: RootState) => state.auth)

  const [form, setForm] = useState({ username: '', password: '' })
  const isDockerProxy = !envConfig.apiUrl
  const [server, setServer] = useState(() => {
    if (isDockerProxy) return ''
    return localStorage.getItem('mifosServer') || 'https://localhost:8443'
  })
  const tenantOptions = getTenantOptions()
  const [tenant, setTenant] = useState(() => {
    // The tenant last signed in to, unless this deployment no longer offers it.
    const stored = getTenantId()
    return tenantOptions.includes(stored) ? stored : tenantOptions[0]
  })
  // Where a sign-in would go right now: behind the Docker/nginx or Vite proxy
  // that is this page's own origin, otherwise the server chosen above.
  const connectionServer = isDockerProxy
    ? window.location.origin
    : server.trim().replace(/\/+$/, '')
  const [showPassword, setShowPassword] = useState(false)
  // Asks Fineract for its longer-lived two-factor token.
  const [rememberMe, setRememberMe] = useState(false)

  // A field only complains once the user has been in it, as in the Angular
  // web app, so the page does not open showing two errors.
  const [touched, setTouched] = useState({ username: false, password: false })

  const minPasswordLength = envConfig.minPasswordLength
  const usernameProblem = form.username.trim()
    ? null
    : t('auth:login.usernameRequired')
  const passwordProblem = !form.password
    ? t('auth:login.passwordRequired')
    : form.password.length < minPasswordLength
      ? t('auth:login.passwordTooShort', { min: minPasswordLength })
      : null
  const canSubmit = !usernameProblem && !passwordProblem
  const usernameError = touched.username ? usernameProblem : null
  const passwordError = touched.password ? passwordProblem : null

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setTouched({ ...touched, [e.target.name]: true })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // The button is disabled, but Enter in a field can still submit.
    if (!canSubmit) {
      setTouched({ username: true, password: true })
      return
    }
    if (!isDockerProxy) {
      localStorage.setItem('mifosServer', server)
    }
    setTenantId(tenant)
    const result = await dispatch(loginUser({ ...form, rememberMe }))
    if (loginUser.rejected.match(result)) {
      if (result.payload === RENEW_PASSWORD) navigate('/renew-password')
      if (result.payload === TWO_FACTOR) navigate('/two-factor')
    }
  }

  const handleServerChange = (value: string) => {
    setServer(value)
  }

  const handleTenantChange = (value: string) => {
    setTenant(value)
  }

  const { isDark: darkThemeActive, setTheme } = useTheme()

  const toggleTheme = () => {
    setTheme(darkThemeActive ? 'light' : 'dark')
  }

  return (
    <div className="flex flex-col lg:flex-row min-h-screen w-full">
      <div className="relative hidden lg:flex lg:w-[70%] h-[400px] lg:h-auto">
        <img
          src={mainImg}
          alt="mainImg"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-black opacity-60"></div>
        <div className="absolute inset-0 flex flex-col justify-center text-white z-10 px-8 lg:px-16">
          <h1 className="text-4xl lg:text-6xl font-bold mb-4">Mifos X</h1>
          <p className="text-lg lg:text-2xl max-w-[100%]">
            <Trans
              i18nKey="hero.description"
              ns="auth"
              components={{
                mifosLink: (
                  <a href="https://mifos.org/" className="underline" />
                ),
                communityLink: (
                  <a
                    href="https://mifos.org/resources/community/"
                    className="underline"
                  />
                ),
              }}
            />{' '}
            <a
              href="https://mifos.org/take-action/volunteer/"
              className="underline"
            >
              {t('auth:hero.getInvolved')}
            </a>
          </p>
        </div>
      </div>

      <div className="flex flex-col w-full min-h-screen lg:w-[30%] bg-white dark:bg-zinc-900 px-4 py-6 sm:px-10 justify-between">
        <div className="lg:h-[10%] flex flex-wrap gap-2 text-center justify-center">
          {!isDockerProxy && (
            <Select value={server} onValueChange={handleServerChange}>
              <SelectTrigger className="w-[160px]">
                <Label className=" text-zinc-900 dark:text-white">
                  {t('auth:login.server')}
                </Label>
                <SelectValue placeholder="https://localhost:8443" />
              </SelectTrigger>
              <SelectContent className="dark:bg-zinc-800 dark:text-white">
                <SelectGroup>
                  <SelectItem value="https://sandbox.mifos.community">
                    https://sandbox.mifos.community
                  </SelectItem>
                  <SelectItem value="https://demo.mifos.community">
                    https://demo.mifos.community
                  </SelectItem>
                  <SelectItem value="https://localhost:8443">
                    https://localhost:8443
                  </SelectItem>
                  <SelectItem value="http://localhost:4200">
                    http://localhost:4200
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          )}

          <LanguageSwitcher className="w-[140px] dark:bg-zinc-800 dark:text-white" />

          <Button onClick={toggleTheme} variant="outline">
            {!darkThemeActive ? (
              <Moon className="w-5 h-5" />
            ) : (
              <Sun className="w-5 h-5" />
            )}
          </Button>
        </div>

        <div className="lg:h-[90%] flex flex-col items-center w-full max-w-md mx-auto">
          <img
            src={darkThemeActive ? mifosLogoDark : mifosLogoLight}
            alt="mifosLogo"
            className="h-[130px] m-6"
          />

          <Select value={tenant} onValueChange={handleTenantChange}>
            <SelectTrigger className="w-full max-w-xs">
              <Label className="text-zinc-900 dark:text-white">
                {t('auth:login.tenant')}
              </Label>
              <SelectValue placeholder="Default" />
            </SelectTrigger>
            <SelectContent className="dark:bg-zinc-800 dark:text-white">
              <SelectGroup>
                {tenantOptions.map(option => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          {!oidcOnly && (
            <form
              onSubmit={handleSubmit}
              className="w-full max-w-xs flex flex-col items-center mt-6"
            >
              <div className="w-full mb-4">
                <Input
                  name="username"
                  value={form.username}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  type="text"
                  placeholder={t('auth:login.username')}
                  aria-invalid={usernameError ? true : undefined}
                  aria-describedby={
                    usernameError ? 'login-username-error' : undefined
                  }
                  className="dark:bg-zinc-800 dark:text-white"
                />
                {usernameError && (
                  <p
                    id="login-username-error"
                    className="mt-2 text-sm text-red-600"
                  >
                    {usernameError}
                  </p>
                )}
              </div>

              <div className="w-full mb-4">
                <div className="relative w-full">
                  <Input
                    name="password"
                    value={form.password}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    type={showPassword ? 'text' : 'password'}
                    placeholder={t('auth:login.password')}
                    aria-invalid={passwordError ? true : undefined}
                    aria-describedby={
                      passwordError ? 'login-password-error' : undefined
                    }
                    className="dark:bg-zinc-800 dark:text-white pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                    onClick={() => setShowPassword(!showPassword)}
                    onMouseDown={e => e.preventDefault()}
                    aria-label={
                      showPassword
                        ? t('auth:login.hidePassword')
                        : t('auth:login.showPassword')
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4 text-zinc-500" />
                    ) : (
                      <Eye className="h-4 w-4 text-zinc-500" />
                    )}
                  </Button>
                </div>
                {passwordError && (
                  <p
                    id="login-password-error"
                    className="mt-2 text-sm text-red-600"
                  >
                    {passwordError}
                  </p>
                )}
              </div>

              <div className="flex items-center space-x-2 mb-4">
                <Checkbox
                  id="terms"
                  checked={rememberMe}
                  onCheckedChange={checked => setRememberMe(checked === true)}
                />
                <label htmlFor="terms" className="text-base dark:text-white">
                  {t('auth:login.rememberMe')}
                </label>
              </div>

              {error && (
                <p className="text-red-500 text-sm">{t('auth:login.error')}</p>
              )}

              <Button
                type="submit"
                className="w-full text-base bg-sky-600 hover:bg-sky-700 cursor-pointer"
                disabled={loading || !canSubmit}
              >
                {loading ? t('auth:login.submitting') : t('auth:login.submit')}
              </Button>
            </form>
          )}

          {oidcOnly && (
            <div className="w-full max-w-xs flex flex-col items-center">
              <OidcLoginButton callbackFailed={oidcError} />
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3 mt-4">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="cursor-pointer">
                  {t('common:nav.resources')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="dark:bg-zinc-800 dark:text-white ">
                <DropdownMenuGroup>
                  <DropdownMenuItem className="cursor-pointer">
                    {' '}
                    <a href="https://mifosforge.jira.com/wiki/spaces/docs/pages/52035622/User+Manual">
                      {t('common:nav.userManual')}
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer">
                    <a href="https://cwiki.apache.org/confluence/display/FINERACT/Apache+Fineract+1.0+Functional+Specifications">
                      {t('common:nav.functionalSpecifications')}
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer">
                    <a href="https://cwiki.apache.org/confluence/display/FINERACT/Contributor%27s+Zone">
                      {t('common:nav.developerZone')}
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="cursor-pointer">
                  {t('common:nav.community')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="dark:bg-zinc-800 dark:text-white">
                <DropdownMenuGroup>
                  <DropdownMenuItem className="cursor-pointer">
                    <a href="https://groups.google.com/g/mifosusers">
                      {t('common:nav.userGroup')}
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer">
                    <a href="https://groups.google.com/g/mifosdeveloper">
                      {t('common:nav.developerGroup')}
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer">
                    <a href="https://mifos.org/resources/community/communications/#mifos-irc">
                      {t('common:nav.irc')}
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="cursor-pointer">
                  {t('common:nav.contribute')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="dark:bg-zinc-800 dark:text-white">
                <DropdownMenuGroup>
                  <DropdownMenuItem className="cursor-pointer">
                    <a href="https://mifosforge.jira.com/wiki/spaces/MDZ/pages/92012624/Key+Design+Principles">
                      {t('common:nav.keyDesignPrinciples')}
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer">
                    <a href="https://sourceforge.net/projects/mifos/">
                      {t('common:nav.workingWithCode')}
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer">
                    <a href="https://mifos.org/take-action/donate-now/">
                      {t('common:nav.donate')}
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Single sign-on does not save the choices above: the callback
            signs in to the stored or configured server and tenant, so the
            card shows those. */}
        <ConnectionDetails
          server={oidcOnly ? getServerUrl() : connectionServer}
          tenant={oidcOnly ? getTenantId() : tenant}
        />
      </div>
    </div>
  )
}

export default Login
