CREATE TABLE audit_log (
  log_id bigint PRIMARY KEY AUTO_INCREMENT,
  message varchar(255) NOT NULL,
  created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
);
