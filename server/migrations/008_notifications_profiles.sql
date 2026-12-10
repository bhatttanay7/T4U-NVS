USE nvs_t4u_db;

CREATE TABLE IF NOT EXISTS notifications (
 id INT AUTO_INCREMENT PRIMARY KEY,
 user_id INT NOT NULL,
 actor_user_id INT NULL,
 notification_type VARCHAR(40) NOT NULL,
 title VARCHAR(160) NOT NULL,
 body VARCHAR(500) NOT NULL,
 href VARCHAR(240) NOT NULL,
 related_id INT NULL,
 is_read BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_notifications_user_read_created(user_id,is_read,created_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
);

UPDATE menu_items SET label='Theme style' WHERE menu_key='theme';
UPDATE menu_items SET label='Me' WHERE menu_key='me';
UPDATE menu_items SET label='Admin Panel' WHERE menu_key='admin';
UPDATE menu_items SET show_owner=TRUE WHERE menu_key='notifications';
UPDATE menu_items SET show_admin=TRUE WHERE menu_key='menu-master';
