import { query } from "@/server/db";
import { WA_SEALED } from "@/server/notify/whatsapp-settings";
import { GATEWAY_APP_CONTEXT, GATEWAY_SECRET_CONTEXT } from "@/server/payments/settings";
import { isSealed, reseal } from "@/server/secrets";

/**
 * After the secrets key is changed (docs/secrets.md), seals every value still sealed with
 * VM_SECRETS_KEY_PREVIOUS again with the new VM_SECRETS_KEY, so the old key can then be removed.
 * Runs with the daily clean-up while VM_SECRETS_KEY_PREVIOUS is set. A row changed meanwhile keeps
 * its newer value. Returns how many values were sealed again.
 */

type Kind = { name: string; select: string; context: (id: string) => string; update: string };

const BATCH = 500;

const kinds: Kind[] = [
  {
    name: "shop Cashfree App ID",
    select: "SELECT shop_id AS id, app_id AS value FROM vm.gateway_account WHERE app_id IS NOT NULL AND shop_id > $1 ORDER BY shop_id LIMIT $2",
    context: (shopId) => `${shopId}:app`,
    update: "UPDATE vm.gateway_account g SET app_id = u.fresh FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, old, fresh) WHERE g.shop_id = u.id AND g.app_id = u.old",
  },
  {
    name: "shop Cashfree secret",
    select: "SELECT shop_id AS id, secret_sealed AS value FROM vm.gateway_account WHERE secret_sealed IS NOT NULL AND shop_id > $1 ORDER BY shop_id LIMIT $2",
    context: (shopId) => shopId,
    update: "UPDATE vm.gateway_account g SET secret_sealed = u.fresh FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, old, fresh) WHERE g.shop_id = u.id AND g.secret_sealed = u.old",
  },
  ...(["appId", "secret"] as const).map<Kind>((field) => ({
    name: `VyapaarMate's Cashfree ${field === "appId" ? "App ID" : "secret"}`,
    select: `SELECT key AS id, value->>'${field}' AS value FROM vm.platform_setting WHERE key = 'gateway' AND key > $1 ORDER BY key LIMIT $2`,
    context: () => (field === "appId" ? GATEWAY_APP_CONTEXT : GATEWAY_SECRET_CONTEXT),
    update: `UPDATE vm.platform_setting p SET value = jsonb_set(p.value, '{${field}}', to_jsonb(u.fresh)) FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, old, fresh) WHERE p.key = u.id AND p.value->>'${field}' = u.old`,
  })),
  ...(Object.keys(WA_SEALED) as (keyof typeof WA_SEALED)[]).map<Kind>((field) => ({
    name: `VyapaarMate's WhatsApp ${field}`,
    select: `SELECT key AS id, value->>'${field}' AS value FROM vm.platform_setting WHERE key = 'whatsapp' AND value->>'${field}' IS NOT NULL AND key > $1 ORDER BY key LIMIT $2`,
    context: () => WA_SEALED[field],
    update: `UPDATE vm.platform_setting p SET value = jsonb_set(p.value, '{${field}}', to_jsonb(u.fresh)) FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, old, fresh) WHERE p.key = u.id AND p.value->>'${field}' = u.old`,
  })),
  {
    name: "admin authenticator",
    select: "SELECT id, totp_secret AS value FROM vm.account WHERE totp_secret IS NOT NULL AND id > $1 ORDER BY id LIMIT $2",
    context: (accountId) => `totp:${accountId}`,
    update: "UPDATE vm.account a SET totp_secret = u.fresh FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, old, fresh) WHERE a.id = u.id AND a.totp_secret = u.old",
  },
  {
    name: "push token",
    select: "SELECT token AS id, token_sealed AS value FROM vm.push_token WHERE token_sealed IS NOT NULL AND token > $1 ORDER BY token LIMIT $2",
    context: () => "push",
    update: "UPDATE vm.push_token t SET token_sealed = u.fresh FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, old, fresh) WHERE t.token = u.id AND t.token_sealed = u.old",
  },
];

export async function resealOld() {
  if (!process.env.VM_SECRETS_KEY_PREVIOUS?.trim()) return 0;
  let total = 0;
  for (const kind of kinds) {
    let after = "";
    let unopened = 0;
    for (;;) {
      const rows = await query<{ id: string; value: string }>(kind.select, [after, BATCH]);
      const ids: string[] = [];
      const olds: string[] = [];
      const fresh: string[] = [];
      for (const row of rows) {
        // Values saved before sealing (plain) are sealed when next used, not here.
        if (!isSealed(row.value)) continue;
        try {
          const next = reseal(row.value, kind.context(row.id));
          if (!next) continue;
          ids.push(row.id);
          olds.push(row.value);
          fresh.push(next);
        } catch {
          unopened += 1;
        }
      }
      if (ids.length) total += (await query(`${kind.update} RETURNING 1`, [ids, olds, fresh])).length;
      if (rows.length < BATCH) break;
      after = rows[rows.length - 1].id;
    }
    // Never names a row or shows a value: only how many opened with neither key.
    if (unopened) console.warn(`[secrets] ${unopened} ${kind.name} values open with neither key`);
  }
  return total;
}
