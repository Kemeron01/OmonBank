ALTER TABLE watchlist
ADD CONSTRAINT uq_list_name UNIQUE (list_name);

INSERT INTO watchlist (list_name, list_type) VALUES ('PEP List', 'pep');
