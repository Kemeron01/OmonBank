SELECT rate_id, entered_by, approved_by, rate_status FROM exchange_rate WHERE rate_id = 39;

UPDATE exchange_rate SET approved_by = 107, rate_status = 'published' WHERE rate_id = 39;

UPDATE exchange_rate SET approved_by = 106, rate_status = 'published' WHERE rate_id = 39;

SELECT rate_id, entered_by, approved_by, rate_status FROM exchange_rate WHERE rate_id = 39;
