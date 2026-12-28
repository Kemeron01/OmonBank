DELETE FROM card_status_record
WHERE card_status = 'inactive'
  AND changed_by_bank = TRUE
  AND change_reason LIKE 'Issued%'
  AND changed_at < '2026-03-01';
