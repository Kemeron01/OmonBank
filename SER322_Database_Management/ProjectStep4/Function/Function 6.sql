SELECT account_no, current_balance / 100 AS balance,
       ROUND(current_balance / 100 * POWER(1.1, 2), 2) AS after_two_years
FROM account
WHERE account_type = 'savings'
  AND currency_code = 'UZS'
  AND account_status = 'active';
