SELECT b.currency_code AS from_currency, q.currency_code AS to_currency
FROM currency b
CROSS JOIN currency q
LEFT JOIN exchange_rate r
       ON r.base_currency = b.currency_code
      AND r.quote_currency = q.currency_code
      AND r.rate_status = 'published'
WHERE b.currency_code <> q.currency_code
  AND r.rate_id IS NULL
ORDER BY from_currency, to_currency;
