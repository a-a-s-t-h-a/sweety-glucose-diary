import { createApp } from './app.js';
import { newDatabase } from './db.js';
import { fileURLToPath } from 'node:url';
const db = newDatabase();
const port = Number(process.env.PORT || 3001);
await db.query('SELECT 1');
const app = createApp(db,{
  timeZone:process.env.APP_TIME_ZONE || 'UTC',
  origin:process.env.APP_ORIGIN,
  secureCookies:process.env.SECURE_COOKIES==='true',
  staticDir:fileURLToPath(new URL('../dist',import.meta.url))
});
app.listen(port,()=>console.log(`Sweety API listening on http://localhost:${port}`));
