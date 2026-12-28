SELECT account_no, currency_code, ABS(current_balance / 100) AS balance_size
FROM account
WHERE account_type = 'internal';
