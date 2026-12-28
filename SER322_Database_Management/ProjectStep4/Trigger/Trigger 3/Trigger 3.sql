DELIMITER //
CREATE TRIGGER protect_completed_payment
BEFORE UPDATE ON payment_instruction
FOR EACH ROW
BEGIN
  IF OLD.payment_status = 'completed' AND NEW.amount <> OLD.amount THEN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'A completed payment cannot be changed';
  END IF;
END //
DELIMITER ;
