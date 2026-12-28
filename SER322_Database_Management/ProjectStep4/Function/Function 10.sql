SELECT alert_id, alert_level, IF(case_id IS NULL, 'New', 'In work') AS alert_state
FROM fraud_alert
WHERE alert_level IN ('medium', 'high')
ORDER BY alert_id;
