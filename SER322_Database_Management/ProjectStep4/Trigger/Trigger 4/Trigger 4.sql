DELIMITER //
CREATE TRIGGER log_account_status
AFTER UPDATE ON account
FOR EACH ROW
BEGIN
  IF NEW.account_status <> OLD.account_status THEN
    INSERT INTO audit_log (message)
    VALUES (CONCAT('Account ', NEW.account_no, ': ', OLD.account_status, ' -> ', NEW.account_status));
  END IF;
END //
DELIMITER ;
