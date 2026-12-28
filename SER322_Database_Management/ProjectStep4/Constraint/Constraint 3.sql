ALTER TABLE identity_document
ADD CONSTRAINT uq_document UNIQUE (document_type, document_no);

INSERT INTO identity_document (customer_id, document_no, document_type, expiry_date)
VALUES (3, 'DOC001', 'passport', '2030-01-01');
