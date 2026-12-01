-- Sign-in support (recovery codes, password reset links, attempt counting) and uploaded images.

-- One-time recovery codes for admins who lose their authenticator. Only hashes are stored.
CREATE TABLE vm.recovery_code (
  account_id text        NOT NULL REFERENCES vm.account (id) ON DELETE CASCADE,
  code_hash  text        NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, code_hash)
);

-- Password reset links (30 minutes, single use). Only a hash of the link token is stored.
CREATE TABLE vm.reset_token (
  token_hash text        PRIMARY KEY,
  account_id text        NOT NULL REFERENCES vm.account (id) ON DELETE CASCADE,
  used_at    timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Failed sign-in attempts, counted per key (an account, a phone or an address) to slow guessing.
CREATE TABLE vm.attempt (
  key text        NOT NULL,
  at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX attempt_key_idx ON vm.attempt (key, at DESC);

-- Uploaded images: shop logos, covers and photos, item photos, people's photos and private documents.
-- The original is uploaded straight to storage; a job makes the resized copies and the placeholder.
CREATE TABLE vm.media (
  id           text        PRIMARY KEY,
  account_id   text,
  shop_id      text,
  purpose      text        NOT NULL CHECK (purpose IN ('shop-logo', 'shop-cover', 'shop-photo', 'item', 'avatar', 'document')),
  private      boolean     NOT NULL DEFAULT false,
  status       text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed', 'deleted')),
  content_type text        NOT NULL,
  bytes        int         NOT NULL,
  original_key text        NOT NULL,
  width        int,
  height       int,
  -- Resized copies: {"320": "key", "640": "key", ...}
  variants     jsonb       NOT NULL DEFAULT '{}',
  -- A tiny blurred image (data: URI) and the average colour, shown while the photo loads.
  placeholder  text,
  color        text,
  error        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  ready_at     timestamptz
);
CREATE INDEX media_shop_idx ON vm.media (shop_id, created_at DESC);
CREATE INDEX media_pending_idx ON vm.media (created_at) WHERE status IN ('pending', 'processing');
