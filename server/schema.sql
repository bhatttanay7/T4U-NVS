-- Legacy MySQL schema kept for reference. PostgreSQL deployments must use schema.postgres.sql.
CREATE DATABASE IF NOT EXISTS nvs_t4u_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE nvs_t4u_db;

CREATE TABLE IF NOT EXISTS users (
 id INT AUTO_INCREMENT PRIMARY KEY, display_name VARCHAR(100) NOT NULL, email VARCHAR(190) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL, account_type VARCHAR(20) NOT NULL DEFAULT 'user',
 home_city VARCHAR(80) NOT NULL DEFAULT 'Navsari', bio VARCHAR(240), avatar_url VARCHAR(500),
 is_registered BOOLEAN NOT NULL DEFAULT TRUE, discoverable BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS franchises (
 id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(140) NOT NULL UNIQUE, description TEXT, city_list JSON,
 source_url VARCHAR(500), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS shops (
 id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(160) NOT NULL, address VARCHAR(300) NOT NULL,
 area VARCHAR(100) NOT NULL, city VARCHAR(80) NOT NULL DEFAULT 'Navsari', latitude DECIMAL(10,7) NULL,
 longitude DECIMAL(10,7) NULL, franchise_id INT NULL, is_franchise BOOLEAN NOT NULL DEFAULT FALSE,
 owner_user_id INT NULL, owner_theme_key VARCHAR(40) NULL,
 approval_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved', approval_note VARCHAR(500), reviewed_by INT NULL, reviewed_at TIMESTAMP NULL,
 external_rating DECIMAL(2,1) NULL, external_rating_source VARCHAR(100), phone VARCHAR(30), description TEXT,
 listing_source_url VARCHAR(500), directions_url VARCHAR(700), is_demo BOOLEAN NOT NULL DEFAULT FALSE,
 verified_at DATE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX idx_shops_city(city),
 INDEX idx_shops_location(latitude,longitude), INDEX idx_shops_public_order(city,approval_status,name), FOREIGN KEY (franchise_id) REFERENCES franchises(id) ON DELETE SET NULL,
 FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS shop_platform_ratings (
 id INT AUTO_INCREMENT PRIMARY KEY, shop_id INT NOT NULL, platform_name VARCHAR(60) NOT NULL,
 rating DECIMAL(2,1) NOT NULL, review_count INT NULL, source_url VARCHAR(500), checked_at DATE NOT NULL,
 UNIQUE KEY uq_shop_platform(shop_id,platform_name), FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS reviews (
 id INT AUTO_INCREMENT PRIMARY KEY, shop_id INT NOT NULL, user_id INT NOT NULL, rating TINYINT NOT NULL,
 body TEXT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, CHECK(rating BETWEEN 1 AND 5),
 FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS review_replies (
 id INT AUTO_INCREMENT PRIMARY KEY, review_id INT NOT NULL UNIQUE, owner_user_id INT NOT NULL,
 body TEXT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE,
 FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS user_custom_themes (
 user_id INT PRIMARY KEY, theme_name VARCHAR(80) NOT NULL,
 color_primary CHAR(7) NOT NULL, color_secondary CHAR(7) NOT NULL,
 color_accent CHAR(7) NOT NULL, color_soft CHAR(7) NOT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS theme_submissions (
 id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, theme_name VARCHAR(80) NOT NULL,
 color_primary CHAR(7) NOT NULL, color_secondary CHAR(7) NOT NULL,
 color_accent CHAR(7) NOT NULL, color_soft CHAR(7) NOT NULL,
 status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
 review_note VARCHAR(500) NULL, reviewed_by INT NULL,
 is_seen BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, reviewed_at TIMESTAMP NULL,
 INDEX idx_theme_submissions_status(status), INDEX idx_theme_submissions_user(user_id,status),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS shop_images (
 id INT AUTO_INCREMENT PRIMARY KEY, shop_id INT NOT NULL, user_id INT NOT NULL, image_url VARCHAR(500) NOT NULL,
 caption VARCHAR(240), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS conversations (id INT AUTO_INCREMENT PRIMARY KEY, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS conversation_members (
 conversation_id INT NOT NULL, user_id INT NOT NULL, PRIMARY KEY(conversation_id,user_id),
 FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS messages (
 id INT AUTO_INCREMENT PRIMARY KEY, conversation_id INT NOT NULL, sender_id INT NOT NULL, body TEXT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
 FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS user_themes (
 user_id INT PRIMARY KEY, theme_key VARCHAR(40) NOT NULL DEFAULT 'garden',
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS friend_requests (
 id INT AUTO_INCREMENT PRIMARY KEY, sender_id INT NOT NULL, recipient_id INT NOT NULL,
 body VARCHAR(500) NOT NULL, status ENUM('pending','accepted','declined') NOT NULL DEFAULT 'pending',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, responded_at TIMESTAMP NULL,
 INDEX idx_friend_requests_recipient_status(recipient_id,status),
 FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS friends (
 user_low INT NOT NULL, user_high INT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_low,user_high), CHECK(user_low < user_high),
 FOREIGN KEY (user_low) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY (user_high) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS explored_shops (
 user_id INT NOT NULL, shop_id INT NOT NULL,
 first_explored TIMESTAMP DEFAULT CURRENT_TIMESTAMP, last_explored TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,shop_id),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
);

INSERT IGNORE INTO franchises(name,description,city_list,source_url) VALUES
('Tea Post','Tea cafe franchise with a listed Navsari outlet.','["Navsari"]','https://teapost.in/store-locator/'),
('Patidar Rajwadi Chai','Tea franchise with a listed Navsari branch.','["Navsari"]','https://patidarrajwadichai.com/branches/');

-- Source-backed Navsari city listings. District towns such as Vansda, Chikhli and Bilimora are excluded.
INSERT INTO shops(name,address,area,city,latitude,longitude,franchise_id,is_franchise,phone,listing_source_url,directions_url,verified_at,is_demo)
SELECT 'Tea Post','Shop No. 5, Dev Ashish Residency, Gandevi Road, Pratiksha Society, Navsari 396445','Pratiksha Society','Navsari',20.9535,72.9285,(SELECT id FROM franchises WHERE name='Tea Post'),TRUE,'+91 72030 08998','https://teapost.in/store-locator/','https://www.google.com/maps/dir/?api=1&destination=Tea+Post%2C+Dev+Ashish+Residency%2C+Gandevi+Road%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Tea Post' AND address LIKE 'Shop No. 5%');
INSERT INTO shops(name,address,area,city,latitude,longitude,franchise_id,is_franchise,listing_source_url,directions_url,verified_at,is_demo)
SELECT 'Patidar Rajwadi Chai','Shaileshnagar Society, Near Grid Char Rasta, Navsari 396424','Shaileshnagar Society','Navsari',20.9570,72.9365,(SELECT id FROM franchises WHERE name='Patidar Rajwadi Chai'),TRUE,'https://www.justdial.com/Navsari/Patidar-Rajwadi-Chai-Near-Grid-Char-Rasta-Navsari-I-H/9999P2637-2637-220319202744-K8E4_BZDET','https://www.google.com/maps/dir/?api=1&destination=Patidar+Rajwadi+Chai%2C+Near+Grid+Char+Rasta%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Patidar Rajwadi Chai');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Khetlabapa Tea Stall','Taskand Nagar, Vejalpore, Navsari 396445','Vejalpore','Navsari',20.9430,72.9140,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Khetlabapa+Tea+Stall%2C+Taskand+Nagar%2C+Vejalpore%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Khetlabapa Tea Stall' AND area='Vejalpore');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Khetlabapa Tea Stall','Railway Station Road, Sayaji Road, Navsari 396445','Sayaji Road','Navsari',20.9515,72.9255,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Khetlabapa+Tea+Stall%2C+Railway+Station+Road%2C+Sayaji+Road%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Khetlabapa Tea Stall' AND area='Sayaji Road');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Khetalia Dada Tea Stall','Pushpvihar Society, Kabilpore, Navsari 396424','Kabilpore','Navsari',20.9665,72.9250,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Khetalia+Dada+Tea+Stall%2C+Pushpvihar+Society%2C+Kabilpore%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Khetalia Dada Tea Stall');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Khetla Dada Tea Stall','Omkar Residency 8, Grid Road, Panch Hatdi, Navsari 396445','Panch Hatdi','Navsari',20.9595,72.9345,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Khetla+Dada+Tea+Stall%2C+Panch+Hatdi%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Khetla Dada Tea Stall');
INSERT INTO shops(name,address,area,city,latitude,longitude,phone,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Nana Ni Cha','Near Tata Boys School, Mota Bazaar, Navsari 396445','Mota Bazaar','Navsari',20.9485,72.9230,'+91 84888 86513','https://www.zomato.com/navsari/nana-ni-cha-navsari-locality/reviews','https://www.google.com/maps/dir/?api=1&destination=Nana+Ni+Cha%2C+Mota+Bazaar%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Nana Ni Cha');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Kalu Tea Stall','Chudiwad, Sattapir, Tower, to Station Road, Dudhiya Talav, Navsari 396445','Dudhiya Talav','Navsari',20.9495,72.9270,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Kalu+Tea+Stall%2C+Dudhiya+Talav%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Kalu Tea Stall');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Shree Khetlaapa Tea Stall','City Square, Lunsikui, Navsari 396445','Lunsikui','Navsari',20.9490,72.9275,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Shree+Khetlaapa+Tea+Stall%2C+City+Square%2C+Lunsikui%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Shree Khetlaapa Tea Stall');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Jay Ambe Tea Centre','Sindhi Camp Road, Opp. Mangal Apartment, Lunsikui, Navsari 396445','Lunsikui','Navsari',20.9460,72.9270,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Jay+Ambe+Tea+Centre%2C+Sindhi+Camp+Road%2C+Lunsikui%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Jay Ambe Tea Centre');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Golden Chaiwala','Behind Gupta Hotel, Udyog Nagar, Railway Station Road, Opp. City Bus Depot, Navsari 396445','Udyog Nagar','Navsari',20.9560,72.9250,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Golden+Chaiwala%2C+Udyog+Nagar%2C+Railway+Station+Road%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Golden Chaiwala');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Shree Krishna Tea and Nasta Centre','Shubham Park, Eru Main Road, Eru Char Rasta, Vijalpore 396450','Vijalpore','Navsari',20.9340,72.9180,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Shree+Krishna+Tea+and+Nasta+Centre%2C+Eru+Char+Rasta%2C+Vijalpore%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Shree Krishna Tea and Nasta Centre');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Novelty Tea','Eru Char Rasta, Vijalpore, Navsari 396450','Vijalpore','Navsari',20.9345,72.9185,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Novelty+Tea%2C+Eru+Char+Rasta%2C+Vijalpore%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Novelty Tea');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Pankaj Cha Kendra','Hargovind Nivas, Charpool Road, Near Police Gate, Malesar, Navsari 396445','Malesar','Navsari',20.9550,72.9190,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Pankaj+Cha+Kendra%2C+Charpool+Road%2C+Malesar%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Pankaj Cha Kendra');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Boston Tea','Mahavir Society, Navsari 396445','Mahavir Society','Navsari',20.9515,72.9200,'https://www.justdial.com/Navsari/Boston-Tea-Mahavir-Society/9999P2637-2637-220320213311-D9U1_BZDET','https://www.google.com/maps/dir/?api=1&destination=Boston+Tea%2C+Mahavir+Society%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Boston Tea');
INSERT INTO shops(name,address,area,city,latitude,longitude,phone,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Kheteshwar Tea and Snacks Centre','Mahavir Society, Dasturwad, Navsari 396445','Mahavir Society','Navsari',20.9525,72.9190,'+91 91733 80216','https://gujaratipedia.com/navsari/cafes/','https://www.google.com/maps/dir/?api=1&destination=Kheteshwar+Tea+and+Snacks+Centre%2C+Mahavir+Society%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Kheteshwar Tea and Snacks Centre');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Shree Nath Tea Centre','Dudhiya Talav, Navsari 396445','Dudhiya Talav','Navsari',20.9485,72.9250,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Shree+Nath+Tea+Centre%2C+Dudhiya+Talav%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Shree Nath Tea Centre');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Premacha Chai','Lunsikui Road, Kadiyawad, Navsari 396445','Kadiyawad','Navsari',20.9445,72.9260,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Premacha+Chai%2C+Lunsikui+Road%2C+Kadiyawad%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Premacha Chai' AND area='Kadiyawad');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Premacha Chai','Railway Station Road, Sayaji Road, Navsari 396445','Sayaji Road','Navsari',20.9520,72.9250,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Premacha+Chai%2C+Railway+Station+Road%2C+Sayaji+Road%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Premacha Chai' AND area='Sayaji Road');
INSERT INTO shops(name,address,area,city,latitude,longitude,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Diamond Tea Center','New Ring Road, Rangoon Nagar, Navsari 396445','Rangoon Nagar','Navsari',20.9525,72.9165,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','https://www.google.com/maps/dir/?api=1&destination=Diamond+Tea+Center%2C+Rangoon+Nagar%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Diamond Tea Center');
INSERT INTO shops(name,address,area,city,latitude,longitude,phone,listing_source_url,directions_url,verified_at,is_demo) SELECT 'MBA Chai Wala','Shop 3, Arvind Nagar Society, Kersap Road, Opposite Dargah Wala Hall, Navsari 396445','Arvind Nagar','Navsari',20.9470,72.9185,'+91 84888 57277','https://www.zomato.com/navsari/mba-chai-wala-navsari-locality/order','https://www.google.com/maps/dir/?api=1&destination=MBA+Chai+Wala%2C+Arvind+Nagar+Society%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='MBA Chai Wala');
INSERT INTO shops(name,address,area,city,latitude,longitude,phone,listing_source_url,directions_url,verified_at,is_demo) SELECT 'Hindustani Chai Wala','1980/1, Ramdev Nagar, Ghelkhadi, Vijalpore, near Agriculture University, Navsari 396450','Vijalpore','Navsari',20.9315,72.9160,'+91 70419 10001','https://www.zomato.com/hi/navsari/hindustani-chai-wala-1-navsari-locality/order','https://www.google.com/maps/dir/?api=1&destination=Hindustani+Chai+Wala%2C+Ghelkhadi+Vijalpore%2C+Navsari','2026-12-08',FALSE WHERE NOT EXISTS(SELECT 1 FROM shops WHERE name='Hindustani Chai Wala');

-- External rating snapshots captured from public platform listings on 2026-12-08.
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Google',4.1,754,'https://gujaratipedia.com/navsari/cafes/','2026-12-08' FROM shops s WHERE s.name='Tea Post';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Zomato dining',3.4,6,'https://www.zomato.com/or/navsari/tea-post-1-navsari-locality','2026-12-08' FROM shops s WHERE s.name='Tea Post';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Zomato delivery',4.0,4911,'https://www.zomato.com/or/navsari/tea-post-1-navsari-locality','2026-12-08' FROM shops s WHERE s.name='Tea Post';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Swiggy',4.2,293,'https://www.swiggy.com/city/navsari/order-online','2026-12-08' FROM shops s WHERE s.name='Tea Post';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.5,32,'https://www.justdial.com/Navsari/Patidar-Rajwadi-Chai-Near-Grid-Char-Rasta-Navsari-I-H/9999P2637-2637-220319202744-K8E4_BZDET','2026-12-08' FROM shops s WHERE s.name='Patidar Rajwadi Chai';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.2,236,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Khetlabapa Tea Stall' AND s.area='Vejalpore';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.2,235,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Khetlabapa Tea Stall' AND s.area='Sayaji Road';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.1,157,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Khetalia Dada Tea Stall';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.0,158,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Khetla Dada Tea Stall';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.1,140,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Nana Ni Cha';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Zomato delivery',3.9,70,'https://www.zomato.com/navsari/nana-ni-cha-navsari-locality/reviews','2026-12-08' FROM shops s WHERE s.name='Nana Ni Cha';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',3.3,109,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Kalu Tea Stall';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.1,42,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Shree Khetlaapa Tea Stall';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.7,29,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Jay Ambe Tea Centre';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.7,21,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Golden Chaiwala';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.6,41,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Shree Krishna Tea and Nasta Centre';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.8,22,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Novelty Tea';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',5.0,21,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Pankaj Cha Kendra';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Google',4.2,158,'https://gujaratipedia.com/navsari/cafes/','2026-12-08' FROM shops s WHERE s.name='Boston Tea';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Google',3.7,13,'https://gujaratipedia.com/navsari/cafes/','2026-12-08' FROM shops s WHERE s.name='Kheteshwar Tea and Snacks Centre';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',3.9,11,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Shree Nath Tea Centre';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.7,8,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Premacha Chai' AND s.area='Kadiyawad';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',3.7,8,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Premacha Chai' AND s.area='Sayaji Road';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Justdial',4.6,6,'https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304','2026-12-08' FROM shops s WHERE s.name='Diamond Tea Center';
INSERT IGNORE INTO shop_platform_ratings(shop_id,platform_name,rating,review_count,source_url,checked_at) SELECT s.id,'Zomato delivery',4.2,43,'https://www.zomato.com/navsari/mba-chai-wala-navsari-locality/order','2026-12-08' FROM shops s WHERE s.name='MBA Chai Wala';
