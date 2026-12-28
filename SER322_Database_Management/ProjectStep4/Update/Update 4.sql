UPDATE card_limit
SET max_amount = max_amount * 1.2
WHERE card_id BETWEEN 1 AND 20
  AND ((limit_type = 'daily' AND max_amount <= 500000)
    OR (limit_type = 'online' AND max_amount <= 200000));
