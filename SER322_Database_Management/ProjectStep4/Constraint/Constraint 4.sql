ALTER TABLE exchange_rate
ADD CONSTRAINT chk_sell_rate CHECK (sell_rate >= buy_rate);

UPDATE exchange_rate SET sell_rate = 1 WHERE rate_id = 1;
