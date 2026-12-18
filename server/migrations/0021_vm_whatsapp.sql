-- WhatsApp Cloud API (docs/whatsapp.md). Each message WhatsApp accepted from us, by WhatsApp's own
-- message id (wamid), so a delivery or read receipt finds its message, and a customer's reply or
-- STOP finds the business that wrote to them. Rows go after 60 days (retention job).
CREATE TABLE vm.wa_message (
  wamid      text        PRIMARY KEY,
  shop_id    text        NOT NULL,
  message_id text        NOT NULL,
  phone      text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wa_message_phone_idx ON vm.wa_message (phone, created_at DESC);
ALTER TABLE vm.wa_message ENABLE ROW LEVEL SECURITY;
