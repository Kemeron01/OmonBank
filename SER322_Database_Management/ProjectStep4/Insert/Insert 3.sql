INSERT INTO exchange_rate
  (base_currency, quote_currency, spread_id, entered_by, approved_by,
   buy_rate, sell_rate, valid_from, is_override, rate_status)
VALUES
  ('USD', 'UZS', NULL, 107, NULL,
   12100 * 0.99 * 10000, 12100 * 1.01 * 10000,
   '2027-01-04 08:00:00', TRUE, 'pending'),
  ('EUR', 'UZS', NULL, 107, NULL,
   13600 * 0.99 * 10000, 13600 * 1.01 * 10000,
   '2027-01-04 08:00:00', TRUE, 'pending');
