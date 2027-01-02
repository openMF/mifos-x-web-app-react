/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import Home from '@/pages/home/Home'
import Layout from '@/layout/Layout'
import Login from '@/pages/login/Login'
import Callback from '@/pages/login/Callback'
import { Fragment, lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoutes from './ProtectedRoutes'
import { RequirePermission } from '@/components/custom/permissions/PermissionGuard'
import { CONFIG_WIZARD_PERMISSION } from '@/lib/route-permissions'
import RenewPassword from '@/pages/login/RenewPassword'
import TwoFactorVerify from '@/pages/login/TwoFactorVerify'
import ChartOfAccounts from '@/pages/accounting/chart-of-accounts/ChartOfAccounts'
import ViewGlAccounts from '@/pages/accounting/chart-of-accounts/ViewGlAccounts'
import CreateGlAccounts from '@/pages/accounting/chart-of-accounts/CreateGlAccounts'
import EditGlAccounts from '@/pages/accounting/chart-of-accounts/EditGlAccounts'
import CreateJournalEntry from '@/pages/accounting/create-journal-entry/CreateJournalEntry'
import ViewJournalEntryTransaction from '@/pages/accounting/create-journal-entry/ViewJournalEntryTransaction'
import FrequentPostings from '@/pages/accounting/frequent-postings/FrequentPostings'
import Notifications from '@/pages/notifications/Notifications'
import Dashboard from '@/pages/home/dashboard/Dashboard'
import IndividualCollectionSheet from '@/pages/collections/IndividualCollectionSheet'
import Navigation from '@/pages/navigation/Navigation'
import CheckerInBoxAndTasks from '@/pages/tasks/checker-inbox-and-tasks/CheckerInBoxAndTasks'
import CheckerInboxContent from '@/pages/tasks/checker-inbox-and-tasks-tabs/checker-inbox/CheckerInbox'
import ClientApproval from '@/pages/tasks/checker-inbox-and-tasks-tabs/client-approval/ClientApproval'
import LoanApproval from '@/pages/tasks/checker-inbox-and-tasks-tabs/loan-approval/LoanApproval'
import LoanDisbursal from '@/pages/tasks/checker-inbox-and-tasks-tabs/loan-disbursal/LoanDisbursal'
import RescheduleLoan from '@/pages/tasks/checker-inbox-and-tasks-tabs/reschedule-loan/RescheduleLoan'
import Profile from '@/pages/profile/Profile'
import NotFound from '@/pages/not-found/NotFound'
import SearchResults from '@/pages/search/SearchResults'
import Settings from '@/pages/settings/Settings'
import Accounting from '@/pages/accounting/Accounting'
import MigrateOpeningBalances from '@/pages/accounting/MigrateOpeningBalances'
import SearchJournalEntry from '@/pages/accounting/create-journal-entry/SearchJournalEntry'
import AccountingRules from '@/pages/accounting/accounting-rules/AccountingRules'
import ViewAccountingRules from '@/pages/accounting/accounting-rules/ViewAccountingRules'
import Closure from '@/pages/accounting/closing-entries/Closure'
import CreateClosure from '@/pages/accounting/closing-entries/CreateClosure'
import ViewClosure from '@/pages/accounting/closing-entries/ViewClosure'
import EditClosure from '@/pages/accounting/closing-entries/EditClosure'
import FinancialActivityMappings from '@/pages/accounting/financial-activity-mappings/FinancialActivityMappings'
import CreateFinancialActivityMappings from '@/pages/accounting/financial-activity-mappings/CreateFinancialActivityMappings'
import ViewFinancialActivityMappings from '@/pages/accounting/financial-activity-mappings/ViewFinancialActivityMappings'
import EditFinancialActivityMappings from '@/pages/accounting/financial-activity-mappings/EditFinancialActivityMappings'
import PeriodicAccruals from '@/pages/accounting/periodic-accruals/PeriodicAccruals'
import ProvisioningEntries from '@/pages/accounting/provisioning-entries/ProvisioningEntries'
import CreateProvisioningEntry from '@/pages/accounting/provisioning-entries/CreateProvisioningEntry'
import ViewProvisioningEntry from '@/pages/accounting/provisioning-entries/ViewProvisioningEntry'
import Reports from '@/pages/reports/Reports'
import RunReports from '@/pages/reports/RunReports'
import Users from '@/pages/users/Users'
import ViewUsers from '@/pages/users/ViewUsers'
import CreateUsers from '@/pages/users/CreateUsers'
import EditUsers from '@/pages/users/EditUsers'
import OidcUsers from '@/pages/users/oidc/OidcUsers'
import OidcViewUser from '@/pages/users/oidc/OidcViewUser'
import OidcCreateUser from '@/pages/users/oidc/OidcCreateUser'
import OidcEditUser from '@/pages/users/oidc/OidcEditUser'
import { isOidcUsable } from '@/lib/oidc-config'
import Templates from '@/pages/templates/Templates'
import Organization from '@/pages/organization/Organization'
import Offices from '@/pages/organization/offices/Offices'
import CreateOffices from '@/pages/organization/offices/CreateOffices'
import ViewOffices from '@/pages/organization/offices/ViewOffices'
import EditOffices from '@/pages/organization/offices/EditOffices'
import Currencies from '@/pages/organization/currencies/Currencies'
import ManageCurrencies from '@/pages/organization/currencies/ManageCurrencies'
import Holidays from '@/pages/organization/holidays/Holidays'
import ManageHolidays from '@/pages/organization/holidays/ManageHolidays'
import ViewHolidays from '@/pages/organization/holidays/ViewHolidays'
import EditHolidays from '@/pages/organization/holidays/EditHolidays'
import Employees from '@/pages/organization/employees/Employees'
import CreateEmployees from '@/pages/organization/employees/CreateEmployees'
import ViewEmployees from '@/pages/organization/employees/ViewEmployees'
import EditEmployees from '@/pages/organization/employees/EditEmployees'
import BulkLoanReassignment from '@/pages/organization/bulk-loan-reassignmnet/BulkLoanReassignmnet'
import Funds from '@/pages/organization/manage-funds/ManageFunds'
import CreateFunds from '@/pages/organization/manage-funds/CreateFunds'
import ViewFunds from '@/pages/organization/manage-funds/ViewFunds'
import EditFunds from '@/pages/organization/manage-funds/EditFunds'
import FundMapping from '@/pages/organization/fund-mapping/FundMapping'
import LoanOriginators from '@/pages/organization/loan-originators/LoanOriginators'
import CreateLoanOriginator from '@/pages/organization/loan-originators/CreateLoanOriginator'
import ViewLoanOriginator from '@/pages/organization/loan-originators/ViewLoanOriginator'
import EditLoanOriginator from '@/pages/organization/loan-originators/EditLoanOriginator'
import LoanProvisioningCriteria from '@/pages/organization/loan-provisioning-criteria/LoanProvisioningCriteria'
import CreateLoanProvisioningCriteria from '@/pages/organization/loan-provisioning-criteria/CreateLoanProvisioningCriteria'
import ViewLoanProvisioningCriteria from '@/pages/organization/loan-provisioning-criteria/ViewLoanProvisioningCriteria'
import EditLoanProvisioningCriteria from '@/pages/organization/loan-provisioning-criteria/EditLoanProvisioningCriteria'
import EntityDataTableChecks from '@/pages/organization/entity-data-table-checks/EntityDataTableChecks'
import CreateEntityDataTableCheck from '@/pages/organization/entity-data-table-checks/CreateEntityDataTableCheck'
import BulkImport from '@/pages/organization/bulk-import/BulkImport'
import ViewBulkImport from '@/pages/organization/bulk-import/ViewBulkImport'
import Payment from '@/pages/organization/payment-types/PaymentTypes'
import CreatePaymentTypes from '@/pages/organization/payment-types/CreatePaymentTypes'
import AdhocQuery from '@/pages/organization/adhoc-query/AdhocQuery'
import CreateAdhocQuery from '@/pages/organization/adhoc-query/CreateAdhocQuery'
import ViewAdhocQuery from '@/pages/organization/adhoc-query/ViewAdhocQuery'
import EditAdhocQuery from '@/pages/organization/adhoc-query/EditAdhocQuery'
import Tellers from '@/pages/organization/tellers/Tellers'
import CreateTellers from '@/pages/organization/tellers/CreateTellers'
import ViewTellers from '@/pages/organization/tellers/ViewTellers'
import EditTellers from '@/pages/organization/tellers/EditTellers'
import Cashiers from '@/pages/organization/tellers/cashiers/Cashiers'
import CreateCashier from '@/pages/organization/tellers/cashiers/CreateCashier'
import ViewCashier from '@/pages/organization/tellers/cashiers/ViewCashier'
import EditCashier from '@/pages/organization/tellers/cashiers/EditCashier'
import Investors from '@/pages/organization/investors/Investors'
import WorkingDays from '@/pages/organization/working-days/WorkingDays'
import ConfigurationWizard from '@/pages/configuration-wizard/ConfigurationWizard'
import InstructionsHistory from '@/pages/organization/instructions-history/InstructionsHistory'
import PasswordPreferences from '@/pages/organization/password-preferences/PasswordPreferences'
import SmsCampaigns from '@/pages/organization/sms-campaigns/SmsCampaigns'
import CreateSmsCampaign from '@/pages/organization/sms-campaigns/CreateSmsCampaign'
import ViewSmsCampaign from '@/pages/organization/sms-campaigns/ViewSmsCampaign'
import EditSmsCampaign from '@/pages/organization/sms-campaigns/EditSmsCampaign'
import Products from '@/pages/products/Products'
import LoanProducts from '@/pages/products/loan-products/LoanProducts'
import LoanProductFormRoute from '@/pages/products/loan-products/LoanProductFormRoute'
import LoanProductTemplateLanding from '@/pages/products/loan-products/templates/LoanProductTemplateLanding'
import LoanProductViewRoute from '@/pages/products/loan-products/LoanProductViewRoute'
import SavingsProducts from '@/pages/products/savings-products/SavingsProducts'
import CreateSavingsProducts from '@/pages/products/savings-products/create-saving-products/CreateSavingsProducts'
import EditSavingsProducts from '@/pages/products/savings-products/edit-saving-products/EditSavingsProducts'
import ViewSavingsProducts from '@/pages/products/savings-products/ViewSavingsProducts'
import ShareProducts from '@/pages/products/share-products/ShareProducts'
import CreateShareProduct from '@/pages/products/share-products/create-share-product/CreateShareProduct'
import ViewShareProduct from '@/pages/products/share-products/ViewShareProduct'
import EditShareProduct from '@/pages/products/share-products/edit-share-product/EditShareProduct'
import Charges from '@/pages/products/charges/Charges'
import ViewCharges from '@/pages/products/charges/ViewCharges'
import EditCharges from '@/pages/products/charges/EditCharges'
import Collaterals from '@/pages/products/collaterals/Collaterals'
import CreateCollaterals from '@/pages/products/collaterals/CreateCollaterals'
import ViewCollaterals from '@/pages/products/collaterals/ViewCollaterals'
import EditCollaterals from '@/pages/products/collaterals/EditCollaterals'
import BreachConfigurations from '@/pages/products/breach-configurations/BreachConfigurations'
import BreachFormPage from '@/pages/products/breach-configurations/BreachFormPage'
import ViewBreach from '@/pages/products/breach-configurations/ViewBreach'
import ManageDeliquencyBuckets from '@/pages/products/manage-delinquency-buckets/ManageDeliquencyBuckets'
import CreateDelinquencyRange from '@/pages/products/manage-delinquency-buckets/delinquency-range/CreateDelinquencyRange'
import DelinquencyRange from '@/pages/products/manage-delinquency-buckets/delinquency-range/DelinquencyRange'
import ViewDelinquencyRange from '@/pages/products/manage-delinquency-buckets/delinquency-range/ViewDelinquencyRange'
import EditDelinquencyRange from '@/pages/products/manage-delinquency-buckets/delinquency-range/EditDelinquencyRange'
import DelinquencyBucket from '@/pages/products/manage-delinquency-buckets/delinquency-bucket/DelinquencyBucket'
import CreateDelinquencyBucket from '@/pages/products/manage-delinquency-buckets/delinquency-bucket/CreateDelinquencyBucket'
import ViewDelinquencyBucket from '@/pages/products/manage-delinquency-buckets/delinquency-bucket/ViewDelinquencyBucket'
import EditDelinquencyBucket from '@/pages/products/manage-delinquency-buckets/delinquency-bucket/EditDelinquencyBucket'
import ProductsMix from '@/pages/products/products-mix/ProductsMix'
import CreateProductMix from '@/pages/products/products-mix/CreateProductMix'
import FixedDepositProducts from '@/pages/products/fixed-deposit-products/FixedDepositProducts'
import ViewFixedDepositProducts from '@/pages/products/fixed-deposit-products/ViewFixedDepositProducts'
import CreateFixedDepositProduct from '@/pages/products/fixed-deposit-products/create-fixed-deposit-product/CreateFixedDepositProduct'
import EditFixedDepositProduct from '@/pages/products/fixed-deposit-products/edit-fixed-deposit-product/EditFixedDepositProduct'
import RecurringDepositProducts from '@/pages/products/recurring-deposit-products/RecurringDepositProducts'
import ViewRecurringDepositProducts from '@/pages/products/recurring-deposit-products/ViewRecurringDepositProducts'
import CreateRecurringDepositProducts from '@/pages/products/recurring-deposit-products/create-recurring-deposit-products/CreateRecurringDepositProducts'
import EditRecurringDepositProduct from '@/pages/products/recurring-deposit-products/edit-recurring-deposit-product/EditRecurringDepositProduct'
import ManageTaxConfigurations from '@/pages/products/manage-tax-configurations/ManageTaxConfigurations'
import ManageTaxComponents from '@/pages/products/manage-tax-configurations/manage-tax-components/ManageTaxComponents'
import ManageTaxGroups from '@/pages/products/manage-tax-configurations/manage-tax-groups/ManageTaxGroups'
import FloatingRates from '@/pages/products/floating-rates/FloatingRates'
import ViewFloatingRates from '@/pages/products/floating-rates/ViewFloatingRates'
import CreateFloatingRate from '@/pages/products/floating-rates/CreateFloatingRate'
import EditFloatingRate from '@/pages/products/floating-rates/EditFloatingRate'
import System from '@/pages/system/System'
import ManageDataTables from '@/pages/system/manage-data-tables/ManageDataTables'
import CreateDataTable from '@/pages/system/manage-data-tables/CreateDataTable'
import EditDataTable from '@/pages/system/manage-data-tables/EditDataTable'
import ViewDataTables from '@/pages/system/manage-data-tables/ViewDataTables'
import Codes from '@/pages/system/codes/Codes'
import ViewCodes from '@/pages/system/codes/ViewCodes'
import CreateCode from '@/pages/system/codes/CreateCode'
import ManageReports from '@/pages/system/manage-reports/ManageReports'
import ViewReports from '@/pages/system/manage-reports/ViewReports'
import EditReports from '@/pages/system/manage-reports/EditReports'
import CreateReports from '@/pages/system/manage-reports/CreateReports'
import RolesAndPermissions from '@/pages/system/roles-and-permissions/RolesAndPermissions'
import CreateRolesAndPermissions from '@/pages/system/roles-and-permissions/CreateRolesAndPermissions'
import ViewRolesAndPermissions from '@/pages/system/roles-and-permissions/ViewRolesAndPermissions'
import EditRolesAndPermissions from '@/pages/system/roles-and-permissions/EditRolesAndPermissions'
import AccountNumberPreferences from '@/pages/system/account-number-preferences/AccountNumberPreferences'
import CreateAccountNumberPreferences from '@/pages/system/account-number-preferences/CreateAccountNumberPreferences'
import ViewAccountNumberPreferences from '@/pages/system/account-number-preferences/ViewAccountNumberPreferences'
import EntityToEntityMapping from '@/pages/system/entity-to-entity-mapping/EntityToEntityMapping'
import ManageExternalEvents from '@/pages/system/manage-external-events/ManageExternalEvents'
import ManageHooks from '@/pages/system/manage-hooks/ManageHooks'
import MakerChecker from '@/pages/system/maker-checker/MakerChecker'
import SchedulerJobs from '@/pages/system/scheduler-jobs/SchedulerJobs'
import WorkflowJobs from '@/pages/system/scheduler-jobs/WorkflowJobs'
import EditSchedulerJob from '@/pages/system/scheduler-jobs/EditSchedulerJob'
import SchedulerJobHistory from '@/pages/system/scheduler-jobs/SchedulerJobHistory'
import ExternalServices from '@/pages/system/external-services/ExternalServices'
import EditExternalService from '@/pages/system/external-services/EditExternalService'
import Configurations from '@/pages/system/configurations/Configurations'
import AuditTrails from '@/pages/system/audit-trails/AuditTrails'
import ViewAuditTrail from '@/pages/system/audit-trails/ViewAuditTrail'
import AboutUs from '@/pages/system/about-us/AboutUs'
import TwoFactorConfiguration from '@/pages/system/two-factor-configuration/TwoFactorConfiguration'
import ManageDashboards from '@/pages/system/manage-dashboards/ManageDashboards'
import SystemInformation from '@/pages/system/system-information/SystemInformation'
import Centers from '@/pages/centers/Centers'
import CreateCenters from '@/pages/centers/CreateCenters'
import EditCenters from '@/pages/centers/EditCenters'
import CloseCenters from '@/pages/centers/CloseCenters'
import ActivateCenters from '@/pages/centers/ActivateCenters'
import CenterAssignStaff from '@/pages/centers/centers-view/center-actions/CenterAssignStaff'
import AttachCenterMeeting from '@/pages/centers/centers-view/center-actions/AttachCenterMeeting'
import CentersView from '@/pages/centers/centers-view/CentersView'
import CentersGeneralTab from '@/pages/centers/centers-view/general-tab/CentersGeneralTab'
import CentersNotesTab from '@/pages/centers/centers-view/notes-tab/CentersNotesTab'
import Groups from '@/pages/groups/Groups'
import CreateGroups from '@/pages/groups/CreateGroups'
import EditGroups from '@/pages/groups/groups-view/group-actions/EditGroups'
import TransferClients from '@/pages/groups/groups-view/group-actions/TransferClients'
import ManageGroupMembers from '@/pages/groups/groups-view/group-actions/ManageGroupMembers'
import AttachMeeting from '@/pages/groups/groups-view/group-actions/AttachMeeting'
import ActivateGroup from '@/pages/groups/groups-view/group-actions/ActivateGroup'
import GroupsAddRoleCommitteeTab from '@/pages/groups/groups-view/commitee-tab/GroupsAddRoleCommiteeTab'
import GroupsView from '@/pages/groups/groups-view/GroupsView'
import GroupsGeneralTab from '@/pages/groups/groups-view/general-tab/GroupsGeneralTab'
import GroupsNotesTab from '@/pages/groups/groups-view/notes-tab/GroupsNotesTab'
import GroupsCommitteeTab from '@/pages/groups/groups-view/commitee-tab/GroupsCommiteeTab'
import MakeRepayment from '@/pages/loans/loans-view/loan-account-actions/make-repayment/MakeRepayment'
import AddLoanCharge from '@/pages/loans/loans-view/loan-account-actions/add-loan-charge/AddLoanCharge'
import ApproveLoan from '@/pages/loans/loans-view/loan-account-actions/approve-loan/ApproveLoan'
import RejectLoan from '@/pages/loans/loans-view/loan-account-actions/reject-loan/RejectLoan'
import WithdrawByClient from '@/pages/loans/loans-view/loan-account-actions/withdraw-by-client/WithdrawByClient'
import AddCollateral from '@/pages/loans/loans-view/loan-account-actions/add-collateral/AddCollateral'
import ViewGuarantors from '@/pages/loans/loans-view/loan-account-actions/view-guarantors/ViewGuarantors'
import CreateGuarantor from '@/pages/loans/loans-view/loan-account-actions/create-guarantor/CreateGuarantor'
import LoanScreenReports from '@/pages/loans/loans-view/loan-account-actions/loan-screen-reports/LoanScreenReports'
import AssignLoanOfficer from '@/pages/loans/loans-view/loan-account-actions/assign-loan-officer/AssignLoanOfficer'
import Disburse from '@/pages/loans/loans-view/loan-account-actions/disburse/Disburse'
import DisburseToSavingsAccount from '@/pages/loans/loans-view/loan-account-actions/disburse-to-savings-account/DisburseToSavingsAccount'
import UndoApproval from '@/pages/loans/loans-view/loan-account-actions/undo-approval/UndoApproval'
import DeleteLoan from '@/pages/loans/loans-view/loan-account-actions/delete-loan/DeleteLoan'
import Foreclosure from '@/pages/loans/loans-view/loan-account-actions/foreclosure/Foreclosure'
import UndoDisbursal from '@/pages/loans/loans-view/loan-account-actions/undo-disbursal/UndoDisbursal'
import AddInterestPause from '@/pages/loans/loans-view/loan-account-actions/add-interest-pause/AddInterestPause'
import PrepayLoan from '@/pages/loans/loans-view/loan-account-actions/prepay-loan/PrepayLoan'
import ChargeOff from '@/pages/loans/loans-view/loan-account-actions/charge-off/ChargeOff'
import LoanReaging from '@/pages/loans/loans-view/loan-account-actions/loan-reaging/LoanReaging'
import LoanReamortize from '@/pages/loans/loans-view/loan-account-actions/loan-reamortize/LoanReamortize'
import WaiveInterest from '@/pages/loans/loans-view/loan-account-actions/waive-interest/WaiveInterest'
import LoanReschedule from '@/pages/loans/loans-view/loan-account-actions/loan-reschedule/LoanReschedule'
import WriteOffPage from '@/pages/loans/loans-view/loan-account-actions/write-off-page/WriteOffPage'
import CloseAsRescheduled from '@/pages/loans/loans-view/loan-account-actions/close-as-rescheduled/CloseAsRescheduled'
import LoansAccountClose from '@/pages/loans/loans-view/loan-account-actions/loans-account-close/LoansAccountClose'
import SellLoan from '@/pages/loans/loans-view/loan-account-actions/sell-loan/SellLoan'
import AttachLoanOriginator from '@/pages/loans/loans-view/loan-account-actions/attach-loan-originator/AttachLoanOriginator'
import ModifyLoanApplication from '@/pages/loans/loans-view/loan-account-actions/modify-loan-application/ModifyLoanApplication'
import RecoverFromGuarantor from '@/pages/loans/loans-view/loan-account-actions/recover-from-guarantor/RecoverFromGuarantor'
import ContractTermination from '@/pages/loans/loans-view/loan-account-actions/contract-termination/ContractTermination'
import EditRepaymentSchedule from '@/pages/loans/loans-view/loan-account-actions/edit-repayment-schedule/EditRepaymentSchedule'
import UndoWriteOff from '@/pages/loans/loans-view/loan-account-actions/undo-write-off/UndoWriteOff'
import AdjustLoanCharge from '@/pages/loans/loans-view/loan-account-actions/adjust-loan-charge/AdjustLoanCharge'
import LoansChargesTab from '@/pages/loans/loans-view/charges-tab/LoansChargesTab'
import LoansGuarantorsTab from '@/pages/loans/loans-view/guarantors-tab/LoansGuarantorsTab'
import LoansOverdueChargesTab from '@/pages/loans/loans-view/overdue-charges-tab/LoansOverdueChargesTab'
import LoansOriginalScheduleTab from '@/pages/loans/loans-view/original-schedule-tab/LoansOriginalScheduleTab'
import LoansFloatingInterestRatesTab from '@/pages/loans/loans-view/floating-interest-rates-tab/LoansFloatingInterestRatesTab'
import LoansTrancheDetailsTab from '@/pages/loans/loans-view/tranche-details-tab/LoansTrancheDetailsTab'
import LoansDeferredIncomeTab from '@/pages/loans/loans-view/deferred-income-tab/LoansDeferredIncomeTab'
import LoansBuyDownFeesTab from '@/pages/loans/loans-view/buy-down-fees-tab/LoansBuyDownFeesTab'
import LoansStandingInstructionsTab from '@/pages/loans/loans-view/standing-instructions-tab/LoansStandingInstructionsTab'
import LoansDashboardTab from '@/pages/loans/loans-view/dashboard-tab/LoansDashboardTab'
import LoansDelinquencyTagsTab from '@/pages/loans/loans-view/loan-delinquency-tags-tab/LoansDelinquencyTagsTab'
import SavingsAccountView from '@/pages/saving-product/saving-product-view/SavingProductView'
import SavingProductGeneralTab from '@/pages/saving-product/saving-product-view/general-tab/SavingProductGeneralTab'
import SavingProductTransactionTab from '@/pages/saving-product/saving-product-view/transaction-tab/SavingProductTransactionTab'
import SavingProductChargesTab from '@/pages/saving-product/saving-product-view/charges-tab/SavingProductChargesTab'
import SavingsDocumentsTab from '@/pages/saving-product/saving-product-view/savings-documents-tab/SavingsDocumentsTab'
import SavingsNotesTab from '@/pages/saving-product/saving-product-view/notes-tab/SavingsNotesTab'
import RecurringDepositAccountView from '@/pages/recurring-deposits/recurring-deposit-account-view/RecurringDepositAccountView'
import RecurringDepositGeneralTab from '@/pages/recurring-deposits/recurring-deposit-account-view/general-tab/RecurringDepositGeneralTab'
import RecurringDepositInterestRateChartTab from '@/pages/recurring-deposits/recurring-deposit-account-view/interest-rate-chart-tab/RecurringDepositInterestRateChartTab'
import RecurringDepositTransactionsTab from '@/pages/recurring-deposits/recurring-deposit-account-view/transactions-tab/RecurringDepositTransactionsTab'
import RecurringDepositChargesTab from '@/pages/recurring-deposits/recurring-deposit-account-view/charges-tab/RecurringDepositChargesTab'
import RecurringDepositStandingInstructionsTab from '@/pages/recurring-deposits/recurring-deposit-account-view/standing-instructions-tab/RecurringDepositStandingInstructionsTab'
import ApproveSavingAccount from '@/pages/saving-product/saving-account-actions/approve-savings-account/ApproveSavingAccount'
import RejectSavingsAccount from '@/pages/saving-product/saving-account-actions/reject-savings-account/RejectSavingsAccount'
import AddChargeSavingsAccount from '@/pages/saving-product/saving-account-actions/add-charge-savings-account/AddChargeSavingsAccount'
import SavingsAccountAssignStaff from '@/pages/saving-product/saving-account-actions/savings-account-assign-staff/SavingsAccountAssignStaff'
import ActivateSavingsAccount from '@/pages/saving-product/saving-account-actions/activate-savings-account/ActivateSavingsAccount'
import SavingsAccountTransactions from '@/pages/saving-product/saving-account-actions/savings-account-transactions/SavingsAccountTransactions'
import SavingsAccountCommand from '@/pages/saving-product/saving-account-actions/savings-account-command/SavingsAccountCommand'
import UndoApprovalSavingsAccount from '@/pages/saving-product/saving-account-actions/undo-approval-savings-account/UndoApprovalSavingsAccount'
import TransferFunds from '@/pages/saving-product/saving-account-actions/transfer-funds/TransferFunds'
import LoansView from '@/pages/loans/loans-view/LoansView'
import LoansGeneralTab from '@/pages/loans/loans-view/general-tab/LoansGeneralTab'
import LoansAccountDetails from '@/pages/loans/loans-view/account-details/LoansAccountDetails'
import LoansRepaymentScheduleTab from '@/pages/loans/loans-view/repayment-schedule-tab/LoansRepaymentScheduleTab'
import LoansTransactions from '@/pages/loans/loans-view/transactions/LoansTransactions'
import ViewLoanTransaction from '@/pages/loans/loans-view/transactions/ViewLoanTransaction'
import LoansCollateralTab from '@/pages/loans/loans-view/loan-collateral-tab/LoansCollateralTab'
import LoansTermVariationsTab from '@/pages/loans/loans-view/loan-term-variations-tab/LoansTermVariationsTab'
import LoansDocumentsTab from '@/pages/loans/loans-view/loan-documents-tab/LoansDocumentsTab'
import LoansNotesTab from '@/pages/loans/loans-view/notes-tab/LoansNotesTab'
import LoansOriginatorsTab from '@/pages/loans/loans-view/loan-originators-tab/LoansOriginatorsTab'
import ViewCharge from '@/pages/clients/clients-view/charges/view-charge/ViewCharge'
import Clients from '@/pages/clients/Clients'
import Loans from '@/pages/loans/Loans'
import ClientsView from '@/pages/clients/clients-view/ClientsView'
import ActivateClient from '@/pages/clients/clients-view/client-actions/ActivateClient'
import AddClientCharge from '@/pages/clients/clients-view/charges/AddClientCharge'
import RejectClient from '@/pages/clients/clients-view/client-actions/RejectClient'
import WithdrawClient from '@/pages/clients/clients-view/client-actions/WithdrawClient'
import ClientAssignStaff from '@/pages/clients/clients-view/client-actions/ClientAssignStaff'
import ClientUnassignStaff from '@/pages/clients/clients-view/client-actions/ClientUnassignStaff'
import TransferClient from '@/pages/clients/clients-view/client-actions/TransferClient'
import CloseClient from '@/pages/clients/clients-view/client-actions/CloseClient'
import ClientStandingInstructions from '@/pages/clients/clients-view/standing-instructions/ClientStandingInstructions'
import CreateClientCollateral from '@/pages/clients/clients-view/client-actions/create-collateral/CreateClientCollateral'
import ClientSurveys from '@/pages/clients/clients-view/survey/ClientSurveys'
import TakeClientSurvey from '@/pages/clients/clients-view/survey/TakeClientSurvey'
import ClientsGeneralTab from '@/pages/clients/clients-view/general-tab/ClientsGeneralTab'
import ClientNotesTab from '@/pages/clients/clients-view/notes-tab/ClientsNotesTab'
import ClientsFamilyMembersAddTab from '@/pages/clients/clients-view/family-members-tab/ClientsFamilyMembersAddTab'
import ClientsFamilyMembersTab from '@/pages/clients/clients-view/family-members-tab/ClientsFamilyMembersTab'
import ClientsDocumentsTab from '@/pages/clients/clients-view/documents-tab/ClientsDocumentsTab'
import ClientDatatableTab from '@/pages/clients/clients-view/datatables-tab/ClientDatatableTab'
import LoanDatatableTab from '@/pages/loans/loans-view/datatables-tab/LoanDatatableTab'
import GroupDatatableTab from '@/pages/groups/groups-view/datatables-tab/GroupDatatableTab'
import ClientsIdentitiesTab from '@/pages/clients/clients-view/Identities-tab/ClientsidentitiesTab'
import ClientsGeneralDataTab from '@/pages/clients/clients-view/general-data-tab/ClientsGeneralDataTab'
import ClientsPersonalDataTab from '@/pages/clients/clients-view/personal-data-tab/ClientsPersonalDataTab'
import ClientsAddressTab from '@/pages/clients/clients-view/address-tab/ClientsAddressTab'
import UndoApprovalSharesAccount from '@/pages/shares/shares-account-actions/undo-approval-shares-account/UndoApprovalSharesAccount'
import SharesAccountView from '@/pages/shares/shares-account-view/SharesAccountView'
import SharesAccountGeneralTab from '@/pages/shares/shares-account-view/general-tab/SharesAccountGeneralTab'
import SharesAccountTransactionsTab from '@/pages/shares/shares-account-view/transactions-tab/SharesAccountTransactionsTab'
import SharesAccountChargesTab from '@/pages/shares/shares-account-view/charges-tab/SharesAccountChargesTab'
import SharesAccountDividendesTab from '@/pages/shares/shares-account-view/dividends-tab/SharesAccountDividendesTab'
import ApproveSharesAccount from '@/pages/shares/shares-account-actions/approve-shares-account/ApproveSharesAccount'
import RejectSharesAccount from '@/pages/shares/shares-account-actions/reject-shares-account/RejectSharesAccount'
import ActivateSharesAccount from '@/pages/shares/shares-account-actions/activate-shares-account/ActivateSharesAccount'
import ApplyShares from '@/pages/shares/shares-account-actions/apply-shares/ApplyShares'
import RedeemShares from '@/pages/shares/shares-account-actions/redeem-shares/RedeemShares'
import CloseSharesAccount from '@/pages/shares/shares-account-actions/close-shares-account/CloseSharesAccount'
import ViewTemplates from '@/pages/templates/ViewTemplates'
import CreateEditTemplate from '@/pages/templates/CreateEditTemplate'
import CreateTaxComponents from '@/pages/products/manage-tax-configurations/manage-tax-components/CreateTaxComponents'
import ViewTaxComponents from '@/pages/products/manage-tax-configurations/manage-tax-components/ViewTaxComponents'
import EditTaxComponents from '@/pages/products/manage-tax-configurations/manage-tax-components/EditTaxComponenets'
import ViewTaxGroups from '@/pages/products/manage-tax-configurations/manage-tax-groups/ViewTaxGroups'
import CreateTaxGroups from '@/pages/products/manage-tax-configurations/manage-tax-groups/CreateTaxGroups'
import EditTaxGroups from '@/pages/products/manage-tax-configurations/manage-tax-groups/EditTaxGroups'
import CreateCharges from '@/pages/products/charges/CreateCharges'
import EditPaymentTypes from '@/pages/organization/payment-types/EditPaymentTypes'
import EditAccountNumberPreferences from '@/pages/system/account-number-preferences/EditAccountNumberPreferences'
import CreateClients from '@/pages/clients/create-clients/CreateClients'
import EditClients from '@/pages/clients/edit-clients/EditClients'
import CreateSavingsAccount from '@/pages/savings/CreateSavingsAccount'
import CreateSharesAccount from '@/pages/shares/create-shares-account/CreateSharesAccount'
import CreateFixedDepositAccount from '@/pages/fixed-deposits/create-fixed-deposit-account/CreateFixedDepositAccount'
import CreateLoanAccount from '@/pages/loans/create-loan-account/CreateLoanAccount'
import CreateRecurringDepositAccount from '@/pages/recurring-deposits/create-recurring-deposit-account/CreateRecurringDepositAccount'
import CreateAccountingRule from '@/pages/accounting/accounting-rules/CreateAccountingRules'
import EditAccountingRules from '@/pages/accounting/accounting-rules/EditAccountingRules'

// Development only: every Copilot state on one page, from recorded gateway
// replies. Production builds drop this branch and its chunk entirely.
const CopilotStates = import.meta.env.DEV
  ? lazy(() => import('@/pages/dev/CopilotStates'))
  : null

// The guided loan product wizards, loaded when one is opened
const LoanProductTemplateWizard = lazy(
  () =>
    import('@/pages/products/loan-products/templates/wizard/LoanProductTemplateWizard')
)

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/callback" element={<Callback />} />
      <Route path="/renew-password" element={<RenewPassword />} />
      <Route path="/two-factor" element={<TwoFactorVerify />} />

      <Route element={<ProtectedRoutes />}>
        {/* Login Route */}
        <Route path="/" element={<Login />} />
        <Route element={<Layout />}>
          {/* Home Route */}
          <Route path="/home" element={<Home />} />

          {/* Search Route */}
          <Route path="/search" element={<SearchResults />} />

          {/* Accounting */}
          <Route path="/accounting" element={<Accounting />} />
          <Route
            path="/accounting/opening-balances"
            element={<MigrateOpeningBalances />}
          />

          {/* Chart of Accounts Routes */}
          <Route
            path="accounting/chart-of-accounts"
            element={<ChartOfAccounts />}
          />
          <Route
            path="accounting/chart-of-accounts/gl-accounts/create"
            element={<CreateGlAccounts />}
          />
          <Route
            path="accounting/chart-of-accounts/gl-accounts/view/:id"
            element={<ViewGlAccounts />}
          />
          <Route
            path="accounting/chart-of-accounts/gl-accounts/view/:id/edit"
            element={<EditGlAccounts />}
          />

          {/* Journal Entries Routes */}
          <Route
            path="/accounting/journal-entries"
            element={<SearchJournalEntry />}
          />
          <Route
            path="/accounting/journal-entries/transactions/view/:transactionId"
            element={<ViewJournalEntryTransaction />}
          />
          <Route
            path="/accounting/journal-entries/create"
            element={<CreateJournalEntry />}
          />

          {/* Frequent Postings */}
          <Route
            path="/accounting/journal-entries/frequent-postings"
            element={<FrequentPostings />}
          />

          {/* Accounting Rules */}
          <Route
            path="/accounting/accounting-rules"
            element={<AccountingRules />}
          />
          <Route
            path="/accounting/accounting-rules/create"
            element={<CreateAccountingRule />}
          />
          <Route
            path="/accounting/accounting-rules/view/:id"
            element={<ViewAccountingRules />}
          />
          <Route
            path="/accounting/accounting-rules/view/:id/edit"
            element={<EditAccountingRules />}
          />

          {/* Closing Entries */}
          <Route path="/accounting/closing-entries" element={<Closure />} />
          <Route
            path="/accounting/closing-entries/create"
            element={<CreateClosure />}
          />
          <Route
            path="/accounting/closing-entries/view/:id"
            element={<ViewClosure />}
          />
          <Route
            path="/accounting/closing-entries/view/:id/edit"
            element={<EditClosure />}
          />

          {/* Financial Activity Mappings */}
          <Route
            path="/accounting/financial-activity-mappings"
            element={<FinancialActivityMappings />}
          />
          <Route
            path="/accounting/financial-activity-mappings/create"
            element={<CreateFinancialActivityMappings />}
          />
          <Route
            path="/accounting/financial-activity-mappings/:id"
            element={<ViewFinancialActivityMappings />}
          />
          <Route
            path="/accounting/financial-activity-mappings/:id/edit"
            element={<EditFinancialActivityMappings />}
          />

          {/* Accruals */}
          <Route path="/accounting/accruals" element={<PeriodicAccruals />} />

          {/* Provision Entries */}
          <Route
            path="/accounting/provisioning-entries"
            element={<ProvisioningEntries />}
          />
          <Route
            path="/accounting/provisioning-entries/create"
            element={<CreateProvisioningEntry />}
          />
          <Route
            path="/accounting/provisioning-entries/view/:id"
            element={<ViewProvisioningEntry />}
          />

          {/* Notifications Routes */}
          <Route path="/notifications" element={<Notifications />} />

          {/* Dashboard */}
          <Route path="/dashboard" element={<Dashboard />} />

          {/* Profile and Settings */}
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<Settings />} />

          {/* Collection Sheet Routes */}
          <Route
            path="/collection-sheet"
            element={<IndividualCollectionSheet />}
          />
          <Route
            path="/individual-collection-sheet"
            element={<IndividualCollectionSheet />}
          />

          {/* Navigation Routes */}
          <Route path="/navigation" element={<Navigation />} />

          {/* Checker Inbox and Tasks */}
          <Route
            path="/checker-inbox-and-tasks"
            element={<CheckerInBoxAndTasks />}
          >
            <Route index element={<Navigate to="checker-inbox" replace />} />
            <Route path="checker-inbox" element={<CheckerInboxContent />} />
            <Route path="client-approval" element={<ClientApproval />} />
            <Route path="loan-approval" element={<LoanApproval />} />
            <Route path="loan-disbursal" element={<LoanDisbursal />} />
            <Route path="reschedule-loan" element={<RescheduleLoan />} />
          </Route>

          {/* Reports */}
          <Route path="/reports/run/:reportName" element={<RunReports />} />
          <Route path="/reports/:category" element={<Reports />} />
          <Route path="/reports" element={<Reports />} />

          {/* Admin Routes */}

          {/* User */}
          {/* With OIDC the identity provider owns users, so the whole set of
              user pages is swapped for ones that go through the security
              plugin, as the Angular client does. */}
          {isOidcUsable() ? (
            <>
              <Route path="/appusers" element={<OidcUsers />} />
              <Route path="/appusers/:id" element={<OidcViewUser />} />
              <Route path="/appusers/create" element={<OidcCreateUser />} />
              <Route path="/appusers/:id/edit" element={<OidcEditUser />} />
            </>
          ) : (
            <>
              <Route path="/appusers" element={<Users />} />
              <Route path="/appusers/:id" element={<ViewUsers />} />
              <Route path="/appusers/create" element={<CreateUsers />} />
              <Route path="/appusers/:id/edit" element={<EditUsers />} />
            </>
          )}

          {/* Templates */}
          <Route path="/templates" element={<Templates />} />
          <Route path="/templates/create" element={<CreateEditTemplate />} />
          <Route path="/templates/:id" element={<ViewTemplates />} />
          <Route path="/templates/:id/edit" element={<CreateEditTemplate />} />

          {/* Configuration Wizard */}
          <Route
            path="/configuration-wizard"
            element={
              <RequirePermission permission={CONFIG_WIZARD_PERMISSION}>
                <ConfigurationWizard />
              </RequirePermission>
            }
          />
          <Route
            path="/configuration-wizard/offices"
            element={
              <RequirePermission permission={CONFIG_WIZARD_PERMISSION}>
                <ConfigurationWizard />
              </RequirePermission>
            }
          />
          <Route
            path="/configuration-wizard/currencies"
            element={
              <RequirePermission permission={CONFIG_WIZARD_PERMISSION}>
                <ConfigurationWizard />
              </RequirePermission>
            }
          />
          <Route
            path="/configuration-wizard/holidays"
            element={
              <RequirePermission permission={CONFIG_WIZARD_PERMISSION}>
                <ConfigurationWizard />
              </RequirePermission>
            }
          />
          <Route
            path="/configuration-wizard/employees"
            element={
              <RequirePermission permission={CONFIG_WIZARD_PERMISSION}>
                <ConfigurationWizard />
              </RequirePermission>
            }
          />
          <Route
            path="/configuration-wizard/working-days"
            element={
              <RequirePermission permission={CONFIG_WIZARD_PERMISSION}>
                <ConfigurationWizard />
              </RequirePermission>
            }
          />
          <Route
            path="/configuration-wizard/summary"
            element={
              <RequirePermission permission={CONFIG_WIZARD_PERMISSION}>
                <ConfigurationWizard />
              </RequirePermission>
            }
          />

          {/* Organization */}
          <Route path="/organization" element={<Organization />} />

          {/* Manage Offices */}
          <Route path="/organization/offices" element={<Offices />} />
          <Route
            path="/organization/offices/create"
            element={<CreateOffices />}
          />
          <Route path="/organization/offices/:id" element={<ViewOffices />} />
          <Route
            path="/organization/offices/:id/edit"
            element={<EditOffices />}
          />

          {/* Currency Configuration */}
          <Route path="/organization/currencies" element={<Currencies />} />
          <Route
            path="/organization/currencies/manage"
            element={<ManageCurrencies />}
          />

          {/* Manage Holidays */}
          <Route path="/organization/holidays" element={<Holidays />} />
          <Route
            path="/organization/holidays/create"
            element={<ManageHolidays />}
          />
          <Route path="/organization/holidays/:id" element={<ViewHolidays />} />
          <Route
            path="/organization/holidays/:id/edit"
            element={<EditHolidays />}
          />

          {/* Manage Employees */}
          <Route path="/organization/employees" element={<Employees />} />
          <Route
            path="/organization/employees/create"
            element={<CreateEmployees />}
          />
          <Route
            path="/organization/employees/:id"
            element={<ViewEmployees />}
          />
          <Route
            path="/organization/employees/:id/edit"
            element={<EditEmployees />}
          />

          {/* Bulk Loan Reasssignment */}
          <Route
            path="/organization/bulkloan"
            element={<BulkLoanReassignment />}
          />

          {/* Standing Instructions History */}
          <Route
            path="/organization/instructions-history"
            element={<InstructionsHistory />}
          />

          {/* Manage Funds */}
          <Route path="/organization/manage-funds" element={<Funds />} />
          <Route
            path="/organization/manage-funds/create"
            element={<CreateFunds />}
          />
          <Route
            path="/organization/manage-funds/:id"
            element={<ViewFunds />}
          />
          <Route
            path="/organization/manage-funds/:id/edit"
            element={<EditFunds />}
          />

          {/* Fund Mapping */}
          <Route path="/organization/fund-mapping" element={<FundMapping />} />

          {/* Loan Originators */}
          <Route
            path="/organization/loan-originators"
            element={<LoanOriginators />}
          />
          <Route
            path="/organization/loan-originators/create"
            element={<CreateLoanOriginator />}
          />
          <Route
            path="/organization/loan-originators/:id"
            element={<ViewLoanOriginator />}
          />
          <Route
            path="/organization/loan-originators/:id/edit"
            element={<EditLoanOriginator />}
          />

          {/* Loan Provisioning Criteria */}
          <Route
            path="/organization/loan-provisioning"
            element={<LoanProvisioningCriteria />}
          />
          <Route
            path="/organization/loan-provisioning/create"
            element={<CreateLoanProvisioningCriteria />}
          />
          <Route
            path="/organization/loan-provisioning/:id"
            element={<ViewLoanProvisioningCriteria />}
          />
          <Route
            path="/organization/loan-provisioning/:id/edit"
            element={<EditLoanProvisioningCriteria />}
          />

          {/* Entity Data Table Checks */}
          <Route
            path="/organization/data-checks"
            element={<EntityDataTableChecks />}
          />
          <Route
            path="/organization/data-checks/create"
            element={<CreateEntityDataTableCheck />}
          />

          {/* Bulk Import */}
          <Route path="/organization/bulk-import" element={<BulkImport />} />
          <Route
            path="/organization/bulk-import/:importName"
            element={<ViewBulkImport />}
          />

          {/* Payment Types */}
          <Route path="/organization/payment-types" element={<Payment />} />
          <Route
            path="/organization/payment-types/create"
            element={<CreatePaymentTypes />}
          />
          <Route
            path="/organization/payment-types/:id/edit"
            element={<EditPaymentTypes />}
          />

          {/* Adhoc Query */}
          <Route path="/organization/adhoc-query" element={<AdhocQuery />} />
          <Route
            path="/organization/adhoc-query/create"
            element={<CreateAdhocQuery />}
          />
          <Route
            path="/organization/adhoc-query/:id"
            element={<ViewAdhocQuery />}
          />
          <Route
            path="/organization/adhoc-query/:id/edit"
            element={<EditAdhocQuery />}
          />

          {/* Tellers */}
          <Route path="/organization/tellers" element={<Tellers />} />
          <Route
            path="/organization/tellers/create"
            element={<CreateTellers />}
          />
          <Route path="/organization/tellers/:id" element={<ViewTellers />} />
          <Route
            path="/organization/tellers/:id/edit"
            element={<EditTellers />}
          />
          <Route
            path="/organization/tellers/:id/cashiers"
            element={<Cashiers />}
          />
          <Route
            path="/organization/tellers/:id/cashiers/create"
            element={<CreateCashier />}
          />
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId"
            element={<ViewCashier />}
          />
          <Route
            path="/organization/tellers/:id/cashiers/:cashierId/edit"
            element={<EditCashier />}
          />

          {/* Investors */}
          <Route path="/organization/investors" element={<Investors />} />

          {/* Working Days */}
          <Route path="/organization/working-days" element={<WorkingDays />} />

          {/* Password Preferences */}
          <Route
            path="/organization/password-preferences"
            element={<PasswordPreferences />}
          />

          {/* SMS Campaigns */}
          <Route
            path="/organization/sms-campaigns"
            element={<SmsCampaigns />}
          />
          <Route
            path="/organization/sms-campaigns/create"
            element={<CreateSmsCampaign />}
          />
          <Route
            path="/organization/sms-campaigns/:id"
            element={<ViewSmsCampaign />}
          />
          <Route
            path="/organization/sms-campaigns/:id/edit"
            element={<EditSmsCampaign />}
          />

          {/* Products */}
          <Route path="/products" element={<Products />} />

          {/* Loan Products */}
          <Route path="/products/loan-products" element={<LoanProducts />} />
          <Route
            path="/products/loan-products/create"
            element={<LoanProductTemplateLanding />}
          />
          <Route
            path="/products/loan-products/create/classic"
            element={<LoanProductFormRoute mode="create" />}
          />
          <Route
            path="/products/loan-products/create/:template"
            element={
              <Suspense fallback={null}>
                <LoanProductTemplateWizard />
              </Suspense>
            }
          />
          {/* Loan and working capital products (?productType=working-capital) */}
          <Route
            path="/products/loan-products/:id/general"
            element={<LoanProductViewRoute />}
          />
          <Route
            path="/products/loan-products/:id/datatables/:datatableName"
            element={<LoanProductViewRoute />}
          />
          <Route
            path="/products/loan-products/:id/edit"
            element={<LoanProductFormRoute mode="edit" />}
          />
          <Route
            path="/products/loan-products/:id/clone"
            element={<LoanProductFormRoute mode="clone" />}
          />

          {/* Savings Products */}
          <Route
            path="/products/saving-products"
            element={<SavingsProducts />}
          />
          <Route
            path="/products/saving-products/create"
            element={<CreateSavingsProducts />}
          />
          <Route
            path="/products/saving-products/:id/general"
            element={<ViewSavingsProducts />}
          />
          <Route
            path="/products/saving-products/:id/edit"
            element={<EditSavingsProducts />}
          />

          {/* Share Products */}
          <Route path="/products/share-products" element={<ShareProducts />} />
          <Route
            path="/products/share-products/create"
            element={<CreateShareProduct />}
          />
          <Route
            path="/products/share-products/:id"
            element={<ViewShareProduct />}
          />
          <Route
            path="/products/share-products/:id/edit"
            element={<EditShareProduct />}
          />

          {/* Charges */}
          <Route path="/products/charges" element={<Charges />} />
          <Route path="/products/charges/create" element={<CreateCharges />} />
          <Route path="/products/charges/:id" element={<ViewCharges />} />
          <Route path="/products/charges/:id/edit" element={<EditCharges />} />

          {/* Collaterals */}
          <Route path="/products/collaterals" element={<Collaterals />} />
          <Route
            path="/products/collaterals/create"
            element={<CreateCollaterals />}
          />
          <Route
            path="/products/collaterals/:id"
            element={<ViewCollaterals />}
          />
          <Route
            path="/products/collaterals/:id/edit"
            element={<EditCollaterals />}
          />

          {/* Deliquency Buckets */}
          <Route
            path="/products/delinquency-bucket-configurations"
            element={<ManageDeliquencyBuckets />}
          />

          <Route
            path="/products/delinquency-bucket-configurations/ranges/create"
            element={<CreateDelinquencyRange />}
          />
          <Route
            path="/products/delinquency-bucket-configurations/ranges"
            element={<DelinquencyRange />}
          />
          <Route
            path="/products/delinquency-bucket-configurations/ranges/:id"
            element={<ViewDelinquencyRange />}
          />
          <Route
            path="/products/delinquency-bucket-configurations/ranges/:id/edit"
            element={<EditDelinquencyRange />}
          />

          <Route
            path="/products/delinquency-bucket-configurations/buckets"
            element={<DelinquencyBucket />}
          />
          <Route
            path="/products/delinquency-bucket-configurations/buckets/create"
            element={<CreateDelinquencyBucket />}
          />
          <Route
            path="/products/delinquency-bucket-configurations/buckets/:id"
            element={<ViewDelinquencyBucket />}
          />
          <Route
            path="/products/delinquency-bucket-configurations/buckets/:id/edit"
            element={<EditDelinquencyBucket />}
          />

          {/* Working capital breaches */}
          <Route
            path="/products/breach-configurations"
            element={<BreachConfigurations />}
          />
          <Route
            path="/products/breach-configurations/create"
            element={<BreachFormPage />}
          />
          <Route
            path="/products/breach-configurations/:id"
            element={<ViewBreach />}
          />
          <Route
            path="/products/breach-configurations/:id/edit"
            element={<BreachFormPage />}
          />

          {/* Products Mix */}
          <Route path="/products/products-mix" element={<ProductsMix />} />
          <Route
            path="/products/products-mix/create"
            element={<CreateProductMix />}
          />

          {/* Fixed Deposit Products */}
          <Route
            path="/products/fixed-deposit-products"
            element={<FixedDepositProducts />}
          />
          <Route
            path="/products/fixed-deposit-products/create"
            element={<CreateFixedDepositProduct />}
          />
          <Route
            path="/products/fixed-deposit-products/:id/general"
            element={<ViewFixedDepositProducts />}
          />
          <Route
            path="/products/fixed-deposit-products/:id/edit"
            element={<EditFixedDepositProduct />}
          />

          {/* Recurring Deposit Products */}
          <Route
            path="/products/recurring-deposit-products"
            element={<RecurringDepositProducts />}
          />
          <Route
            path="/products/recurring-deposit-products/create"
            element={<CreateRecurringDepositProducts />}
          />
          <Route
            path="/products/recurring-deposit-products/:id/general"
            element={<ViewRecurringDepositProducts />}
          />
          <Route
            path="/products/recurring-deposit-products/:id/edit"
            element={<EditRecurringDepositProduct />}
          />

          {/* Manage Tax Configurations */}
          <Route
            path="/products/tax-configurations"
            element={<ManageTaxConfigurations />}
          />
          <Route
            path="/products/tax-configurations/tax-components"
            element={<ManageTaxComponents />}
          />
          <Route
            path="/products/tax-configurations/tax-components/create"
            element={<CreateTaxComponents />}
          />
          <Route
            path="/products/tax-configurations/tax-components/:id"
            element={<ViewTaxComponents />}
          />
          <Route
            path="/products/tax-configurations/tax-components/:id/edit"
            element={<EditTaxComponents />}
          />
          <Route
            path="/products/tax-configurations/tax-groups"
            element={<ManageTaxGroups />}
          />
          <Route
            path="/products/tax-configurations/tax-groups/:id"
            element={<ViewTaxGroups />}
          />
          <Route
            path="/products/tax-configurations/tax-groups/create"
            element={<CreateTaxGroups />}
          />
          <Route
            path="/products/tax-configurations/tax-groups/:id/edit"
            element={<EditTaxGroups />}
          />

          {/* Floating Rates */}
          <Route path="/products/floating-rates" element={<FloatingRates />} />
          <Route
            path="/products/floating-rates/create"
            element={<CreateFloatingRate />}
          />
          <Route
            path="/products/floating-rates/:id"
            element={<ViewFloatingRates />}
          />
          <Route
            path="/products/floating-rates/:id/edit"
            element={<EditFloatingRate />}
          />

          {/* Products */}
          <Route path="/system" element={<System />} />

          {/* Manage Data Tables */}
          <Route path="/system/data-tables" element={<ManageDataTables />} />
          <Route
            path="/system/data-tables/create"
            element={<CreateDataTable />}
          />
          <Route path="/system/data-tables/:id" element={<ViewDataTables />} />
          <Route
            path="/system/data-tables/:id/edit"
            element={<EditDataTable />}
          />

          {/* Manage Codes*/}
          <Route path="/system/codes" element={<Codes />} />
          <Route path="/system/codes/create" element={<CreateCode />} />
          <Route path="/system/codes/:id" element={<ViewCodes />} />

          {/* Manage Reports*/}
          <Route path="/system/reports" element={<ManageReports />} />
          <Route path="/system/reports/create" element={<CreateReports />} />
          <Route path="/system/reports/:id" element={<ViewReports />} />
          <Route path="/system/reports/:id/edit" element={<EditReports />} />

          {/* Manage Roles and Permission */}
          <Route
            path="/system/roles-and-permissions"
            element={<RolesAndPermissions />}
          />
          <Route
            path="/system/roles-and-permissions/add"
            element={<CreateRolesAndPermissions />}
          />
          <Route
            path="/system/roles-and-permissions/:id"
            element={<ViewRolesAndPermissions />}
          />
          <Route
            path="/system/roles-and-permissions/:id/edit"
            element={<EditRolesAndPermissions />}
          />

          {/*  Account Number Preferences */}
          <Route
            path="/system/account-number-preferences"
            element={<AccountNumberPreferences />}
          />
          <Route
            path="/system/account-number-preferences/create"
            element={<CreateAccountNumberPreferences />}
          />
          <Route
            path="/system/account-number-preferences/:id"
            element={<ViewAccountNumberPreferences />}
          />
          <Route
            path="/system/account-number-preferences/:id/edit"
            element={<EditAccountNumberPreferences />}
          />

          {/* Entity to Entity Mapping */}
          <Route
            path="/system/entity-mapping"
            element={<EntityToEntityMapping />}
          />
          {/* Manage External Event */}
          <Route
            path="/system/external-events"
            element={<ManageExternalEvents />}
          />

          {/* Configurations */}
          {/* Maker Checker */}
          <Route path="/system/maker-checker" element={<MakerChecker />} />

          {/* Scheduler Jobs */}
          <Route path="/system/jobs" element={<SchedulerJobs />} />
          <Route path="/system/jobs/workflow" element={<WorkflowJobs />} />
          <Route path="/system/jobs/:id/edit" element={<EditSchedulerJob />} />
          <Route
            path="/system/jobs/:id/history"
            element={<SchedulerJobHistory />}
          />

          {/* External Services */}
          <Route
            path="/system/external-services"
            element={<ExternalServices />}
          />
          <Route
            path="/system/external-services/:service/edit"
            element={<EditExternalService />}
          />
          <Route path="/system/hooks" element={<ManageHooks />} />

          {/* Manage Hooks */}
          <Route path="/system/configurations" element={<Configurations />} />

          {/* Audit Trails */}
          <Route path="/system/audit-trails" element={<AuditTrails />} />
          <Route path="/system/audit-trails/:id" element={<ViewAuditTrail />} />

          {/* About Us */}
          <Route path="/system/about-us" element={<AboutUs />} />
          <Route
            path="/system/two-factor-auth"
            element={<TwoFactorConfiguration />}
          />

          {/* Manage Dashboards */}
          <Route
            path="/system/manage-dashboards"
            element={<ManageDashboards />}
          />

          {/* System Information */}
          <Route
            path="/system/system-information"
            element={<SystemInformation />}
          />

          {/* Institution */}

          {/* Loans list */}
          <Route path="/loans" element={<Loans />} />

          {/* Clients */}
          <Route path="/clients" element={<Clients />} />
          <Route path="/clients/create" element={<CreateClients />} />
          <Route
            path="/clients/:id/actions/activate"
            element={<ActivateClient />}
          />
          <Route
            path="/clients/:id/actions/reject"
            element={<RejectClient />}
          />
          <Route
            path="/clients/:id/actions/withdraw"
            element={<WithdrawClient />}
          />
          <Route
            path="/clients/:id/actions/assign-staff"
            element={<ClientAssignStaff />}
          />
          <Route
            path="/clients/:id/actions/unassign-staff"
            element={<ClientUnassignStaff />}
          />
          <Route
            path="/clients/:id/actions/transfer-client"
            element={<TransferClient />}
          />
          <Route path="/clients/:id/actions/close" element={<CloseClient />} />
          <Route
            path="/clients/:id/actions/add-charge"
            element={<AddClientCharge />}
          />
          <Route
            path="/clients/:id/standing-instructions"
            element={<ClientStandingInstructions />}
          />
          <Route
            path="/clients/:id/actions/create-collateral"
            element={<CreateClientCollateral />}
          />
          <Route
            path="/clients/:id/actions/survey"
            element={<ClientSurveys />}
          />
          <Route
            path="/clients/:id/actions/take-survey"
            element={<TakeClientSurvey />}
          />
          <Route path="/clients/:id" element={<ClientsView />}>
            <Route path="general" element={<ClientsGeneralTab />} />
            <Route path="personal-data" element={<ClientsPersonalDataTab />} />
            <Route path="general-data" element={<ClientsGeneralDataTab />} />
            <Route path="notes" element={<ClientNotesTab />} />
            <Route path="address" element={<ClientsAddressTab />} />
            <Route
              path="family-members"
              element={<ClientsFamilyMembersTab />}
            />
            <Route
              path="family-members/add"
              element={<ClientsFamilyMembersAddTab />}
            />
            <Route
              path="family-members/:familyMemberId/edit"
              element={<ClientsFamilyMembersAddTab />}
            />
            <Route path="documents" element={<ClientsDocumentsTab />} />
            <Route
              path="datatables/:datatableName"
              element={<ClientDatatableTab />}
            />
            <Route path="identities" element={<ClientsIdentitiesTab />} />
          </Route>
          <Route path="/clients/:id/edit" element={<EditClients />} />

          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/GoodwillCredit"
            element={
              <MakeRepayment command="goodwillCredit" title="Goodwill Credit" />
            }
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/InterestPaymentWaiver"
            element={
              <MakeRepayment
                command="interestPaymentWaiver"
                title="Interest Payment Waiver"
              />
            }
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/PayoutRefund"
            element={
              <MakeRepayment command="payoutRefund" title="Payout Refund" />
            }
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/MerchantIssuedRefund"
            element={
              <MakeRepayment
                command="merchantIssuedRefund"
                title="Merchant Issued Refund"
              />
            }
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/AddLoanCharge"
            element={<AddLoanCharge />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/TransferFunds"
            element={<TransferFunds />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Approve"
            element={<ApproveLoan />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Reject"
            element={<RejectLoan />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/WithdrawnByClient"
            element={<WithdrawByClient />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/AddCollateral"
            element={<AddCollateral />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/ViewGuarantors"
            element={<ViewGuarantors />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/CreateGuarantor"
            element={<CreateGuarantor />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/LoanScreenReports"
            element={<LoanScreenReports />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/AssignLoanOfficer"
            element={<AssignLoanOfficer />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Disburse"
            element={<Disburse />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/DisbursetoSavings"
            element={<DisburseToSavingsAccount />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/UndoApproval"
            element={<UndoApproval />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Delete"
            element={<DeleteLoan />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Foreclosure"
            element={<Foreclosure />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/MakeRepayment"
            element={<MakeRepayment />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/UndoDisbursal"
            element={<UndoDisbursal />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/AddInterestPause"
            element={<AddInterestPause />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/PrepayLoan"
            element={<PrepayLoan />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Charge-Off"
            element={<ChargeOff />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Re-Age"
            element={<LoanReaging />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Re-Amortize"
            element={<LoanReamortize />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/WaiveInterest"
            element={<WaiveInterest />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Reschedule"
            element={<LoanReschedule />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/WriteOff"
            element={<WriteOffPage />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Close-as-Rescheduled"
            element={<CloseAsRescheduled />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Close"
            element={<LoansAccountClose />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/SellLoan"
            element={<SellLoan />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/AttachLoanOriginator"
            element={<AttachLoanOriginator />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/Modify"
            element={<ModifyLoanApplication />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/RecoverFromGuarantor"
            element={<RecoverFromGuarantor />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/ContractTermination"
            element={<ContractTermination />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/EditRepaymentSchedule"
            element={<EditRepaymentSchedule />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/CreditBalanceRefund"
            element={
              <MakeRepayment
                command="creditBalanceRefund"
                title="Credit Balance Refund"
                prefillAmount
                showPaymentType={false}
              />
            }
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/RecoveryPayment"
            element={
              <MakeRepayment
                command="recoverypayment"
                title="Recovery Payment"
                prefillAmount
              />
            }
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/actions/UndoWriteOff"
            element={<UndoWriteOff />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/charges/:chargeId/adjustment"
            element={<AdjustLoanCharge />}
          />

          <Route
            path="/clients/:clientId/charges/:chargeId"
            element={<ViewCharge />}
          />

          <Route
            path="/clients/:id/savings-accounts/create"
            element={<CreateSavingsAccount />}
          />

          <Route
            path="/clients/:clientId/recurring-deposits-accounts/:accountId"
            element={<RecurringDepositAccountView />}
          >
            <Route index element={<Navigate to="general" replace />} />
            <Route path="general" element={<RecurringDepositGeneralTab />} />
            <Route
              path="interest-rate-chart"
              element={<RecurringDepositInterestRateChartTab />}
            />
            <Route
              path="transactions"
              element={<RecurringDepositTransactionsTab />}
            />
            <Route path="charges" element={<RecurringDepositChargesTab />} />
            <Route
              path="standing-instructions"
              element={<RecurringDepositStandingInstructionsTab />}
            />
          </Route>

          <Route
            path="/clients/:clientId/fixed-deposits-accounts/create"
            element={<CreateFixedDepositAccount />}
          />

          <Route
            path="/clients/:clientId/loans-accounts/create"
            element={<CreateLoanAccount />}
          />

          <Route
            path="/clients/:clientId/recurring-deposits-accounts/create"
            element={<CreateRecurringDepositAccount />}
          />

          <Route
            path="/clients/:id/shares-accounts/create"
            element={<CreateSharesAccount />}
          />
          <Route
            path="/clients/:clientId/shares-accounts/:sharesAccountId"
            element={<SharesAccountView />}
          >
            <Route path="general" element={<SharesAccountGeneralTab />} />
            <Route
              path="transactions"
              element={<SharesAccountTransactionsTab />}
            />
            <Route path="charges" element={<SharesAccountChargesTab />} />
            <Route path="dividends" element={<SharesAccountDividendesTab />} />
          </Route>
          <Route
            path="/clients/:clientId/shares-accounts/:sharesAccountId/actions/Approve"
            element={<ApproveSharesAccount />}
          />
          <Route
            path="/clients/:clientId/shares-accounts/:sharesAccountId/actions/Reject"
            element={<RejectSharesAccount />}
          />
          <Route
            path="/clients/:clientId/shares-accounts/:sharesAccountId/actions/UndoApproval"
            element={<UndoApprovalSharesAccount />}
          />
          <Route
            path="/clients/:clientId/shares-accounts/:sharesAccountId/actions/Activate"
            element={<ActivateSharesAccount />}
          />
          <Route
            path="/clients/:clientId/shares-accounts/:sharesAccountId/actions/ApplyAdditionalShares"
            element={<ApplyShares />}
          />
          <Route
            path="/clients/:clientId/shares-accounts/:sharesAccountId/actions/RedeemShares"
            element={<RedeemShares />}
          />
          <Route
            path="/clients/:clientId/shares-accounts/:sharesAccountId/actions/Close"
            element={<CloseSharesAccount />}
          />

          {/* Groups */}

          <Route
            path="/groups/:id/savings-accounts/create"
            element={<CreateSavingsAccount />}
          />

          <Route path="/groups/:id" element={<GroupsView />}>
            <Route path="general" element={<GroupsGeneralTab />} />
            <Route path="notes" element={<GroupsNotesTab />} />
            <Route path="committee" element={<GroupsCommitteeTab />}></Route>
            <Route
              path="datatables/:datatableName"
              element={<GroupDatatableTab />}
            />
          </Route>
          <Route
            path="/groups/:id/committee/add-role"
            element={<GroupsAddRoleCommitteeTab />}
          />

          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/create" element={<CreateGroups />} />
          <Route path="/groups/:id/edit" element={<EditGroups />} />
          <Route
            path="/groups/:id/actions/activate"
            element={<ActivateGroup />}
          />
          <Route
            path="/groups/:id/actions/transfer-clients"
            element={<TransferClients />}
          />
          <Route
            path="/groups/:id/actions/manage-members"
            element={<ManageGroupMembers />}
          />
          <Route
            path="/groups/:id/actions/attach-meeting"
            element={<AttachMeeting />}
          />

          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/GoodwillCredit"
            element={
              <MakeRepayment command="goodwillCredit" title="Goodwill Credit" />
            }
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/InterestPaymentWaiver"
            element={
              <MakeRepayment
                command="interestPaymentWaiver"
                title="Interest Payment Waiver"
              />
            }
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/PayoutRefund"
            element={
              <MakeRepayment command="payoutRefund" title="Payout Refund" />
            }
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/MerchantIssuedRefund"
            element={
              <MakeRepayment
                command="merchantIssuedRefund"
                title="Merchant Issued Refund"
              />
            }
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/AddLoanCharge"
            element={<AddLoanCharge />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Approve"
            element={<ApproveLoan />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Reject"
            element={<RejectLoan />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/WithdrawnByClient"
            element={<WithdrawByClient />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/AddCollateral"
            element={<AddCollateral />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/ViewGuarantors"
            element={<ViewGuarantors />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/CreateGuarantor"
            element={<CreateGuarantor />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/LoanScreenReports"
            element={<LoanScreenReports />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/AssignLoanOfficer"
            element={<AssignLoanOfficer />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Disburse"
            element={<Disburse />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/DisbursetoSavings"
            element={<DisburseToSavingsAccount />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/UndoApproval"
            element={<UndoApproval />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Delete"
            element={<DeleteLoan />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Foreclosure"
            element={<Foreclosure />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/MakeRepayment"
            element={<MakeRepayment />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/UndoDisbursal"
            element={<UndoDisbursal />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/AddInterestPause"
            element={<AddInterestPause />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/PrepayLoan"
            element={<PrepayLoan />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Charge-Off"
            element={<ChargeOff />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Re-Age"
            element={<LoanReaging />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Re-Amortize"
            element={<LoanReamortize />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/WaiveInterest"
            element={<WaiveInterest />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Reschedule"
            element={<LoanReschedule />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/WriteOff"
            element={<WriteOffPage />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Close-as-Rescheduled"
            element={<CloseAsRescheduled />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Close"
            element={<LoansAccountClose />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/SellLoan"
            element={<SellLoan />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/AttachLoanOriginator"
            element={<AttachLoanOriginator />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/Modify"
            element={<ModifyLoanApplication />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/RecoverFromGuarantor"
            element={<RecoverFromGuarantor />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/ContractTermination"
            element={<ContractTermination />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/EditRepaymentSchedule"
            element={<EditRepaymentSchedule />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/CreditBalanceRefund"
            element={
              <MakeRepayment
                command="creditBalanceRefund"
                title="Credit Balance Refund"
                prefillAmount
                showPaymentType={false}
              />
            }
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/RecoveryPayment"
            element={
              <MakeRepayment
                command="recoverypayment"
                title="Recovery Payment"
                prefillAmount
              />
            }
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/actions/UndoWriteOff"
            element={<UndoWriteOff />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/charges/:chargeId/adjustment"
            element={<AdjustLoanCharge />}
          />

          {/* Centers */}
          <Route path="/centers" element={<Centers />} />
          <Route path="/centers/create" element={<CreateCenters />} />
          <Route path="centers/:id/edit" element={<EditCenters />} />
          <Route
            path="/centers/:id/actions/activate"
            element={<ActivateCenters />}
          />
          <Route path="/centers/:id/actions/close" element={<CloseCenters />} />
          <Route
            path="/centers/:id/actions/assign-staff"
            element={<CenterAssignStaff />}
          />
          <Route
            path="/centers/:id/actions/attach-meeting"
            element={<AttachCenterMeeting />}
          />
          <Route path="/centers/:id" element={<CentersView />}>
            <Route path="general" element={<CentersGeneralTab />} />
            <Route path="notes" element={<CentersNotesTab />} />
          </Route>

          {/* Savings Product */}
          {(['clients', 'groups'] as const).map(owner => {
            const account = `/${owner}/:groupId/savings-accounts/:accountId`
            return (
              <Fragment key={`savings-${owner}`}>
                <Route path={account} element={<SavingsAccountView />}>
                  <Route path="general" element={<SavingProductGeneralTab />} />
                  <Route
                    path="transactions"
                    element={<SavingProductTransactionTab />}
                  />
                  <Route path="charges" element={<SavingProductChargesTab />} />
                  <Route path="documents" element={<SavingsDocumentsTab />} />
                  <Route path="notes" element={<SavingsNotesTab />} />
                </Route>
                <Route
                  path={`${account}/actions/Approve`}
                  element={<ApproveSavingAccount />}
                />
                <Route
                  path={`${account}/actions/Reject`}
                  element={<RejectSavingsAccount />}
                />
                <Route
                  path={`${account}/actions/AddCharge`}
                  element={<AddChargeSavingsAccount />}
                />
                <Route
                  path={`${account}/actions/AssignStaff`}
                  element={<SavingsAccountAssignStaff />}
                />
                <Route
                  path={`${account}/actions/Activate`}
                  element={<ActivateSavingsAccount />}
                />
                <Route
                  path={`${account}/actions/UndoApproval`}
                  element={<UndoApprovalSavingsAccount />}
                />
                <Route
                  path={`${account}/actions/Deposit`}
                  element={<SavingsAccountTransactions command="deposit" />}
                />
                <Route
                  path={`${account}/actions/Withdrawal`}
                  element={<SavingsAccountTransactions command="withdrawal" />}
                />
                <Route
                  path={`${account}/actions/TransferFunds`}
                  element={<TransferFunds />}
                />
                {/* Close, interest, block/unblock, hold, withdraw and delete */}
                <Route
                  path={`${account}/actions/:action`}
                  element={<SavingsAccountCommand />}
                />
              </Fragment>
            )
          })}

          {/* Loans */}
          <Route
            path="/groups/:groupId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
          <Route
            path="/clients/:clientId/loans-accounts/:loanId/transactions/:transactionId"
            element={<ViewLoanTransaction />}
          />
          <Route
            path="/groups/:groupId/loans-accounts/:loanId"
            element={<LoansView />}
          >
            <Route path="general" element={<LoansGeneralTab />} />
            <Route path="dashboard" element={<LoansDashboardTab />} />
            <Route path="accountdetail" element={<LoansAccountDetails />} />
            <Route
              path="repayment-schedule"
              element={<LoansRepaymentScheduleTab />}
            />
            <Route path="transactions" element={<LoansTransactions />} />
            <Route path="loan-collateral" element={<LoansCollateralTab />} />
            <Route
              path="term-variations"
              element={<LoansTermVariationsTab />}
            />
            <Route path="loan-documents" element={<LoansDocumentsTab />} />
            <Route path="notes" element={<LoansNotesTab />} />
            <Route path="originators" element={<LoansOriginatorsTab />} />
            <Route path="charges" element={<LoansChargesTab />} />
            <Route path="guarantors" element={<LoansGuarantorsTab />} />
            <Route
              path="overdue-charges"
              element={<LoansOverdueChargesTab />}
            />
            <Route
              path="original-schedule"
              element={<LoansOriginalScheduleTab />}
            />
            <Route
              path="floating-interest-rates"
              element={<LoansFloatingInterestRatesTab />}
            />
            <Route
              path="loan-tranche-details"
              element={<LoansTrancheDetailsTab />}
            />
            <Route
              path="deferred-income"
              element={<LoansDeferredIncomeTab />}
            />
            <Route path="buy-down-fees" element={<LoansBuyDownFeesTab />} />
            <Route
              path="delinquency-tags"
              element={<LoansDelinquencyTagsTab />}
            />
            <Route
              path="standing-instructions"
              element={<LoansStandingInstructionsTab />}
            />
            <Route
              path="datatables/:datatableName"
              element={<LoanDatatableTab />}
            />
          </Route>
        </Route>
      </Route>

      {CopilotStates && (
        <Route path="/dev/copilot-states" element={<CopilotStates />} />
      )}

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default AppRoutes
