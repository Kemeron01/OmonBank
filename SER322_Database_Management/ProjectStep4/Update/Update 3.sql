UPDATE installment
SET due_late_fee = due_late_fee * 1.5
WHERE paid_principal < due_principal
  AND (due_date < '2026-09-29'
    OR (due_date < '2026-10-29' AND due_principal >= 1000000));
