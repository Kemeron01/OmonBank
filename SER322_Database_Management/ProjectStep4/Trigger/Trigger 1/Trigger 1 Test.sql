SELECT customer_id, email FROM customer ORDER BY customer_id DESC LIMIT 1;

INSERT INTO customer (customer_type, email, street, city, zip_code, customer_status)
VALUES ('individual', '  Ali.Valiyev@Example.COM ', 'Navoi Avenue 1', 'Tashkent', '100011', 'pending');

SELECT customer_id, email FROM customer ORDER BY customer_id DESC LIMIT 1;
