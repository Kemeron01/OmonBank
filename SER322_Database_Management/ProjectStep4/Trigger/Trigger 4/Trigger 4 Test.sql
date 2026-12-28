SELECT account_no, account_status FROM account WHERE account_no = '1001';

SELECT * FROM audit_log;

UPDATE account SET account_status = 'frozen' WHERE account_no = '1001';

SELECT account_no, account_status FROM account WHERE account_no = '1001';

SELECT * FROM audit_log;
