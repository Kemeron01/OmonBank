DELETE FROM fraud_alert
WHERE alert_level = 'low'
  AND case_id IS NULL
  AND created_at < '2026-07-01';
