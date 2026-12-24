-- The app icon and the festivals the team plans (server/admin/look.ts). 'icons' is each app's everyday
-- icon, 'festivals' the planned ones; neither row exists until the team sets something. An 'app-icon'
-- upload is a square picture kept in public storage like a photo (server/media/service.ts).
ALTER TABLE vm.platform_setting DROP CONSTRAINT platform_setting_key_check;
ALTER TABLE vm.platform_setting ADD CONSTRAINT platform_setting_key_check CHECK (key IN ('company', 'prices', 'apps', 'notice', 'gateway', 'payee', 'launch', 'whatsapp', 'whatsapp-status', 'icons', 'festivals'));

ALTER TABLE vm.media DROP CONSTRAINT media_purpose_check;
ALTER TABLE vm.media ADD CONSTRAINT media_purpose_check CHECK (purpose IN ('shop-logo', 'shop-cover', 'shop-photo', 'item', 'avatar', 'document', 'app-icon'));
