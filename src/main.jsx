import React, {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
const slots=[['fasting','Morning fasting'],['breakfast','After breakfast'],['lunch','After lunch'],['dinner','After dinner']];
const slotName=key=>slots.find(s=>s[0]===key)?.[1] ?? key;
const pretty=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
async function api(path,method='GET',body){
  const response=await fetch('/api'+path,{method,credentials:'same-origin',...(body!==undefined?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(!response.ok){const result=await response.json().catch(()=>({}));const error=new Error(result.error||'Request failed. Please try again.');error.status=response.status;throw error;}
  return response.status===204?null:response.json();
}
function Brand(){return <div className="brand"><span className="mark" aria-hidden="true">✦</span><div>Sweety<span>GLUCOSE DIARY</span></div></div>;}
function Auth({onAuth}){
  const [register,setRegister]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    const body=Object.fromEntries(new FormData(e.currentTarget));
    try{onAuth(await api(register?'/register':'/login','POST',body));}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <main className="auth"><section className="welcome"><Brand/><p className="eyebrow">YOUR DAILY ROUTINE</p><h1>Small moments.<br/>Clearer patterns.</h1><p>A quiet space to keep your blood glucose readings organised, one day at a time.</p><div className="welcome-detail"><span>01 /</span> Log readings <span>02 /</span> Review trends <span>03 /</span> Keep your diary yours</div></section><section className="auth-card"><p className="eyebrow">PRIVATE BY DESIGN</p><h2>{register?'Create your account':'Welcome back'}</h2><p>{register?'Start your personal glucose diary.':'Sign in to see your personal readings.'}</p>
    <form onSubmit={submit}>{register&&<label>Full name<input name="name" required maxLength={100} autoComplete="name"/></label>}<label>Email address<input type="email" name="email" required maxLength={254} autoComplete="email"/></label><label>Password<input type="password" name="password" required minLength={register?8:undefined} autoComplete={register?'new-password':'current-password'}/></label>{register&&<small>At least 8 characters, maximum 72 UTF-8 bytes.</small>}{error&&<p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'}</button></form>
    <button className="text-button" onClick={()=>{setRegister(!register);setError('');}}>{register?'Already have an account? Sign in':'New here? Create an account'}</button>
  </section></main>;
}
function Report({title,data,tag}){
  return <article className="report-card"><div className="card-title"><h3>{title}</h3><span className="tag">{tag}</span></div><p className="period">{pretty(data.start)}{data.start!==data.end?' – '+pretty(data.end):''}</p>{data.count?<div className="metrics"><div><small>Average</small><strong>{data.average.toFixed(1)}</strong><span>mg/dL</span></div><div><small>Highest</small><strong>{data.highest}</strong><span>mg/dL</span></div><div><small>Lowest</small><strong>{data.lowest}</strong><span>mg/dL</span></div></div>:<div className="empty-message">No readings in this period yet.</div>}<p className="count">{data.count} {data.count===1?'reading':'readings'}</p></article>;
}
function Dashboard({session,onLogout}){
  const {user,today,timeZone}=session;
  const [selected,setSelected]=useState(today),[form,setForm]=useState({date:today,slot:'fasting',glucose:''}),[editing,setEditing]=useState(null);
  const [readings,setReadings]=useState([]),[reports,setReports]=useState(null),[error,setError]=useState(''),[formError,setFormError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0),[deleting,setDeleting]=useState(null);
  useEffect(()=>{let active=true;setError('');setReports(null);Promise.all([api('/readings'),api('/reports?date='+encodeURIComponent(selected))]).then(([r,p])=>{if(active){setReadings(r);setReports(p);}}).catch(e=>{if(active){if(e.status===401)onLogout();else setError(e.message);}});return()=>{active=false;};},[selected,refresh]);
  function reset(date=selected){setEditing(null);setForm({date,slot:'fasting',glucose:''});setFormError('');}
  async function save(e){e.preventDefault();setFormError('');setNotice('');setBusy(true);try{await api(editing?'/readings/'+editing:'/readings',editing?'PUT':'POST',{...form,glucose:Number(form.glucose)});setSelected(form.date);setNotice(editing?'Reading updated.':'Reading saved.');reset(form.date);setRefresh(x=>x+1);}catch(e){if(e.status===401)onLogout();else setFormError(e.message);}finally{setBusy(false);}}
  function edit(r){setEditing(r.id);setForm({date:r.date,slot:r.slot,glucose:String(r.glucose)});setFormError('');setNotice('');document.getElementById('reading-form')?.scrollIntoView({behavior:'smooth',block:'center'});}
  async function remove(id){setBusy(true);setError('');try{await api('/readings/'+id,'DELETE');if(editing===id)reset();setDeleting(null);setNotice('Reading deleted.');setRefresh(x=>x+1);}catch(e){if(e.status===401)onLogout();else setError(e.message);}finally{setBusy(false);}}
  async function logout(){try{await api('/logout','POST');onLogout();}catch(e){setError(e.message);}}
  const daily=reports?.daily.readings??[];
  return <><header><Brand/><div className="account"><span>{user.name}</span><button className="secondary" onClick={logout}>Sign out</button></div></header><main className="dashboard">
  <div className="intro"><div><p className="eyebrow">YOUR PERSONAL GLUCOSE DIARY</p><h1>Hello, {user.name.split(' ')[0]}.</h1><p>Track your readings and see the bigger picture.</p></div><label className="date-picker">Report date<input aria-label="Report date" type="date" min="1900-01-01" max={today} value={selected} onChange={e=>{if(e.target.value){setSelected(e.target.value);if(!editing)reset(e.target.value);}}}/><small>Time zone: {timeZone}</small></label></div>
  {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
  <section aria-labelledby="reports-heading"><div className="section-title"><h2 id="reports-heading">Your overview</h2><span>All values in mg/dL</span></div>{reports?<div className="report-grid"><Report title="Daily" data={reports.daily} tag="SELECTED DAY"/><Report title="Month to date" data={reports.mtd} tag="THROUGH DATE"/><Report title="Previous month" data={reports.previous} tag="FULL MONTH"/></div>:!error&&<p role="status">Loading reports…</p>}</section>
  <div className="work-grid"><section className="panel"><div className="card-title"><h2>Daily readings</h2><span className="tag">{daily.length}/4</span></div><p className="period">{pretty(selected)}</p><ul className="slot-list">{slots.map(([key,label])=>{const row=daily.find(x=>x.slot===key);return <li key={key}><span className="slot-icon" aria-hidden="true">{key==='fasting'?'☀':key==='dinner'?'☾':'●'}</span><div><strong>{label}</strong><small>{row?'Logged':'Not logged'}</small></div><div className="slot-value">{row?<><strong>{row.glucose}</strong><small>mg/dL</small></>:<button className="text-button" onClick={()=>{setEditing(null);setForm({date:selected,slot:key,glucose:''});setFormError('');}}>Add</button>}</div></li>;})}</ul></section>
  <section className="panel" id="reading-form"><div className="card-title"><h2>{editing?'Edit reading':'Log a reading'}</h2><span className="tag">DIARY</span></div><p className="period">One reading per slot, up to four each day.</p><form onSubmit={save}><label>Reading date<input type="date" required min="1900-01-01" max={today} value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label><label>Meal / time slot<select value={form.slot} onChange={e=>setForm({...form,slot:e.target.value})}>{slots.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>Glucose (mg/dL)<input type="number" inputMode="numeric" required min={40} max={600} step={1} placeholder="40–600" value={form.glucose} onChange={e=>setForm({...form,glucose:e.target.value})}/></label>{formError&&<p className="error" role="alert">{formError}</p>}<div className="form-actions"><button className="primary" disabled={busy}>{busy?'Saving…':editing?'Save changes':'Save reading'}</button>{editing&&<button type="button" className="secondary" onClick={()=>reset()}>Cancel</button>}</div></form></section></div>
  <section className="panel history"><div className="card-title"><h2>Reading history</h2><span className="tag">{readings.length} TOTAL</span></div>{readings.length?<div className="table-wrap"><table><thead><tr><th>Date</th><th>Slot</th><th>Glucose (mg/dL)</th><th>Actions</th></tr></thead><tbody>{readings.map(r=><tr key={r.id}><td>{pretty(r.date)}</td><td>{slotName(r.slot)}</td><td>{r.glucose}</td><td>{deleting===r.id?<div className="row-actions"><button disabled={busy} className="danger" onClick={()=>remove(r.id)}>Confirm delete</button><button className="text-button" onClick={()=>setDeleting(null)}>Cancel</button></div>:<div className="row-actions"><button className="text-button" onClick={()=>edit(r)} aria-label={'Edit '+slotName(r.slot)+' '+r.date}>Edit</button><button className="danger" onClick={()=>setDeleting(r.id)} aria-label={'Delete '+slotName(r.slot)+' '+r.date}>Delete</button></div>}</td></tr>)}</tbody></table></div>:<div className="empty-message">Your history is empty. Log your first reading above.</div>}</section><footer>Sweety is a personal record-keeping demo, not medical advice. · AI-assisted working draft</footer></main></>;
}
function App(){
 const [session,setSession]=useState(undefined),[error,setError]=useState('');
 useEffect(()=>{api('/me').then(setSession).catch(e=>{if(e.status===401)setSession(null);else setError(e.message);});},[]);
 if(error)return <main className="loading"><p role="alert">{error}</p><button className="secondary" onClick={()=>location.reload()}>Retry</button></main>;
 if(session===undefined)return <main className="loading" role="status">Loading Sweety…</main>;
 return session?<Dashboard session={session} onLogout={()=>setSession(null)}/>:<Auth onAuth={setSession}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
