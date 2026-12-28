SELECT account_no, currency_code,
       FLOOR(current_balance / 100 / 1000) AS bonus_points
FROM account
WHERE account_type = 'checking'
  AND account_status = 'active'
  AND currency_code IN ('USD', 'EUR')
ORDER BY account_no;
