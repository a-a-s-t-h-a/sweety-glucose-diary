// Local browser smoke test only: launches the built app on an ephemeral PostgreSQL engine.
import {PGlite} from '@electric-sql/pglite';
import {createApp} from '../server/app.js';
import {init} from '../server/db.js';
import {fileURLToPath} from 'node:url';
const db=new PGlite();
await init(db);
createApp(db,{timeZone:'Asia/Kolkata',now:()=>new Date('2024-03-15T10:00Z'),staticDir:fileURLToPath(new URL('../dist',import.meta.url))}).listen(31337,'127.0.0.1',()=>console.log('Browser smoke server ready at http://127.0.0.1:31337'));
