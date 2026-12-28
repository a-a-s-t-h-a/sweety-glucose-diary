import bcrypt from 'bcryptjs';
import { newDatabase, init } from './db.js';
import { dateToday, reportRanges } from './dates.js';
const db=newDatabase();
try {
  await init(db);
  const email='demo@example.test', hash=await bcrypt.hash('DemoSweety2026!',12);
  const {rows}=await db.query("INSERT INTO users(name,email,password_hash) VALUES('Demo Reader',$1,$2) ON CONFLICT(email) DO NOTHING RETURNING id",[email,hash]);
  if (!rows[0]) { console.log('Demo account already exists; no data changed.'); }
  else {
    const today=dateToday(process.env.APP_TIME_ZONE || 'UTC'), dates=reportRanges(today);
    for (const [date,slot,glucose] of [[today,'fasting',98],[today,'breakfast',128],[today,'lunch',115],[dates.mtd[0],'dinner',137],[dates.previous[0],'fasting',102],[dates.previous[1],'lunch',126]]) {
      await db.query('INSERT INTO readings(user_id,reading_date,slot,glucose) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[rows[0].id,date,slot,glucose]);
    }
    console.log('Fictional demo account created: demo@example.test / DemoSweety2026! (local demo only)');
  }
} finally { await db.end(); }
