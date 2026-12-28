DELETE FROM exchange_rate
WHERE (base_currency = 'RUB' AND rate_status = 'published' AND valid_from < '2026-04-01')
   OR rate_status = 'rejected'
   OR (rate_status = 'pending' AND approved_by IS NULL);
