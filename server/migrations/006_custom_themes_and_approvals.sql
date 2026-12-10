USE nvs_t4u_db;

CREATE TABLE user_custom_themes (
 user_id INT PRIMARY KEY, theme_name VARCHAR(80) NOT NULL,
 color_primary CHAR(7) NOT NULL, color_secondary CHAR(7) NOT NULL,
 color_accent CHAR(7) NOT NULL, color_soft CHAR(7) NOT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE theme_submissions (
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
