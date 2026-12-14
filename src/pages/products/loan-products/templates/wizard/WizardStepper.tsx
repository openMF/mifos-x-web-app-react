/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, Check, Pencil } from 'lucide-react'

import { AnimatedStepContent } from '@/components/custom/multi-step-form/MultiStepForm'
import { cn } from '@/lib/utils'
import type { StepId } from '../config/steps'
import type { StepStatus } from './selectors'

export interface WizardStepView {
  id: StepId
  title: string
  status: StepStatus
  content: ReactNode
}

interface WizardStepperProps {
  steps: readonly WizardStepView[]
  currentStepId: StepId
  onSelect: (id: StepId) => void
  /** The buttons under the open step. */
  footer: (index: number) => ReactNode
}

const ACCENT = '#2081C3'

const StatusIcon = ({ status }: { status: StepStatus }) => {
  if (status === 'done') return <Check className="h-3.5 w-3.5" />
  if (status === 'attention') return <AlertCircle className="h-4 w-4" />
  return <Pencil className="h-3 w-3" />
}

/**
 * The wizard's steps, any of which can be opened at any time, in the look of
 * the Classic `MultiStepForm`. It holds no state: the open step and each
 * step's status come from the wizard.
 */
const WizardStepper = ({
  steps,
  currentStepId,
  onSelect,
  footer,
}: WizardStepperProps) => {
  const { t } = useTranslation('products')
  const baseId = useId()
  const headers = useRef(new Map<StepId, HTMLButtonElement>())
  const firstRender = useRef(true)

  // Focus follows the open step, so keyboard and screen reader users land
  // on it; not on the first render, which would pull the page down
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    headers.current.get(currentStepId)?.focus()
  }, [currentStepId])

  return (
    <div className="w-full">
      {steps.map((step, index) => {
        const isOpen = step.id === currentStepId
        const done = step.status === 'done'
        const attention = step.status === 'attention'
        const color = attention
          ? '#dc2626'
          : done || isOpen
            ? ACCENT
            : '#9ca3af'
        const panelId = `${baseId}-${step.id}`

        return (
          <div key={step.id} className="border-b last:border-b-0">
            <button
              type="button"
              ref={node => {
                if (node) headers.current.set(step.id, node)
                else headers.current.delete(step.id)
              }}
              onClick={() => onSelect(step.id)}
              aria-expanded={isOpen}
              aria-controls={panelId}
              aria-label={t(
                `loanProductTemplates.wizard.status.${step.status}`,
                {
                  step: step.title,
                }
              )}
              className={cn(
                'flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-200 hover:bg-muted/20',
                isOpen && 'bg-muted/40'
              )}
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border-2 transition-all duration-300"
                style={{
                  backgroundColor: done ? ACCENT : 'transparent',
                  borderColor: color,
                  color: done ? '#fff' : color,
                }}
              >
                <StatusIcon status={step.status} />
              </span>
              <span
                aria-hidden="true"
                className="text-sm font-semibold uppercase tracking-wide"
                style={{
                  color: attention || done || isOpen ? color : '#6b7280',
                }}
              >
                {step.title}
              </span>
            </button>

            {/* A closed step stays mounted, keeping what was typed; inert
                keeps its fields out of the tab order */}
            <div
              id={panelId}
              role="region"
              aria-label={step.title}
              inert={!isOpen}
            >
              <AnimatedStepContent isOpen={isOpen}>
                <div className="px-6 py-5">
                  {step.content}
                  {footer(index)}
                </div>
              </AnimatedStepContent>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default WizardStepper
