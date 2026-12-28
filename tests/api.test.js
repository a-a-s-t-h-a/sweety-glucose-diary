import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {createApp} from '../server/app.js';
import {init} from '../server/db.js';
import {dateToday,validDate,reportRanges} from '../server/dates.js';
let db,server,url,a,b;
const staticDir=fileURLToPath(new URL('../dist',import.meta.url));
before(async()=>{
  db=new PGlite();
  await init(db);
  server=createApp(db,{staticDir,timeZone:'Asia/Kolkata',now:()=>new Date('2024-03-15T10:00:00Z')}).listen(0);
  await new Promise(r=>server.once('listening',r));
  url='http://127.0.0.1:'+server.address().port;
});
after(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.close();});
async function call(path,method='GET',body,cookie,origin){
  const res=await fetch(url+'/api'+path,{method,headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{}),...(origin?{origin}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const data=res.status===204?null:await res.json();
  return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0],header:res.headers.get('set-cookie')};
}
const reading=(date,slot,glucose)=>({date,slot,glucose});
test('calendar ranges handle leap years and January; application timezone',()=>{
  assert.equal(dateToday('Asia/Kolkata',new Date('2024-03-14T20:00:00Z')),'2024-03-15');
  assert.equal(validDate('2024-02-30'),false);
  assert.equal(validDate('2024-02-29'),true);
  assert.deepEqual(reportRanges('2024-03-15'),{daily:['2024-03-15','2024-03-15'],mtd:['2024-03-01','2024-03-15'],previous:['2024-02-01','2024-02-29']});
  assert.deepEqual(reportRanges('2025-01-01').previous,['2024-12-01','2024-12-31']);
});
test('register, bcrypt password storage, cookie properties, login and authorization',async()=>{
  assert.equal((await call('/readings')).status,401);
  assert.equal((await call('/register','POST',{name:'A',email:'invalid',password:'password123'})).status,400);
  let r=await call('/register','POST',{name:' Test A ',email:'A@example.test',password:'password123'});
  assert.equal(r.status,201);assert.equal(r.data.user.name,'Test A');assert.match(r.header,/HttpOnly/i);assert.match(r.header,/SameSite=Lax/i);a=r.cookie;
  const row=(await db.query("SELECT password_hash FROM users WHERE email='a@example.test'")).rows[0];
  assert.match(row.password_hash,/^\$2[aby]\$/);assert.notEqual(row.password_hash,'password123');
  assert.equal((await call('/register','POST',{name:'Duplicate',email:'a@example.test',password:'password123'})).status,409);
  assert.equal((await call('/login','POST',{email:'a@example.test',password:'incorrect'})).status,401);
  assert.equal((await call('/login','POST',{email:'unknown@example.test',password:'incorrect'})).status,401);
  r=await call('/login','POST',{email:'A@example.test',password:'password123'});assert.equal(r.status,200);a=r.cookie;
  assert.equal((await call('/me','GET',undefined,a)).data.today,'2024-03-15');
  r=await call('/register','POST',{name:'Test B',email:'b@example.test',password:'password123'});assert.equal(r.status,201);b=r.cookie;
});
test('validate bounds, dates, integer values, slots and origin',async()=>{
  for(const r of [reading('2024-03-16','fasting',100),reading('2024-02-30','fasting',100),reading('2024-03-15','other',100),reading('2024-03-15','fasting',39),reading('2024-03-15','fasting',601),reading('2024-03-15','fasting',100.5),reading('2024-03-15','fasting','100')]){
    assert.equal((await call('/readings','POST',r,a)).status,400);
  }
  assert.equal((await call('/readings','POST',reading('2024-03-15','fasting',100),a,'https://other.example')).status,403);
});
test('four slots maximum and concurrent duplicate rejected by constraint; per-user isolation',async()=>{
  for (const [slot,n] of [['fasting',40],['breakfast',600],['lunch',101],['dinner',102]]){
    assert.equal((await call('/readings','POST',reading('2024-03-15',slot,n),a)).status,201);
  }
  assert.equal((await call('/readings','POST',reading('2024-03-15','fasting',100),a)).status,409);
  const r=await Promise.all([call('/readings','POST',reading('2024-03-14','fasting',111),a),call('/readings','POST',reading('2024-03-14','fasting',112),a)]);
  assert.deepEqual(r.map(x=>x.status).sort(),[201,409]);
  assert.deepEqual((await call('/readings','GET',undefined,b)).data,[]);
  assert.equal((await call('/readings','POST',reading('2024-03-15','fasting',123),b)).status,201);
});
test('update, delete, ownership, conflicting updates and report period boundaries',async()=>{
  const list=(await call('/readings','GET',undefined,a)).data;
  const id=list.find(x=>x.slot==='fasting'&&x.date==='2024-03-15').id;
  assert.equal((await call('/readings/'+id,'PUT',reading('2024-03-15','fasting',100),b)).status,404);
  assert.equal((await call('/readings/'+id,'DELETE',undefined,b)).status,404);
  assert.equal((await call('/readings/'+id,'PUT',reading('2024-03-15','breakfast',100),a)).status,409);
  assert.equal((await call('/readings/'+id,'PUT',reading('2024-03-15','fasting',104),a)).data.glucose,104);
  assert.equal((await call('/readings/'+id,'DELETE',undefined,a)).status,204);
  assert.equal((await call('/readings/'+id,'DELETE',undefined,a)).status,404);
  for(const value of [reading('2024-02-01','fasting',90),reading('2024-02-29','lunch',115),reading('2024-01-31','fasting',500),reading('2024-03-01','dinner',100)]){
    assert.equal((await call('/readings','POST',value,a)).status,201);
  }
  const r=(await call('/reports?date=2024-03-14','GET',undefined,a)).data;
  assert.equal(r.daily.count,1);
  assert.equal(r.mtd.count,2);assert.equal(r.mtd.lowest,100);
  assert.equal(r.mtd.average,(100+r.daily.readings[0].glucose)/2);
  assert.equal(r.previous.count,2);assert.equal(r.previous.highest,115);assert.equal(r.previous.lowest,90);assert.equal(r.previous.average,102.5);
  const empty=(await call('/reports?date=2024-03-01','GET',undefined,b)).data;
  assert.deepEqual(empty.daily,{start:'2024-03-01',end:'2024-03-01',count:0,highest:null,lowest:null,average:null,readings:[]});
  assert.equal((await call('/reports?date=2024-03-16','GET',undefined,a)).status,400);
});
test('logout invalidates session and expired token no longer authenticates',async()=>{
  assert.equal((await call('/logout','POST',undefined,a)).status,204);
  assert.equal((await call('/me','GET',undefined,a)).status,401);
  await db.query("UPDATE sessions SET expires_at = NOW()-INTERVAL '1 day'");
  assert.equal((await call('/me','GET',undefined,b)).status,401);
});

test('built client entrypoint and bundled assets served via HTTP',{skip:!existsSync(staticDir+'/index.html')},async()=>{
  const response=await fetch(url); assert.equal(response.status,200);
  const html=await response.text(); assert.match(html,/<title>Sweety/);
  const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1]);
  assert.equal(assets.length,2);
  for(const asset of assets){const res=await fetch(url+asset);assert.equal(res.status,200);assert.ok((await res.arrayBuffer()).byteLength>0);}
});
