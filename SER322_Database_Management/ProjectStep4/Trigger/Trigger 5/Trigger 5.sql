DELIMITER //
CREATE TRIGGER log_tariff_rate
AFTER UPDATE ON loan_tariff
FOR EACH ROW
BEGIN
  IF NEW.interest_rate <> OLD.interest_rate THEN
    INSERT INTO audit_log (message)
    VALUES (CONCAT('Tariff ', NEW.tariff_id, ': ',
                   ROUND(OLD.interest_rate / 10000, 2), '% -> ',
                   ROUND(NEW.interest_rate / 10000, 2), '%'));
  END IF;
END //
DELIMITER ;
