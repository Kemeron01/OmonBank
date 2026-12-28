SELECT d.department_name, s.first_name, s.last_name, s.employee_role,
       MIN(e.hire_date) AS first_hired,
       MAX(e.hire_date) AS last_hired
FROM employee e
INNER JOIN employee s ON s.employee_id = e.supervisor_id
INNER JOIN department d ON d.department_id = s.department_id
GROUP BY d.department_name, s.employee_id, s.first_name, s.last_name, s.employee_role
ORDER BY d.department_name, last_hired DESC;
