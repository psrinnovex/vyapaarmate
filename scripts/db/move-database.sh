#!/usr/bin/env bash
# Copies VyapaarMate's database into a new, empty Supabase project, then checks the copy.
#
#   FROM=<database to copy, only read> TO=<new, empty database> bash scripts/db/move-database.sh
#
# Copies what the app writes (schemas public, vm and vm_migrations, with their data and both
# migration histories), the photo buckets' settings and their storage rule, and turns on the
# extensions they need (btree_gist for the appointment no-overlap rule). A new Supabase project
# gives PUBLIC, anon, authenticated and service_role full rights on every new table in public;
# this gives them exactly the rights they have in FROM instead.
#
# Writes nothing if TO already holds tables or functions in those schemas, or FROM holds stored
# files (this copies the database, not the files). Everything is written in one transaction, so a
# failure leaves TO as it was. Ends by comparing TO with what was copied:
# tables, row counts, definitions, rights, buckets. Needs pg_dump, pg_restore and psql of FROM's
# Postgres version or newer. Run by .github/workflows/db-move.yml.
set -euo pipefail

: "${FROM:?Set FROM to the database to copy}"
: "${TO:?Set TO to the new, empty database}"
[ "$FROM" != "$TO" ] || { echo "Stopped: FROM and TO are the same database" >&2; exit 1; }

SCHEMAS="'public', 'vm', 'vm_migrations'"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export PGCONNECT_TIMEOUT=20 PGAPPNAME=vm-move

q() { psql "$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }
step() { echo "== $*"; }
stop() { echo "Stopped: $*" >&2; exit 1; }

step "Checking both databases"
taken=$(q "$TO" "select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ($SCHEMAS))
                     + (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ($SCHEMAS))
                     + (select count(*) from pg_namespace where nspname in ('vm', 'vm_migrations'))")
[ "$taken" = 0 ] || stop "TO is not empty: it already has $taken tables, functions or schemas of the app. Nothing was written"
files=$(q "$FROM" "select count(*) from storage.objects")
[ "$files" = 0 ] || stop "FROM holds $files stored files (photos or documents), which this does not copy: move them first. Nothing was written"
from_major=$(( $(q "$FROM" "show server_version_num") / 10000 ))
to_major=$(( $(q "$TO" "show server_version_num") / 10000 ))
[ "$to_major" -ge "$from_major" ] || stop "TO runs Postgres $to_major, older than FROM's $from_major. Nothing was written"
echo "FROM and TO run Postgres $from_major and $to_major; TO is empty"

# Rights of PUBLIC and Supabase's API roles on the schemas, tables, sequences and functions copied
api_rights="
with objs as (
  select 'schema' as kind, format('%I', n.nspname) as ident, n.nspowner as owner, coalesce(n.nspacl, acldefault('n', n.nspowner)) as acl
    from pg_namespace n where n.nspname in ($SCHEMAS)
  union all
  select case c.relkind when 'S' then 'sequence' else 'table' end, format('%I.%I', n.nspname, c.relname), c.relowner,
         coalesce(c.relacl, acldefault(case c.relkind when 'S' then 's'::\"char\" else 'r'::\"char\" end, c.relowner))
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ($SCHEMAS) and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
  union all
  select 'routine', format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)), p.proowner,
         coalesce(p.proacl, acldefault('f', p.proowner))
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ($SCHEMAS)
)
select o.kind, o.ident, a.privilege_type, a.is_grantable,
       case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end as grantee
  from objs o, aclexplode(o.acl) a
 where a.grantee <> o.owner and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated', 'service_role'))"
# What this role gives others on the tables, sequences and functions it creates there later
default_rights="
select n.nspname, d.defaclobjtype::text as objtype, a.privilege_type, a.is_grantable,
       case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end as grantee,
       case d.defaclobjtype when 'r' then 'tables' when 'S' then 'sequences' when 'f' then 'functions' when 'T' then 'types' end as objects
  from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace, aclexplode(d.defaclacl) a
 where d.defaclrole = current_user::regrole and n.nspname in ($SCHEMAS)"

# Everything TO gets goes into one file and one transaction: if any part fails, TO is left as it
# was, and no copied table is ever reachable with the rights a new project hands out
step "Reading FROM"
pg_dump "$FROM" --format=custom --no-owner --no-privileges --schema=public --schema=vm --schema=vm_migrations --file="$work/db.dump"
# TO has schema public already (and its comment)
pg_restore --list "$work/db.dump" | grep -Ev '^[0-9]+; [0-9]+ [0-9]+ (SCHEMA - public|COMMENT - SCHEMA public) ' > "$work/restore.list"
{
  echo "set client_min_messages = warning;"
  echo "-- The extensions FROM uses (btree_gist backs the appointment no-overlap rule)"
  q "$FROM" "select format('create schema if not exists %I; create extension if not exists %I with schema %I;', n.nspname, e.extname, n.nspname)
               from pg_extension e join pg_namespace n on n.oid = e.extnamespace
              where e.extname <> 'plpgsql' order by e.extname"
  echo "-- public, vm and vm_migrations"
  pg_restore --use-list="$work/restore.list" --no-owner --no-privileges --file=- "$work/db.dump"
  echo "-- PUBLIC, anon, authenticated and service_role get the rights they have in FROM, and nothing else"
  echo "do \$rights\$ declare r record; begin
  for r in select distinct kind, ident, grantee from ($api_rights) a loop
    execute format('revoke all on %s %s from %s', r.kind, r.ident, r.grantee);
  end loop;
  for r in select distinct nspname, objects, grantee from ($default_rights) d loop
    execute format('alter default privileges in schema %I revoke all on %s from %s', r.nspname, r.objects, r.grantee);
  end loop;
end \$rights\$;"
  q "$FROM" "select format('grant %s on %s %s to %s%s;', privilege_type, kind, ident, grantee, case when is_grantable then ' with grant option' else '' end)
               from ($api_rights) r order by 1"
  q "$FROM" "select format('alter default privileges in schema %I grant %s on %s to %s%s;', nspname, privilege_type, objects, grantee, case when is_grantable then ' with grant option' else '' end)
               from ($default_rights) r order by 1"
  echo "-- The storage buckets and storage rules"
  q "$FROM" "select format('insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values (%L, %L, %L, %s, %L) on conflict (id) do nothing;',
                    id, name, public, coalesce(file_size_limit::text, 'null'), allowed_mime_types)
               from storage.buckets order by id"
  q "$FROM" "select format('do \$p\$ begin if not exists (select 1 from pg_policies where schemaname = %L and tablename = %L and policyname = %L) then execute %L; end if; end \$p\$;',
                    schemaname, tablename, policyname,
                    format('create policy %I on %I.%I as %s for %s to %s%s%s', policyname, schemaname, tablename, permissive, cmd,
                           (select string_agg(case when r = 'public' then 'public' else quote_ident(r) end, ', ') from unnest(roles) r),
                           case when qual is not null then format(' using (%s)', qual) else '' end,
                           case when with_check is not null then format(' with check (%s)', with_check) else '' end))
               from pg_policies where schemaname = 'storage' order by policyname"
} > "$work/copy.sql"

step "Writing it into TO in one transaction"
psql "$TO" -X -q -v ON_ERROR_STOP=1 --single-transaction -f "$work/copy.sql" > /dev/null
q "$TO" "select 'Extensions in TO: ' || string_agg(extname, ', ' order by extname) from pg_extension"

step "Checking the copy"
# Row counts: what was copied (the dump) against what TO holds now
pg_restore --data-only --file=- "$work/db.dump" | awk '
  /^COPY / { t = $0; sub(/^COPY /, "", t); sub(/ (\(.*\) )?FROM stdin;$/, "", t); n = 0; copying = 1; next }
  copying && /^\\\.$/ { print t, n; copying = 0; next }
  copying { n++ }' | sort > "$work/rows.copied"
q "$TO" "select format('%I.%I', n.nspname, c.relname) || ' ' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
           from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname in ($SCHEMAS) and c.relkind = 'r' order by 1" | sort > "$work/rows.to"
# Definitions, FROM against TO, by name and type: Postgres may word a restored rule differently
definitions() { q "$1" "
  select 'relation ' || n.nspname || '.' || c.relname || ' ' || c.relkind::text || ' rls=' || c.relrowsecurity || ' force=' || c.relforcerowsecurity
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ($SCHEMAS)
  union all
  select 'column ' || n.nspname || '.' || c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
         || ' notnull=' || a.attnotnull || ' default=' || a.atthasdef || ' identity=' || a.attidentity::text || ' generated=' || a.attgenerated::text
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ($SCHEMAS) and c.relkind in ('r', 'p', 'v', 'm', 'f', 'c') and a.attnum > 0 and not a.attisdropped
  union all
  select 'constraint ' || n.nspname || '.' || c.relname || '.' || k.conname || ' ' || k.contype::text || ' valid=' || k.convalidated
    from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname in ($SCHEMAS)
  union all
  select 'trigger ' || n.nspname || '.' || c.relname || '.' || t.tgname || ' ' || t.tgenabled::text
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname in ($SCHEMAS) and not t.tgisinternal
  union all
  select 'routine ' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') ' || p.prokind::text
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ($SCHEMAS)
  union all
  select 'policy ' || schemaname || '.' || tablename || '.' || policyname || ' ' || permissive || ' ' || cmd || ' ' || roles::text
    from pg_policies where schemaname in ($SCHEMAS)
  union all
  select 'type ' || n.nspname || '.' || t.typname || ' ' || t.typtype::text
         || coalesce(' ' || (select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid), '')
    from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname in ($SCHEMAS) and t.typtype in ('e', 'd')
  order by 1"; }
definitions "$FROM" > "$work/definitions.from"
definitions "$TO" > "$work/definitions.to"
# Rights and storage, FROM against TO
rights() { q "$1" "select kind || ' ' || ident || ' ' || privilege_type || ' ' || is_grantable || ' ' || grantee from ($api_rights) r order by 1"
           q "$1" "select 'default ' || nspname || ' ' || objtype || ' ' || privilege_type || ' ' || is_grantable || ' ' || grantee from ($default_rights) r order by 1"; }
storage() { q "$1" "select id || ' ' || public || ' ' || coalesce(file_size_limit::text, '-') || ' ' || coalesce(allowed_mime_types::text, '-') from storage.buckets order by 1"
            q "$1" "select policyname || ' ' || tablename || ' ' || permissive || ' ' || cmd || ' ' || roles::text || ' ' || coalesce(qual, '-') || ' ' || coalesce(with_check, '-')
                      from pg_policies where schemaname = 'storage' order by 1"; }
rights "$FROM" > "$work/rights.from"; rights "$TO" > "$work/rights.to"
storage "$FROM" > "$work/storage.from"; storage "$TO" > "$work/storage.to"

differ=0
compare() {
  if diff -u "$work/$2" "$work/$3" > "$work/diff"; then echo "same $1"; else echo "DIFFERENT $1:"; head -60 "$work/diff"; differ=1; fi
}
compare "tables and row counts" rows.copied rows.to
compare "definitions" definitions.from definitions.to
compare "rights of PUBLIC, anon, authenticated and service_role" rights.from rights.to
compare "storage buckets and rules" storage.from storage.to
[ "$differ" = 0 ] || stop "The copy does not match FROM (see above). Nothing in FROM was changed"

tables=$(wc -l < "$work/rows.to")
rows=$(awk '{ s += $2 } END { print s + 0 }' "$work/rows.to")
prisma=$(awk '$1 == "public._prisma_migrations" { print $2 }' "$work/rows.to")
v2=$(awk '$1 == "vm_migrations.applied" { print $2 }' "$work/rows.to")
buckets=$(q "$TO" "select count(*) from storage.buckets")
rules=$(q "$TO" "select count(*) from pg_policies where schemaname = 'storage'")
echo "The copy matches: $tables tables, $rows rows, ${prisma:-0} Prisma and ${v2:-0} v2 database updates applied; buckets $buckets, storage rules $rules"
