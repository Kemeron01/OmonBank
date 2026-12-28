SELECT card_id, max_amount / 100 AS old_limit,
       LEAST(max_amount / 100 * 1.2, 500000) AS new_limit
FROM card_limit
WHERE limit_type = 'daily'
ORDER BY card_id;
