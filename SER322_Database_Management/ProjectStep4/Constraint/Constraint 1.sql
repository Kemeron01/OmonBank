ALTER TABLE card_request
ALTER COLUMN request_status SET DEFAULT 'pending';

INSERT INTO card_request (customer_id, account_no, request_type, card_type, card_form, requested_at)
VALUES (2, '1002', 'new', 'debit', 'virtual', NOW());
