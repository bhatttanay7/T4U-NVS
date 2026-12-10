USE nvs_t4u_db;

-- Upgrade the earlier prototype in place. These changes preserve existing rows.
ALTER TABLE users ENGINE=InnoDB;
ALTER TABLE shops ENGINE=InnoDB;
ALTER TABLE franchises ENGINE=InnoDB;
ALTER TABLE reviews ENGINE=InnoDB;
ALTER TABLE shop_images ENGINE=InnoDB;
ALTER TABLE conversations ENGINE=InnoDB;
ALTER TABLE conversation_members ENGINE=InnoDB;
ALTER TABLE messages ENGINE=InnoDB;
ALTER TABLE user_themes ENGINE=InnoDB;

ALTER TABLE users ADD COLUMN account_type VARCHAR(20) NOT NULL DEFAULT 'user' AFTER password_hash;
ALTER TABLE users ADD COLUMN is_registered BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN discoverable BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE franchises ADD COLUMN source_url VARCHAR(500) NULL;
ALTER TABLE shops ADD COLUMN listing_source_url VARCHAR(500) NULL;
ALTER TABLE shops ADD COLUMN directions_url VARCHAR(700) NULL;
ALTER TABLE shops ADD COLUMN verified_at DATE NULL;

CREATE TABLE IF NOT EXISTS shop_platform_ratings (
 id INT AUTO_INCREMENT PRIMARY KEY, shop_id INT NOT NULL, platform_name VARCHAR(60) NOT NULL,
 rating DECIMAL(2,1) NOT NULL, review_count INT NULL, source_url VARCHAR(500), checked_at DATE NOT NULL,
 UNIQUE KEY uq_shop_platform(shop_id,platform_name),
 FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
);
