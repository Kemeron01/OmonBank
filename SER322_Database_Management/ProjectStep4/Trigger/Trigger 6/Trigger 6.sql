CREATE TRIGGER log_deleted_screening
AFTER DELETE ON screens
FOR EACH ROW
INSERT INTO audit_log (message)
VALUES (CONCAT('Deleted screening: customer ', OLD.customer_id, ', result ', OLD.screening_result));
