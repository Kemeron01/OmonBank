SELECT customer_id, customer_status, COALESCE(risk_rating, 'not checked') AS risk
FROM customer
WHERE customer_status IN ('pending', 'rejected');
