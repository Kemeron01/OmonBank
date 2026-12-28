SELECT account_no, currency_code,
       current_balance / 100 AS balance,
       hold_balance / 100 AS on_hold,
       (current_balance - hold_balance) / 100 AS free_money
FROM account
WHERE account_status = 'active'
  AND account_type = 'checking'
  AND ((currency_code = 'USD' AND current_balance - hold_balance >= 6000000)
    OR (currency_code = 'EUR' AND current_balance - hold_balance >= 5000000)
    OR hold_balance > 0)
ORDER BY currency_code, free_money DESC;
