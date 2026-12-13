-- Phones' push tokens are kept sealed (server/secrets.ts): new rows hold "h:" and a SHA-256 of the
-- token in `token`, to find and de-duplicate it, and the token itself sealed in `token_sealed`.
-- Rows saved before this hold the plain token and no sealed copy; the app's next registration
-- from that phone replaces them.
ALTER TABLE vm.push_token ADD COLUMN IF NOT EXISTS token_sealed text;
