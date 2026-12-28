UPDATE customer
SET risk_rating = 'low'
WHERE customer_status = 'pending'
  AND customer_type = 'individual'
  AND risk_rating IS NULL;
