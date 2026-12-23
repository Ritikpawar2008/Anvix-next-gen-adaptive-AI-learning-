// Disposable, in-memory database. No connection to a student database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const { PGlite } = createRequire(resolve(process.env.TEMP, 'anvix-master-db/package.json'))(
  '@electric-sql/pglite',
);
const db = new PGlite();
try {
  await db.exec(
    'create role anon;create role authenticated;create role service_role bypassrls;create table public.profiles(id uuid primary key);insert into profiles values(gen_random_uuid());',
  );
  const sql = readFileSync('supabase/migrations/0003_private_reminders.sql', 'utf8');
  await db.exec(sql);
  await db.exec(sql);
  const id = (await db.query('select id from profiles')).rows[0].id;
  await db.exec('set role service_role');
  const device = (
    await db.query(
      "insert into push_devices(user_id,destination,subscription) values($1,'example','{}') returning id",
      [id],
    )
  ).rows[0].id;
  const send = () =>
    db.query(
      "insert into notification_deliveries(user_id,device_id,local_day,summary,path) values($1,$2,current_date,'Daily','/dashboard')",
      [id, device],
    );
  await send();
  await assert.rejects(send(), { code: '23505' });
  for (const role of ['anon', 'authenticated']) {
    await db.exec('reset role;set role ' + role);
    for (const table of ['push_devices', 'notification_deliveries'])
      await assert.rejects(db.query('select * from ' + table), { code: '42501' });
  }
  await db.exec('reset role;delete from profiles;');
  for (const table of ['push_devices', 'notification_deliveries']) {
    assert.equal((await db.query('select * from ' + table)).rows.length, 0);
    assert.equal(
      (await db.query('select relrowsecurity as enabled from pg_class where relname=$1', [table]))
        .rows[0].enabled,
      true,
    );
  }
  console.log(
    'Reminder migration replay, grants, row security flags, duplicate claims and cascade PASS',
  );
} finally {
  await db.close();
}
