/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Button } from '@/components/ui/button'
import { useNavigate } from 'react-router-dom'

interface Tabs {
  label: string
  href: string
}

interface TabsProps {
  tabs: Tabs[]
}

const AppTabs = ({ tabs }: TabsProps) => {
  const navigate = useNavigate()

  return (
    // wraps onto a second row when there are more tabs than fit, like a loan with many tabs
    <div className="bg-gray-200 min-h-10 flex flex-wrap justify-around items-center gap-x-4 px-4 text-sm font-medium text-gray-600">
      {tabs.map(tab => {
        return (
          <Button
            key={tab.href}
            variant="ghost"
            onClick={() => navigate(`/${tab.href}`)}
            className=" hover:bg-transparent dark:hover:bg-transparent border-transparent hover:border-black hover:text-black cursor-pointer"
          >
            {tab.label}
          </Button>
        )
      })}
    </div>
  )
}

export default AppTabs
