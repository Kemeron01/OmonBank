SELECT p.bank_name, a.currency_code,
       SUM(p.amount) / 100 AS total_amount,
       MAX(p.amount) / 100 AS biggest_payment,
       MIN(p.amount) / 100 AS smallest_payment
FROM payment_instruction p
STRAIGHT_JOIN account a ON a.account_no = p.account_no
STRAIGHT_JOIN customer cu ON cu.customer_id = a.customer_id
WHERE p.payment_type = 'outer'
  AND p.payment_status = 'completed'
  AND cu.customer_type = 'individual'
GROUP BY p.bank_name, a.currency_code
ORDER BY a.currency_code, total_amount DESC;
