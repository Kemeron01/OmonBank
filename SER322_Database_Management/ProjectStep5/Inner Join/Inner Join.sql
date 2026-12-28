SELECT l.loan_id, i.first_name, i.last_name,
       MIN(s.due_date) AS oldest_payment,
       MAX(s.due_late_fee) / 100 AS biggest_fee,
       SUM(s.due_late_fee + s.due_interest + s.due_principal) / 100 AS total_debt
FROM loan l
INNER JOIN loan_application la ON la.loan_application_id = l.loan_application_id
INNER JOIN individual i ON i.customer_id = la.customer_id
INNER JOIN installment s ON s.loan_id = l.loan_id
WHERE l.loan_status = 'overdue'
  AND s.paid_principal < s.due_principal
  AND s.due_date < '2026-12-28'
GROUP BY l.loan_id, i.first_name, i.last_name
ORDER BY total_debt DESC;
