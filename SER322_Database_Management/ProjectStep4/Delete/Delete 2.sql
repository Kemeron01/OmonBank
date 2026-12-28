DELETE FROM screens
WHERE list_id = 2
  AND screening_result = 'clear'
  AND screened_at < '2026-03-01';
