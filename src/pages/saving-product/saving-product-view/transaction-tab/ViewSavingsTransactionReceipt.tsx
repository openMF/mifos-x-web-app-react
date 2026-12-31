/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'

import { useSavingsAccountPath } from '../../saving-account-actions/useSavingsAccountPath'
import { fetchPdfReport, usePdfUrl } from './savings-report'
import { fetchSavingsTransaction } from './savings-transactions'

const ViewSavingsTransactionReceipt = () => {
  const { accountId, transactionId } = useParams()
  const { t } = useTranslation('savings')
  const navigate = useNavigate()
  const accountPath = useSavingsAccountPath()
  const [pdf, setPdf] = useState<Blob | null>(null)
  const [failed, setFailed] = useState(false)
  const url = usePdfUrl(pdf)

  useEffect(() => {
    let active = true
    setPdf(null)
    setFailed(false)
    // The report takes only the transaction id, so first make sure that the
    // transaction belongs to the account shown above the receipt.
    fetchSavingsTransaction(Number(accountId), Number(transactionId))
      .then(transaction => {
        if (
          transaction.accountId != null &&
          transaction.accountId !== Number(accountId)
        ) {
          throw new Error('The transaction belongs to another account')
        }
        return fetchPdfReport('Savings Transaction Receipt', {
          R_transactionId: String(transactionId),
        })
      })
      .then(result => {
        if (active) setPdf(result)
      })
      .catch(e => {
        console.error('savings transaction receipt failed', e)
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [accountId, transactionId])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">
          {t('transactions.receiptTitle', { id: transactionId })}
        </h3>
        <Button
          variant="outline"
          onClick={() => navigate(`${accountPath}/transactions`)}
        >
          {t('transactions.back')}
        </Button>
      </div>
      {failed ? (
        <div role="alert">
          <ErrorMessage>{t('transactions.receiptFailed')}</ErrorMessage>
        </div>
      ) : url ? (
        <iframe
          title={t('transactions.receiptTitle', { id: transactionId })}
          src={url}
          className="h-[750px] w-full border-0"
        />
      ) : (
        <p>{t('transactions.loading')}</p>
      )}
    </div>
  )
}

export default ViewSavingsTransactionReceipt
