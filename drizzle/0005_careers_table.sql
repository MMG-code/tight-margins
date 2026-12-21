CREATE TABLE careers (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  manager_name text NOT NULL,
  club text NOT NULL,
  season integer NOT NULL,
  state text NOT NULL,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
