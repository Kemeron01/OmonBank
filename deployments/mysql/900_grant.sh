# Backend может читать и менять данные, но не таблицы.
docker_process_sql <<< "GRANT SELECT, INSERT, UPDATE, DELETE ON omon_bank.* TO 'omon'@'%';"
