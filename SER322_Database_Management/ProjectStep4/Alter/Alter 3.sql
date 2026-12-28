ALTER TABLE payment_instruction
ADD COLUMN executed_at datetime NULL AFTER created_at;
