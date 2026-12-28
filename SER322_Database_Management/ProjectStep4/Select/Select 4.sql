SELECT loan_id, installment_no, due_date,
       (due_late_fee + due_interest + due_principal) / 100 AS must_pay,
       (paid_late_fee + paid_interest + paid_principal) / 100 AS already_paid,
       (due_late_fee + due_interest + due_principal
        - paid_late_fee - paid_interest - paid_principal) / 100 AS left_to_pay
FROM installment
WHERE paid_principal < due_principal
  AND due_date < '2026-10-29'
  AND (due_late_fee > 0 OR paid_interest < due_interest)
ORDER BY due_date, left_to_pay DESC;
