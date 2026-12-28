SELECT fa.alert_id, fa.alert_level, t.account_no, t.amount / 100 AS amount,
       ic.case_status, e.last_name AS analyst
FROM investigation_case ic
INNER JOIN employee e ON e.employee_id = ic.employee_id
RIGHT JOIN fraud_alert fa ON fa.case_id = ic.case_id
INNER JOIN transaction t ON t.transaction_id = fa.transaction_id
WHERE fa.alert_level = 'high'
ORDER BY fa.alert_id;
