SELECT instruction_id, amount, payment_status FROM payment_instruction WHERE instruction_id = 1;

UPDATE payment_instruction SET amount = 999 WHERE instruction_id = 1;

SELECT instruction_id, amount, payment_status FROM payment_instruction WHERE instruction_id = 1;
