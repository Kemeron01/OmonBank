ALTER TABLE account
ADD CONSTRAINT chk_hold_balance CHECK (hold_balance >= 0);

UPDATE account SET hold_balance = -500 WHERE account_no = '1001';
