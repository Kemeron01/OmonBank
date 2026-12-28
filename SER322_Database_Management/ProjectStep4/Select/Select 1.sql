SELECT customer_id, email, city, risk_rating
FROM customer
WHERE customer_status = 'active'
  AND risk_rating IN ('medium', 'high')
  AND city <> 'Tashkent'
ORDER BY city, customer_id;
