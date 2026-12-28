import { newDatabase, init } from './db.js';
const db=newDatabase();
try { await init(db); console.log('Tables ready.'); } finally { await db.end(); }
