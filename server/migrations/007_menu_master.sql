USE nvs_t4u_db;

CREATE TABLE IF NOT EXISTS menu_items (
  menu_key VARCHAR(40) PRIMARY KEY,
  label VARCHAR(80) NOT NULL,
  path VARCHAR(120) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  show_user BOOLEAN NOT NULL DEFAULT TRUE,
  show_owner BOOLEAN NOT NULL DEFAULT FALSE,
  show_admin BOOLEAN NOT NULL DEFAULT FALSE,
  show_master_admin BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO menu_items(menu_key,label,path,sort_order,show_user,show_owner,show_admin,show_master_admin) VALUES
 ('home','Home','/',1,TRUE,TRUE,TRUE,TRUE),
 ('find-tea','Find tea','/find-tea',2,TRUE,TRUE,TRUE,TRUE),
 ('find-company','Find company','/find-company',3,TRUE,TRUE,TRUE,TRUE),
 ('franchises','Franchises','/franchises',4,TRUE,TRUE,TRUE,TRUE),
 ('theme','Theme style','/theme',5,TRUE,TRUE,TRUE,TRUE),
 ('admin-accounts','Admin accounts','/admin/accounts',6,FALSE,FALSE,FALSE,TRUE),
 ('admin','Admin Panel','/admin',7,FALSE,FALSE,TRUE,TRUE),
 ('owner','My shops','/owner',8,FALSE,TRUE,FALSE,FALSE),
 ('me','Me','/me',9,TRUE,FALSE,FALSE,FALSE),
 ('messages','Messages','/messages',10,TRUE,FALSE,FALSE,FALSE),
 ('notifications','Notifications','/notifications',11,TRUE,FALSE,FALSE,FALSE),
 ('menu-master','Menu Master','/menu-master',12,FALSE,FALSE,TRUE,TRUE)
ON DUPLICATE KEY UPDATE menu_key=VALUES(menu_key);
