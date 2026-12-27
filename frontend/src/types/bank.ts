export interface Session {
  kind: 'customer' | 'employee'
  email: string
  display_name: string
  customer_id: string | null
  customer_status: 'pending' | 'active' | 'rejected' | 'blocked' | null
  employee_id: string | null
  department: string | null
}

export interface Address {
  street: string
  city: string
  zip: string
}

export interface Customer {
  customer_id: string
  type: 'individual' | 'corporate'
  email: string
  phones: string[]
  address: Address
  status: 'pending' | 'active' | 'rejected' | 'blocked'
  first_name?: string
  last_name?: string
  birth_date?: string
  company_name?: string
  registration_no?: string
}

export interface CustomerForStaff extends Customer {
  risk_rating: 'low' | 'medium' | 'high' | null
}

export interface IdentityDocument {
  document_no: string
  type: 'passport' | 'id_card' | 'company_certificate'
  expiry_date: string
}

export interface RegistrationApplication {
  application_id: string
  customer_id: string
  channel: 'web' | 'mobile' | 'branch'
  submitted_at: string
  status: 'submitted' | 'approved' | 'rejected'
}

export interface VerificationRecord {
  verification_id: string
  result: 'passed' | 'failed'
  verified_at: string
  employee_id: string
}

export interface Watchlist {
  list_id: string
  name: string
  type: string
}

export interface ScreeningRecord {
  list_id: string
  list_name: string
  result: 'clear' | 'match'
  screened_at: string
  employee_id: string
}

export interface ComplianceCheck {
  check_id: string
  type: 'kyc' | 'kyb'
  result: 'approved' | 'rejected'
  checked_at: string
  employee_id: string
}

export interface ApplicationDetails {
  application: RegistrationApplication
  customer: CustomerForStaff
  documents: IdentityDocument[]
  verifications: VerificationRecord[]
  compliance_check: ComplianceCheck | null
  screenings: ScreeningRecord[]
}

export interface Account {
  account_no: string
  currency_code: string
  type: 'checking' | 'savings'
  status: 'active' | 'frozen' | 'closed'
  current_balance: number
  hold_balance: number
  available_balance: number
  opened_at: string
}

export interface StaffAccount extends Account {
  customer_id: string
}

export interface LedgerEntry {
  entry_no: number
  account_no: string
  side: 'debit' | 'credit'
  amount: number
}

export interface Transaction {
  transaction_id: string
  type: string
  amount: number
  currency_code: string
  direction?: 'in' | 'out'
  status: string
  description: string
  created_at: string
  card_id: string | null
  payment_id: string | null
  entries?: LedgerEntry[]
}

export interface Page<T> {
  items: T[]
  total: number
}

export interface Payment {
  payment_id: string
  from_account_no: string
  type: 'inner' | 'outer'
  to_account_no: string
  bank_name?: string
  amount: number
  purpose: string
  status: string
  transaction_id: string
  created_at: string
}

export interface PaymentQuote {
  amount: number
  currency_code: string
  receiver_amount: number
  receiver_currency_code: string
  rate: string | null
}

export interface CardLimit {
  limit_type: 'daily' | 'monthly' | 'online' | 'international' | 'atm'
  max_amount: number
}

export interface Card {
  card_id: string
  account_no: string
  masked_number: string
  type: 'debit' | 'credit'
  form: 'physical' | 'virtual'
  expiry_date: string
  status: string
  limits: CardLimit[]
}

export interface CardStatusRecord {
  status: string
  changed_at: string
  reason?: string
  changed_by_bank?: boolean
}

export interface CardRequest {
  request_id: string
  customer_id?: string
  type: 'new' | 'replacement'
  account_no: string
  card_type: 'debit' | 'credit'
  form: 'physical' | 'virtual'
  status: 'pending' | 'approved' | 'rejected'
  created_at?: string
}

export interface LoanTariff {
  tariff_id: string
  interest_rate: string
  max_amount: number
  currency_code: string
  term: number
  late_fee: number
}

export interface LoanApplication {
  loan_application_id: string
  customer_id?: string
  tariff_id: string
  account_no: string
  amount: number
  status: 'pending' | 'approved' | 'rejected'
  submitted_at?: string
  loan_id?: string | null
}

export interface Loan {
  loan_id: string
  loan_application_id: string
  account_no: string
  currency_code: string
  principal: number
  remaining_debt: number
  start_date: string
  status: 'active' | 'overdue' | 'closed'
}

export interface Installment {
  installment_no: number
  due_date: string
  amount_due: number
  amount_paid: number
  status: string
}

export interface LoanDetails extends Loan {
  schedule?: Installment[]
  installments?: Installment[]
}

export interface LoanPaymentResult {
  transaction_id: string
  late_fee_paid: number
  interest_paid: number
  principal_paid: number
  remaining_debt: number
}

export interface DelinquencyCase {
  delinquency_id: string
  loan_id: string
  customer_id: string
  opened_at: string
  days_overdue: number
  stage: 'reminder' | 'call' | 'collections'
}

export interface MonitoringRule {
  rule_id: string
  type: 'amount' | 'count'
  max_value: number
}

export interface FraudAlert {
  alert_id: string
  transaction_id: string
  rule_id: string
  case_id: string | null
  alert_level: 'low' | 'medium' | 'high'
  created_at: string
}

export interface InvestigationCase {
  case_id: string
  employee_id: string
  status: 'open' | 'closed'
  decision: 'release' | 'block' | null
  alerts: FraudAlert[]
}

export interface Currency {
  currency_code: string
  name: string
}

export interface ExchangeRate {
  base_currency: string
  quote_currency: string
  buy_rate: string
  sell_rate: string
  valid_from: string
}

export interface StaffRateRecord extends ExchangeRate {
  rate_id: string
  spread_id: string | null
  is_override: boolean
  status: 'pending' | 'published' | 'rejected'
  approved_by: string | null
}

export interface SpreadConfig {
  spread_id: string
  buy_spread: string
  sell_spread: string
  valid_from: string
}

export interface Department {
  department_id: string
  name: string
  locations: string[]
}

export interface Employee {
  employee_id: string
  first_name: string
  last_name: string
  email: string
  role: string
  department: string
  supervisor_id: string | null
  hire_date: string
}
