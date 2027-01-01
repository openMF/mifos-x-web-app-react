/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import defaultHome from '@/assets/images/default_home.png'
import { useAppSelector } from '@/app/hook'
import { getSignedInUser, getTenantId } from '@/lib/http-client'
import { hasShownHomeWarning, markHomeWarningShown } from '@/lib/home-warning'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Gauge } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import ActivitySearch from './ActivitySearch'

// Include tenant images in Vite's build, including their hashed asset URLs.
const tenantImages = import.meta.glob<string>(
  '../../assets/images/*_home.png',
  {
    eager: true,
    query: '?url',
    import: 'default',
  }
)

const Home = () => {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const user = useAppSelector(state => state.auth.user)
  const username = user?.username ?? getSignedInUser()?.username ?? ''
  const tenant = getTenantId()
  const tenantName = tenant.charAt(0).toUpperCase() + tenant.slice(1)
  const image =
    tenantImages[`../../assets/images/${tenant}_home.png`] ?? defaultHome
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const [warningOpen, setWarningOpen] = useState(() => !hasShownHomeWarning())

  useEffect(() => {
    markHomeWarningShown()
  }, [])

  return (
    <div className="relative min-h-screen bg-gray-50 dark:bg-zinc-900 px-4 flex flex-col items-center justify-start pt-24">
      <AlertDialog open={warningOpen} onOpenChange={setWarningOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('home.warningTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('home.warningMessage')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>{t('home.warningAction')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <h1 className="absolute top-6 left-6 text-lg sm:text-xl font-semibold text-gray-700 dark:text-gray-100">
        {t('home.welcome', { username, tenant: tenantName })}
      </h1>

      <img
        src={failedImage === image ? defaultHome : image}
        onError={() => setFailedImage(image)}
        alt={t('home.imageAlt', { tenant: tenantName })}
        className="h-28 sm:h-36 md:h-40 mt-10 mb-6 drop-shadow-lg"
      />

      <div className="w-full max-w-xl px-2">
        <ActivitySearch />
      </div>

      <Button
        className="flex items-center gap-2 mt-6 px-4 sm:px-6 py-2 bg-[#76C47A] hover:bg-[#22B24C] text-white rounded-lg shadow transition cursor-pointer text-sm sm:text-base"
        onClick={() => navigate('/dashboard')}
      >
        <Gauge className="w-4 h-4 sm:w-5 sm:h-5" />
        {t('nav.dashboard')}
      </Button>
    </div>
  )
}

export default Home
