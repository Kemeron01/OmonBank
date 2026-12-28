ALTER TABLE installment
ADD CONSTRAINT chk_paid_principal CHECK (paid_principal <= due_principal);

UPDATE installment SET paid_principal = due_principal + 100 WHERE loan_id = 1 AND installment_no = 1;
