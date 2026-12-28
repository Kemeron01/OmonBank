INSERT INTO card_limit (card_id, limit_type, max_amount)
VALUES
  (1, 'international', 100000000),
  (2, 'international', 1000000),
  (3, 'international', 1000000) AS new_limit
ON DUPLICATE KEY UPDATE max_amount = new_limit.max_amount;
