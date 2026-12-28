DELIMITER //
CREATE TRIGGER check_rate_approver
BEFORE UPDATE ON exchange_rate
FOR EACH ROW
BEGIN
  IF NEW.approved_by = NEW.entered_by THEN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'You cannot approve your own rate';
  END IF;
END //
DELIMITER ;
