import express from 'express';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { dateToday, validDate, reportRanges } from './dates.js';

const SLOTS = ['fasting','breakfast','lunch','dinner'];
const SESSION_COOKIE = 'sweety_session';
const sessionHash = token => createHash('sha256').update(token).digest('hex');
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const projection = "id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, glucose";
const ordering = "reading_date DESC, CASE slot WHEN 'fasting' THEN 1 WHEN 'breakfast' THEN 2 WHEN 'lunch' THEN 3 ELSE 4 END";
class HttpError extends Error {
  constructor(status,message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
function validateReading(body,today) {
  const {date, slot, glucose} = body || {};
  if (!validDate(date) || date < '1900-01-01') fail(400,'Enter a valid date in YYYY-MM-DD format (1900 or later).');
  if (date > today) fail(400,'Readings cannot be dated in the future.');
  if (!SLOTS.includes(slot)) fail(400,'Select one of the four reading slots.');
  if (!Number.isInteger(glucose) || glucose < 40 || glucose > 600) fail(400,'Enter a whole number between 40 and 600 mg/dL.');
  return [date,slot,glucose];
}
function validId(raw) {
  const id = Number(raw);
  if (!/^[1-9][0-9]*$/.test(raw) || !Number.isSafeInteger(id) || id > 2147483647) fail(400,'Invalid reading ID.');
  return id;
}
function summary(rows) {
  if (!rows.length) return {count:0,highest:null,lowest:null,average:null};
  let highest = 0, lowest = Infinity, sum = 0;
  for (const {glucose} of rows) {highest = Math.max(highest,glucose); lowest = Math.min(lowest,glucose); sum += glucose;}
  return {count:rows.length,highest,lowest,average:Number((sum/rows.length).toFixed(1))};
}

export function createApp(db,{timeZone='UTC', secureCookies=false, origin, now=()=>new Date(), staticDir}={}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit:'16kb'}));
  app.use('/api',(req,res,next)=>{
    res.set('Cache-Control','no-store');
    res.set('X-Content-Type-Options','nosniff');
    if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
      const supplied = req.get('origin');
      if (supplied && supplied !== (origin ?? `${req.protocol}://${req.get('host')}`)) return res.status(403).json({error:'Request origin not allowed.'});
    }
    next();
  });
  const today = ()=>dateToday(timeZone,now());
  const cookieOptions = {httpOnly:true, sameSite:'lax', secure:secureCookies, path:'/'};
  const cookieToken = req => req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(SESSION_COOKIE+'='))?.slice(SESSION_COOKIE.length+1);
  async function establishSession(res,user) {
    const token = randomBytes(32).toString('hex');
    await db.query('DELETE FROM sessions WHERE expires_at <= NOW()');
    await db.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '7 days')",[sessionHash(token),user.id]);
    res.cookie(SESSION_COOKIE, token, {...cookieOptions,maxAge:7*86400000});
    return {user:{id:user.id,name:user.name,email:user.email},today:today(),timeZone};
  }
  async function requireUser(req,res,next) {
    const token = cookieToken(req);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) fail(401,'Please log in.');
    const {rows} = await db.query('SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON s.user_id=u.id WHERE token_hash=$1 AND expires_at>NOW()',[sessionHash(token)]);
    if (!rows[0]) fail(401,'Please log in.');
    req.user = rows[0];
    next();
  }
  app.post('/api/register',async(req,res)=>{
    const {name,email,password} = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length>100) fail(400,'Enter a name of 1–100 characters.');
    if (typeof email !== 'string' || email.trim().length>254 || !emailPattern.test(email.trim())) fail(400,'Enter a valid email address.');
    if (typeof password !== 'string' || password.length<8 || Buffer.byteLength(password)>72) fail(400,'Use a password of at least 8 characters and at most 72 UTF-8 bytes.');
    const hash = await bcrypt.hash(password,12);
    const {rows} = await db.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING RETURNING id,name,email',[name.trim(),email.trim().toLowerCase(),hash]);
    if (!rows[0]) fail(409,'That email is already registered.');
    res.status(201).json(await establishSession(res,rows[0]));
  });
  app.post('/api/login',async(req,res)=>{
    const {email,password} = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || email.length>254 || Buffer.byteLength(password)>72) fail(400,'Enter an email and password.');
    const {rows} = await db.query('SELECT id,name,email,password_hash FROM users WHERE email=$1',[email.trim().toLowerCase()]);
    // A dummy bcrypt comparison avoids a fast path revealing whether an email exists.
    const hash = rows[0]?.password_hash ?? '$2b$12$6tZUr2wT4FAKAsdDaL1h2e5bv9nQfZ7QKnqQGxLQofqTEq0O3gM9e';
    const matches = await bcrypt.compare(password,hash);
    if (!rows[0] || !matches) fail(401,'Incorrect email or password.');
    res.json(await establishSession(res,rows[0]));
  });
  app.post('/api/logout',async(req,res)=>{
    const token = cookieToken(req);
    if (token && /^[a-f0-9]{64}$/.test(token)) await db.query('DELETE FROM sessions WHERE token_hash=$1',[sessionHash(token)]);
    res.clearCookie(SESSION_COOKIE,cookieOptions); res.status(204).end();
  });
  app.get('/api/me',requireUser,(req,res)=>res.json({user:req.user,today:today(),timeZone}));
  app.get('/api/readings',requireUser,async(req,res)=>{
    const {rows} = await db.query(`SELECT ${projection} FROM readings WHERE user_id=$1 ORDER BY ${ordering}`,[req.user.id]);
    res.json(rows);
  });
  app.post('/api/readings',requireUser,async(req,res)=>{
    const fields = validateReading(req.body,today());
    const {rows} = await db.query(`INSERT INTO readings(user_id,reading_date,slot,glucose) VALUES($1,$2,$3,$4) RETURNING ${projection}`,[req.user.id,...fields]);
    res.status(201).json(rows[0]);
  });
  app.put('/api/readings/:id',requireUser,async(req,res)=>{
    const id = validId(req.params.id), fields=validateReading(req.body,today());
    const {rows} = await db.query(`UPDATE readings SET reading_date=$3,slot=$4,glucose=$5 WHERE id=$1 AND user_id=$2 RETURNING ${projection}`,[id,req.user.id,...fields]);
    if (!rows[0]) fail(404,'Reading not found.');
    res.json(rows[0]);
  });
  app.delete('/api/readings/:id',requireUser,async(req,res)=>{
    const {rows} = await db.query('DELETE FROM readings WHERE id=$1 AND user_id=$2 RETURNING id',[validId(req.params.id),req.user.id]);
    if (!rows.length) fail(404,'Reading not found.');
    res.status(204).end();
  });
  app.get('/api/reports',requireUser,async(req,res)=>{
    const date = req.query.date ?? today();
    if (!validDate(date) || date < '1900-01-01' || date > today()) fail(400,'Select a valid date that is not in the future.');
    const ranges = reportRanges(date);
    const {rows} = await db.query(`SELECT ${projection} FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3 ORDER BY ${ordering}`,[req.user.id,ranges.previous[0],date]);
    const reports = Object.fromEntries(Object.entries(ranges).map(([key,[start,end]])=>{
      const selected=rows.filter(r=>r.date>=start && r.date<=end);
      return [key,{start,end,...summary(selected),...(key==='daily'?{readings:selected}:{})}];
    }));
    res.json(reports);
  });
  app.use('/api',(req,res)=>res.status(404).json({error:'Endpoint not found.'}));
  if (staticDir) app.use(express.static(staticDir));
  app.use((error,req,res,next)=>{
    if (error instanceof HttpError) return res.status(error.status).json({error:error.message});
    if (error.code==='23505') return res.status(409).json({error:'There is already a reading for this date and slot.'});
    if (error.type==='entity.parse.failed') return res.status(400).json({error:'Invalid JSON.'});
    if (error.type==='entity.too.large') return res.status(413).json({error:'Request is too large.'});
    console.error('Request failed:',error.message);
    res.status(500).json({error:'Something went wrong. Please try again.'});
  });
  return app;
}
