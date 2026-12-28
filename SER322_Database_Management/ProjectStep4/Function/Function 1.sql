SELECT base_currency, valid_from, ROUND(sell_rate / 10000, 2) AS sell_rate
FROM exchange_rate
WHERE rate_status = 'published'
ORDER BY valid_from DESC;
