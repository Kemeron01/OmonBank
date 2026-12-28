SELECT instruction_id, amount / 100 AS amount,
       GREATEST(amount / 100 * 0.01, 50) AS fee
FROM payment_instruction
WHERE payment_type = 'outer' AND payment_status = 'completed'
ORDER BY amount;
