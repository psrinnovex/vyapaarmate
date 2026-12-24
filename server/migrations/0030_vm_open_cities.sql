-- The cities VyapaarMate is open in (features/cities.ts, team console, Settings, Cities). Nothing saved
-- means Bengaluru only, which is how it starts.
ALTER TABLE vm.platform_setting DROP CONSTRAINT platform_setting_key_check;
ALTER TABLE vm.platform_setting ADD CONSTRAINT platform_setting_key_check CHECK (key IN ('company', 'prices', 'apps', 'notice', 'gateway', 'payee', 'launch', 'whatsapp', 'whatsapp-status', 'icons', 'festivals', 'cities'));
