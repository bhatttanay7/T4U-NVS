USE nvs_t4u_db;

-- Remove the preview-only records created by the first prototype.
DELETE FROM shops WHERE is_demo=1 OR name IN ('Demo Chai Corner','Tea Post (Demo)','Kulhad House Demo');
DELETE FROM conversations WHERE id IN (SELECT conversation_id FROM conversation_members cm JOIN users u ON u.id=cm.user_id WHERE u.email LIKE '%.example.test');
DELETE FROM users WHERE email LIKE '%.example.test';
DELETE FROM franchises WHERE name='Chai Sutta Bar';

ALTER TABLE users MODIFY password_hash VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN is_registered BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN discoverable BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE franchises ADD COLUMN source_url VARCHAR(500) NULL;
ALTER TABLE shops ADD COLUMN listing_source_url VARCHAR(500) NULL;
ALTER TABLE shops ADD COLUMN directions_url VARCHAR(700) NULL;
ALTER TABLE shops ADD COLUMN verified_at DATE NULL;
ALTER TABLE reviews MODIFY user_id INT NULL;
ALTER TABLE shop_images MODIFY user_id INT NULL;

UPDATE franchises SET description='Tea cafe franchise with a listed Navsari outlet.',city_list=JSON_ARRAY('Navsari'),source_url='https://teapost.in/store-locator/' WHERE name='Tea Post';
INSERT IGNORE INTO franchises(name,description,city_list,source_url) VALUES('Patidar Rajwadi Chai','Tea franchise with a listed Navsari branch.','["Navsari"]','https://patidarrajwadichai.com/branches/');

CREATE TABLE IF NOT EXISTS shop_platform_ratings (
 id INT AUTO_INCREMENT PRIMARY KEY,
 shop_id INT NOT NULL,
 platform_name VARCHAR(60) NOT NULL,
 rating DECIMAL(2,1) NOT NULL,
 review_count INT NULL,
 source_url VARCHAR(500),
 checked_at DATE NOT NULL,
 UNIQUE KEY uq_shop_platform(shop_id,platform_name),
 FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
);
