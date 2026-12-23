-- The VyapaarMate team's roles, as an Admin set them on Team and access: a ready-made role
-- (features/team.ts) with another list of what it may do, or a role the team added. A ready-made role
-- without a row here is as it came. Admin is never here: it is everything.
CREATE TABLE vm.team_role (
  name       text        PRIMARY KEY CHECK (length(name) BETWEEN 3 AND 40 AND lower(name) <> 'admin'),
  team       text        NOT NULL CHECK (length(team) BETWEEN 2 AND 40),
  access     text[]      NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text        NOT NULL
);
CREATE UNIQUE INDEX team_role_name ON vm.team_role (lower(name));
ALTER TABLE vm.team_role ENABLE ROW LEVEL SECURITY;
