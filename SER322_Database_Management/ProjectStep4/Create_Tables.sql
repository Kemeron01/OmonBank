CREATE DATABASE omon_bank;
USE omon_bank;

CREATE TABLE department (
  department_id bigint PRIMARY KEY AUTO_INCREMENT,
  department_code varchar(30) UNIQUE NOT NULL,
  department_name varchar(100) NOT NULL
);

CREATE TABLE department_location (
  department_id bigint NOT NULL,
  location varchar(150) NOT NULL,
  PRIMARY KEY (department_id, location),
  FOREIGN KEY (department_id) REFERENCES department (department_id)
);

CREATE TABLE employee (
  employee_id bigint PRIMARY KEY AUTO_INCREMENT,
  department_id bigint NOT NULL,
  supervisor_id bigint,
  first_name varchar(100) NOT NULL,
  last_name varchar(100) NOT NULL,
  email varchar(254) UNIQUE NOT NULL,
  employee_role varchar(100) NOT NULL,
  hire_date date NOT NULL,
  FOREIGN KEY (department_id) REFERENCES department (department_id),
  FOREIGN KEY (supervisor_id) REFERENCES employee (employee_id)
);

CREATE TABLE customer (
  customer_id bigint PRIMARY KEY AUTO_INCREMENT,
  customer_type varchar(20) NOT NULL,
  email varchar(254) NOT NULL,
  street varchar(200) NOT NULL,
  city varchar(100) NOT NULL,
  zip_code varchar(20) NOT NULL,
  customer_status varchar(20) NOT NULL,
  risk_rating varchar(10)
);

CREATE TABLE individual (
  customer_id bigint PRIMARY KEY,
  first_name varchar(100) NOT NULL,
  last_name varchar(100) NOT NULL,
  birth_date date NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id)
);

CREATE TABLE corporate (
  customer_id bigint PRIMARY KEY,
  company_name varchar(200) NOT NULL,
  registration_no varchar(50) NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id)
);

CREATE TABLE customer_phone (
  customer_id bigint NOT NULL,
  phone varchar(20) NOT NULL,
  PRIMARY KEY (customer_id, phone),
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id)
);

CREATE TABLE corporate_owner (
  customer_id bigint NOT NULL,
  owner_name varchar(200) NOT NULL,
  PRIMARY KEY (customer_id, owner_name),
  FOREIGN KEY (customer_id) REFERENCES corporate (customer_id)
);

CREATE TABLE identity_document (
  customer_id bigint NOT NULL,
  document_no varchar(30) NOT NULL,
  document_type varchar(30) NOT NULL,
  expiry_date date NOT NULL,
  PRIMARY KEY (customer_id, document_no),
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id)
);

CREATE TABLE registration_application (
  application_id bigint PRIMARY KEY AUTO_INCREMENT,
  customer_id bigint NOT NULL,
  channel varchar(20) NOT NULL,
  submitted_at datetime NOT NULL,
  application_status varchar(20) NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id)
);

CREATE TABLE verification_record (
  verification_id bigint PRIMARY KEY AUTO_INCREMENT,
  application_id bigint NOT NULL,
  employee_id bigint NOT NULL,
  verification_result varchar(20) NOT NULL,
  verified_at datetime NOT NULL,
  FOREIGN KEY (application_id) REFERENCES registration_application (application_id),
  FOREIGN KEY (employee_id) REFERENCES employee (employee_id)
);

CREATE TABLE user_account (
  user_id bigint PRIMARY KEY AUTO_INCREMENT,
  email varchar(254) UNIQUE NOT NULL,
  password_hash varchar(100) NOT NULL,
  customer_id bigint UNIQUE,
  employee_id bigint UNIQUE,
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id),
  FOREIGN KEY (employee_id) REFERENCES employee (employee_id)
);

CREATE TABLE session (
  token_hash varchar(64) PRIMARY KEY,
  user_id bigint NOT NULL,
  expires_at datetime NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_account (user_id)
);

CREATE TABLE idempotency_key (
  user_id bigint NOT NULL,
  request_key varchar(36) NOT NULL,
  request_hash varchar(64) NOT NULL,
  response_status int NOT NULL,
  response_body text NOT NULL,
  PRIMARY KEY (user_id, request_key),
  FOREIGN KEY (user_id) REFERENCES user_account (user_id)
);

CREATE TABLE watchlist (
  list_id bigint PRIMARY KEY AUTO_INCREMENT,
  list_name varchar(100) NOT NULL,
  list_type varchar(20) NOT NULL
);

CREATE TABLE screens (
  employee_id bigint NOT NULL,
  customer_id bigint NOT NULL,
  list_id bigint NOT NULL,
  screened_at datetime NOT NULL,
  screening_result varchar(20) NOT NULL,
  PRIMARY KEY (employee_id, customer_id, list_id),
  FOREIGN KEY (employee_id) REFERENCES employee (employee_id),
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id),
  FOREIGN KEY (list_id) REFERENCES watchlist (list_id)
);

CREATE TABLE compliance_check (
  check_id bigint PRIMARY KEY AUTO_INCREMENT,
  application_id bigint UNIQUE NOT NULL,
  employee_id bigint NOT NULL,
  check_type varchar(10) NOT NULL,
  check_result varchar(20) NOT NULL,
  checked_at datetime NOT NULL,
  FOREIGN KEY (application_id) REFERENCES registration_application (application_id),
  FOREIGN KEY (employee_id) REFERENCES employee (employee_id)
);

CREATE TABLE currency (
  currency_code varchar(3) PRIMARY KEY,
  currency_name varchar(50) NOT NULL
);

CREATE TABLE spread_configuration (
  spread_id bigint PRIMARY KEY AUTO_INCREMENT,
  buy_spread bigint NOT NULL,
  sell_spread bigint NOT NULL,
  valid_from datetime NOT NULL
);

CREATE TABLE exchange_rate (
  rate_id bigint PRIMARY KEY AUTO_INCREMENT,
  base_currency varchar(3) NOT NULL,
  quote_currency varchar(3) NOT NULL,
  spread_id bigint,
  entered_by bigint,
  approved_by bigint,
  buy_rate bigint NOT NULL,
  sell_rate bigint NOT NULL,
  valid_from datetime NOT NULL,
  is_override boolean NOT NULL,
  rate_status varchar(20) NOT NULL,
  FOREIGN KEY (base_currency) REFERENCES currency (currency_code),
  FOREIGN KEY (quote_currency) REFERENCES currency (currency_code),
  FOREIGN KEY (spread_id) REFERENCES spread_configuration (spread_id),
  FOREIGN KEY (entered_by) REFERENCES employee (employee_id),
  FOREIGN KEY (approved_by) REFERENCES employee (employee_id)
);

CREATE TABLE account (
  account_no varchar(20) PRIMARY KEY,
  customer_id bigint,
  currency_code varchar(3) NOT NULL,
  account_type varchar(20) NOT NULL,
  current_balance bigint NOT NULL DEFAULT 0,
  hold_balance bigint NOT NULL DEFAULT 0,
  account_status varchar(20) NOT NULL,
  opened_at datetime NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id),
  FOREIGN KEY (currency_code) REFERENCES currency (currency_code)
);

CREATE TABLE payment_instruction (
  instruction_id bigint PRIMARY KEY AUTO_INCREMENT,
  account_no varchar(20) NOT NULL,
  payment_type varchar(20) NOT NULL,
  to_account_no varchar(34) NOT NULL,
  bank_name varchar(100) NOT NULL DEFAULT '',
  amount bigint NOT NULL,
  purpose varchar(200) NOT NULL,
  payment_status varchar(20) NOT NULL,
  created_at datetime NOT NULL,
  FOREIGN KEY (account_no) REFERENCES account (account_no)
);

CREATE TABLE card_request (
  request_id bigint PRIMARY KEY AUTO_INCREMENT,
  customer_id bigint NOT NULL,
  account_no varchar(20) NOT NULL,
  replaces_card_id bigint,
  request_type varchar(20) NOT NULL,
  card_type varchar(20) NOT NULL,
  card_form varchar(20) NOT NULL,
  requested_at datetime NOT NULL,
  request_status varchar(20) NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id),
  FOREIGN KEY (account_no) REFERENCES account (account_no)
);

CREATE TABLE card (
  card_id bigint PRIMARY KEY AUTO_INCREMENT,
  account_no varchar(20) NOT NULL,
  request_id bigint UNIQUE NOT NULL,
  last_digits varchar(4) NOT NULL,
  card_type varchar(20) NOT NULL,
  card_form varchar(20) NOT NULL,
  expiry_date date NOT NULL,
  FOREIGN KEY (account_no) REFERENCES account (account_no),
  FOREIGN KEY (request_id) REFERENCES card_request (request_id)
);

ALTER TABLE card_request ADD FOREIGN KEY (replaces_card_id) REFERENCES card (card_id);

CREATE TABLE card_limit (
  card_id bigint NOT NULL,
  limit_type varchar(20) NOT NULL,
  max_amount bigint NOT NULL,
  PRIMARY KEY (card_id, limit_type),
  FOREIGN KEY (card_id) REFERENCES card (card_id)
);

CREATE TABLE card_status_record (
  card_id bigint NOT NULL,
  changed_at datetime NOT NULL,
  card_status varchar(20) NOT NULL,
  change_reason varchar(200) NOT NULL,
  changed_by_bank boolean NOT NULL,
  PRIMARY KEY (card_id, changed_at),
  FOREIGN KEY (card_id) REFERENCES card (card_id)
);

CREATE TABLE transaction (
  transaction_id bigint PRIMARY KEY AUTO_INCREMENT,
  account_no varchar(20) NOT NULL,
  instruction_id bigint UNIQUE,
  card_id bigint,
  transaction_type varchar(20) NOT NULL,
  amount bigint NOT NULL,
  transaction_status varchar(20) NOT NULL,
  description varchar(200) NOT NULL,
  created_at datetime NOT NULL,
  FOREIGN KEY (account_no) REFERENCES account (account_no),
  FOREIGN KEY (instruction_id) REFERENCES payment_instruction (instruction_id),
  FOREIGN KEY (card_id) REFERENCES card (card_id)
);

CREATE TABLE ledger_entry (
  transaction_id bigint NOT NULL,
  entry_no int NOT NULL,
  account_no varchar(20) NOT NULL,
  entry_side varchar(10) NOT NULL,
  amount bigint NOT NULL,
  PRIMARY KEY (transaction_id, entry_no),
  FOREIGN KEY (transaction_id) REFERENCES transaction (transaction_id),
  FOREIGN KEY (account_no) REFERENCES account (account_no)
);

CREATE TABLE monitoring_rule (
  rule_id bigint PRIMARY KEY AUTO_INCREMENT,
  rule_type varchar(20) NOT NULL,
  max_value bigint NOT NULL
);

CREATE TABLE investigation_case (
  case_id bigint PRIMARY KEY AUTO_INCREMENT,
  employee_id bigint NOT NULL,
  case_status varchar(20) NOT NULL,
  case_decision varchar(20),
  FOREIGN KEY (employee_id) REFERENCES employee (employee_id)
);

CREATE TABLE fraud_alert (
  alert_id bigint PRIMARY KEY AUTO_INCREMENT,
  transaction_id bigint NOT NULL,
  rule_id bigint NOT NULL,
  case_id bigint,
  alert_level varchar(10) NOT NULL,
  created_at datetime NOT NULL,
  FOREIGN KEY (transaction_id) REFERENCES transaction (transaction_id),
  FOREIGN KEY (rule_id) REFERENCES monitoring_rule (rule_id),
  FOREIGN KEY (case_id) REFERENCES investigation_case (case_id)
);

CREATE TABLE loan_tariff (
  tariff_id bigint PRIMARY KEY AUTO_INCREMENT,
  currency_code varchar(3) NOT NULL,
  interest_rate bigint NOT NULL,
  max_amount bigint NOT NULL,
  term_months int NOT NULL,
  late_fee bigint NOT NULL,
  FOREIGN KEY (currency_code) REFERENCES currency (currency_code)
);

CREATE TABLE loan_application (
  loan_application_id bigint PRIMARY KEY AUTO_INCREMENT,
  customer_id bigint NOT NULL,
  tariff_id bigint NOT NULL,
  account_no varchar(20) NOT NULL,
  employee_id bigint,
  amount bigint NOT NULL,
  application_status varchar(20) NOT NULL,
  submitted_at datetime NOT NULL,
  decision_date datetime,
  FOREIGN KEY (customer_id) REFERENCES customer (customer_id),
  FOREIGN KEY (tariff_id) REFERENCES loan_tariff (tariff_id),
  FOREIGN KEY (account_no) REFERENCES account (account_no),
  FOREIGN KEY (employee_id) REFERENCES employee (employee_id)
);

CREATE TABLE loan (
  loan_id bigint PRIMARY KEY AUTO_INCREMENT,
  loan_application_id bigint UNIQUE NOT NULL,
  account_no varchar(20) NOT NULL,
  principal bigint NOT NULL,
  start_date date NOT NULL,
  loan_status varchar(20) NOT NULL,
  FOREIGN KEY (loan_application_id) REFERENCES loan_application (loan_application_id),
  FOREIGN KEY (account_no) REFERENCES account (account_no)
);

CREATE TABLE installment (
  loan_id bigint NOT NULL,
  installment_no int NOT NULL,
  due_date date NOT NULL,
  due_late_fee bigint NOT NULL DEFAULT 0,
  due_interest bigint NOT NULL,
  due_principal bigint NOT NULL,
  paid_late_fee bigint NOT NULL DEFAULT 0,
  paid_interest bigint NOT NULL DEFAULT 0,
  paid_principal bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (loan_id, installment_no),
  FOREIGN KEY (loan_id) REFERENCES loan (loan_id)
);

CREATE TABLE covers (
  transaction_id bigint NOT NULL,
  loan_id bigint NOT NULL,
  installment_no int NOT NULL,
  amount_applied bigint NOT NULL,
  PRIMARY KEY (transaction_id, loan_id, installment_no),
  FOREIGN KEY (transaction_id) REFERENCES transaction (transaction_id),
  FOREIGN KEY (loan_id, installment_no) REFERENCES installment (loan_id, installment_no)
);

CREATE TABLE delinquency_case (
  delinquency_id bigint PRIMARY KEY AUTO_INCREMENT,
  loan_id bigint NOT NULL,
  opened_at datetime NOT NULL,
  case_stage varchar(20) NOT NULL,
  closed_at datetime,
  FOREIGN KEY (loan_id) REFERENCES loan (loan_id)
);

CREATE INDEX idx_transaction_account ON transaction (account_no, created_at);
CREATE INDEX idx_transaction_card ON transaction (card_id, created_at);
CREATE INDEX idx_rate_search ON exchange_rate (base_currency, quote_currency, rate_status, valid_from);
