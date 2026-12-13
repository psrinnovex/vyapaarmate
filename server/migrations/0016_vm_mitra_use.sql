-- Questions asked to Mitra, counted for each plan's limit. Only who and when: the question and the
-- answer are not kept. Safe to run more than once.
CREATE TABLE IF NOT EXISTS vm.mitra_use (
  id         bigserial   PRIMARY KEY,
  shop_id    text        NOT NULL,
  account_id text        NOT NULL,
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mitra_use_shop_idx ON vm.mitra_use (shop_id, at DESC);
