-- Who moderates, and what each role may do. See docs/accounts.md > Roles. The previous version
-- keeps working: it reads `administrators`, which stays as it is until a later migration.

CREATE TABLE roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE permissions (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL
);

CREATE TABLE role_permissions (
  role_id TEXT NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions (id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- By address, so someone can be given a role before they first sign in.
CREATE TABLE role_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  role_id TEXT NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  added_at INTEGER NOT NULL,
  UNIQUE (email, role_id)
);

INSERT INTO roles (id, name) VALUES ('admin', 'Administrator'), ('moderator', 'Moderator');

INSERT INTO permissions (id, description) VALUES
  ('moderate', 'Review groups and trail reports'),
  ('announce', 'Send and change news'),
  ('people', 'Answer requests to join and manage registrations'),
  ('roles', 'Give and take away roles'),
  ('simulate', 'Run practice simulations where the server allows them');

INSERT INTO role_permissions (role_id, permission_id)
  SELECT 'admin', id FROM permissions;
INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('moderator', 'moderate'), ('moderator', 'announce');

INSERT INTO role_members (email, role_id, added_at)
  SELECT email, 'admin', added_at FROM administrators;

-- Until `administrators` is dropped, what the previous version does to it counts too.
CREATE TRIGGER administrators_added AFTER INSERT ON administrators
BEGIN
  INSERT OR IGNORE INTO role_members (email, role_id, added_at)
    VALUES (NEW.email, 'admin', NEW.added_at);
END;

CREATE TRIGGER administrators_removed AFTER DELETE ON administrators
BEGIN
  DELETE FROM role_members WHERE email = OLD.email AND role_id = 'admin';
END;
