// Runs the real migration on an in-memory Postgres and checks who can touch what.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const T = "public.player_saves";
const migration = new URL("../supabase/migrations/20261221000000_player_saves.sql", import.meta.url);

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');`);
  await db.exec(readFileSync(migration, "utf8"));
  const as = async (role, uid, sql) => {
    await db.exec(`set role ${role}; select set_config('app.uid', '${uid}', false)`);
    try { return await db.query(sql); } finally { await db.exec("reset role"); }
  };
  await as("authenticated", A, `insert into ${T} (state, revision) values ('{"gold":5}', 99)`);
  return { db, as };
}
const denied = { code: "42501" };

test("revision is set by the database and stale saves change nothing", async () => {
  const { as } = await setup();
  const save = `update ${T} set state = '{"gold":9}' where revision = 1 returning revision`;
  assert.equal((await as("authenticated", A, save)).rows[0].revision, 2);
  assert.equal((await as("authenticated", A, save)).rows.length, 0);
});

test("players cannot read, change or create each other's saves", async () => {
  const { as } = await setup();
  assert.equal((await as("authenticated", B, `select * from ${T}`)).rows.length, 0);
  assert.equal((await as("authenticated", B, `update ${T} set state = '{}' returning 1`)).rows.length, 0);
  await assert.rejects(as("authenticated", B, `insert into ${T} (user_id, state) values ('${A}', '{}')`), denied);
  await assert.rejects(as("authenticated", A, `update ${T} set user_id = '${B}'`), denied);
});

test("logged-out visitors get nothing, and bad states are refused", async () => {
  const { as } = await setup();
  await assert.rejects(as("anon", "", `select * from ${T}`), denied);
  await assert.rejects(as("authenticated", A, `delete from ${T}`), denied);
  await assert.rejects(as("authenticated", A, `update ${T} set state = '[1]'`), { code: "23514" });
});
