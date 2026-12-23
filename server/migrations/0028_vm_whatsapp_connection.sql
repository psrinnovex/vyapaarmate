-- VyapaarMate's own WhatsApp number, connected from the team console (Settings). 'whatsapp' is what an
-- Admin saved, its keys sealed (server/notify/whatsapp-settings.ts); 'whatsapp-status' is what Meta last
-- said about the number, the webhook and the templates. Neither row exists until it is connected.
ALTER TABLE vm.platform_setting DROP CONSTRAINT platform_setting_key_check;
ALTER TABLE vm.platform_setting ADD CONSTRAINT platform_setting_key_check CHECK (key IN ('company', 'prices', 'apps', 'notice', 'gateway', 'payee', 'launch', 'whatsapp', 'whatsapp-status'));
