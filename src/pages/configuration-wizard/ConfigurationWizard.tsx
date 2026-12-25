/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Navigate } from 'react-router-dom'

import { useWizardRun } from './use-wizard-run'
import { WizardOverviewView } from './WizardOverviewView'
import { WizardStepView } from './WizardStepView'
import { WizardSummaryView } from './WizardSummaryView'

/**
 * Route coordinator for `/configuration-wizard` overview, step, and summary views.
 */
const ConfigurationWizard = () => {
  const wizard = useWizardRun()

  if (wizard.redirectToOverview) {
    return <Navigate to="/configuration-wizard" replace />
  }

  if (wizard.activeStep) {
    return (
      <WizardStepView
        step={wizard.activeStep}
        headingRef={wizard.headingRef}
        wizardState={wizard.wizardState}
        can={wizard.can}
        isSavedView={wizard.isSavedView}
        postSave={wizard.postSave}
        visitKey={wizard.visitKey}
        officeLoadStatus={wizard.officeLoadStatus}
        hasOfficeRetry={wizard.hasOfficeRetry()}
        formCallbacks={wizard.buildFormCallbacks(wizard.activeStep)}
        currencyCallbacks={wizard.buildCurrencyCallbacks(wizard.activeStep)}
        onRetryOfficeLoad={wizard.retryOfficeLoad}
        onRecheckOffices={wizard.handleRecheckOffices}
        onOpenStep={wizard.openStep}
        onReturnToOverview={wizard.returnToOverview}
      />
    )
  }

  if (wizard.isSummaryRoute && wizard.allResolved) {
    return (
      <WizardSummaryView
        headingRef={wizard.headingRef}
        wizardState={wizard.wizardState}
        stepErrors={wizard.stepErrors}
        can={wizard.can}
        onBackToOverview={() => wizard.returnToOverview()}
      />
    )
  }

  return (
    <WizardOverviewView
      headingRef={wizard.headingRef}
      wizardState={wizard.wizardState}
      can={wizard.can}
      firstUnresolvedIndex={wizard.firstUnresolvedIndex}
      allResolved={wizard.allResolved}
      progressOptions={wizard.progressOptions}
      inFlightSteps={wizard.inFlightSteps}
      anyWriteInFlight={wizard.anyWriteInFlight}
      stepErrors={wizard.stepErrors}
      currencyNeedsErrorAck={wizard.currencyNeedsErrorAck}
      currencyNeedsReload={wizard.currencyNeedsReload}
      currencyWriteInFlight={wizard.currencyWriteInFlight}
      sessionResetNotice={wizard.sessionResetNotice}
      onOpenStep={step => wizard.openStep(step)}
      onKeepExisting={step => wizard.handleKeepExisting(step)}
      onRecheckOffices={wizard.handleRecheckOffices}
      onViewSummary={wizard.goToSummary}
    />
  )
}

export default ConfigurationWizard
