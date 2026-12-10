USE nvs_t4u_db;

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
