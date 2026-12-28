SELECT cu.customer_id, cu.email, a.account_no, a.currency_code,
       a.current_balance / 100 AS balance
FROM customer cu
INNER JOIN account a ON a.customer_id = cu.customer_id
LEFT JOIN card c ON c.account_no = a.account_no
WHERE c.card_id IS NULL
  AND cu.customer_status = 'active'
  AND a.account_status = 'active'
  AND a.account_type = 'checking'
  AND a.currency_code = 'USD'
  AND a.current_balance >= 6000000
ORDER BY balance DESC;
