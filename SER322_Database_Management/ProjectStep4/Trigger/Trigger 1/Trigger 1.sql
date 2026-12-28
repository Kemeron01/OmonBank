CREATE TRIGGER clean_customer_email
BEFORE INSERT ON customer
FOR EACH ROW
SET NEW.email = LOWER(TRIM(NEW.email));
