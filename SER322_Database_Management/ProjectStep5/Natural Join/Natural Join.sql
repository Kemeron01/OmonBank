SELECT customer_id, email, risk_rating, channel, check_type, check_result, checked_at
FROM customer
NATURAL JOIN registration_application
NATURAL JOIN compliance_check
WHERE check_result = 'rejected'
ORDER BY checked_at;
