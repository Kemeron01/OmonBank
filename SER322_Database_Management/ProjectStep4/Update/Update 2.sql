UPDATE payment_instruction
SET payment_status = 'held'
WHERE payment_type = 'outer'
  AND payment_status = 'pending'
  AND amount >= 2000000
  AND purpose <> 'Utilities';
