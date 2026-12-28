SELECT instruction_id, bank_name, amount / 100 AS total, payment_status, created_at
FROM payment_instruction
WHERE payment_type = 'outer'
  AND payment_status IN ('failed', 'cancelled', 'held')
  AND created_at BETWEEN '2026-08-01' AND '2026-12-31 23:59:59'
ORDER BY total DESC;
