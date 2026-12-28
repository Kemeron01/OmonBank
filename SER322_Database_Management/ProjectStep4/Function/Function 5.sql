SELECT check_id, check_type, MOD(check_id, 3) AS officer_group
FROM compliance_check
WHERE check_result = 'approved'
ORDER BY check_id;
