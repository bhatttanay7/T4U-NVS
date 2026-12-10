USE nvs_t4u_db;

SET @has_approval_status=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='shops' AND column_name='approval_status');
SET @ddl=IF(@has_approval_status=0,"ALTER TABLE shops ADD COLUMN approval_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved'",'SELECT 1');
PREPARE migration_stmt FROM @ddl; EXECUTE migration_stmt; DEALLOCATE PREPARE migration_stmt;
SET @ddl=IF(@has_approval_status=0,"UPDATE shops SET approval_status='pending' WHERE owner_user_id IS NOT NULL",'SELECT 1');
PREPARE migration_stmt FROM @ddl; EXECUTE migration_stmt; DEALLOCATE PREPARE migration_stmt;

SET @has_approval_note=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='shops' AND column_name='approval_note');
SET @ddl=IF(@has_approval_note=0,'ALTER TABLE shops ADD COLUMN approval_note VARCHAR(500) NULL','SELECT 1');
PREPARE migration_stmt FROM @ddl; EXECUTE migration_stmt; DEALLOCATE PREPARE migration_stmt;

SET @has_reviewed_by=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='shops' AND column_name='reviewed_by');
SET @ddl=IF(@has_reviewed_by=0,'ALTER TABLE shops ADD COLUMN reviewed_by INT NULL','SELECT 1');
PREPARE migration_stmt FROM @ddl; EXECUTE migration_stmt; DEALLOCATE PREPARE migration_stmt;

SET @has_reviewed_at=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='shops' AND column_name='reviewed_at');
SET @ddl=IF(@has_reviewed_at=0,'ALTER TABLE shops ADD COLUMN reviewed_at TIMESTAMP NULL','SELECT 1');
PREPARE migration_stmt FROM @ddl; EXECUTE migration_stmt; DEALLOCATE PREPARE migration_stmt;

SET @has_shop_index=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='shops' AND index_name='idx_shops_public_order');
SET @ddl=IF(@has_shop_index=0,'CREATE INDEX idx_shops_public_order ON shops(city,approval_status,name)','SELECT 1');
PREPARE migration_stmt FROM @ddl; EXECUTE migration_stmt; DEALLOCATE PREPARE migration_stmt;

SET @has_user_index=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='idx_users_directory_page');
SET @ddl=IF(@has_user_index=0,'CREATE INDEX idx_users_directory_page ON users(home_city,account_type,discoverable,display_name,id)','SELECT 1');
PREPARE migration_stmt FROM @ddl; EXECUTE migration_stmt; DEALLOCATE PREPARE migration_stmt;
