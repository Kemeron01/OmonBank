SELECT tariff_id, currency_code, term_months,
       CEIL(max_amount / 100 / term_months) AS monthly_payment
FROM loan_tariff
ORDER BY tariff_id;
