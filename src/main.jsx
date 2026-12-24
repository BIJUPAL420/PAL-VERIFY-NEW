import React,{useEffect,useMemo,useState} from 'react';
import{createRoot}from'react-dom/client';
import{createClient}from'@supabase/supabase-js';
import{ShieldCheck,LayoutDashboard,ClipboardList,Users,MapPin,LogOut,Plus,Search,FileDown,CheckCircle,Clock,Menu,X,Building2,UserRound,KeyRound,Camera,RefreshCw}from'lucide-react';
import{jsPDF}from'jspdf';
import './style.css';
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const appUrl=import.meta.env.VITE_APP_URL||window.location.origin+import.meta.env.BASE_URL;
const db=url&&key&&!url.includes('YOUR_PROJECT')?createClient(url,key):null;
const roles=['admin','company','supervisor','verifier'];
const types=['Address Verification','Residence Verification','Business Verification','Office Verification','Employee Document Verification','Other'];
function App(){
 const [session,setSession]=useState(null),[profile,setProfile]=useState(null),[page,setPage]=useState('Dashboard'),[cases,setCases]=useState([]),[users,setUsers]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[authMode,setAuthMode]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[newPassword,setNewPassword]=useState(''),[recovery,setRecovery]=useState(false),[pendingConfirmation,setPendingConfirmation]=useState(false),[role,setRole]=useState('company'),[passcode,setPasscode]=useState(''),[query,setQuery]=useState(''),[showForm,setShowForm]=useState(false),[showUserForm,setShowUserForm]=useState(false),[userForm,setUserForm]=useState({full_name:'',email:'',password:'',role:'verifier',company_code:''}),[mobile,setMobile]=useState(false);
 const [form,setForm]=useState({case_number:'',customer_name:'',phone:'',type:types[0],address:'',notes:'',status:'Pending',supervisor_id:'',verifier_id:''});
 useEffect(()=>{if(!db)return;db.auth.getSession().then(({data})=>setSession(data.session));const{data:{subscription}}=db.auth.onAuthStateChange((event,s)=>{if(event==='PASSWORD_RECOVERY')setRecovery(true);setSession(s)});return()=>subscription.unsubscribe()},[]);
 useEffect(()=>{if(session&&!recovery)loadData();else if(!session){setProfile(null);setCases([])}},[session,recovery]);
 async function loadData(){setLoading(true);setError('');const uid=session.user.id;setProfile({id:uid,email:session.user.email,role:'company',full_name:session.user.email});try{const p=await db.from('profiles').select('*').eq('id',uid).maybeSingle();if(p.error)throw p.error;const currentProfile=p.data||{id:uid,email:session.user.email,role:'company',full_name:session.user.email};setProfile(currentProfile);const c=await db.from('cases').select('*').order('created_at',{ascending:false});if(c.error)throw c.error;setCases(c.data||[]);if(currentProfile.role==='admin'){const u=await db.from('profiles').select('*').order('created_at',{ascending:false});if(u.error)throw u.error;setUsers(u.data||[])}else if(['company','supervisor'].includes(currentProfile.role)){const wanted=currentProfile.role==='supervisor'?'verifier':'supervisor';const u=await db.from('profiles').select('*').eq('role',wanted).order('created_at',{ascending:false});if(u.error)throw u.error;setUsers(u.data||[])}}catch(err){console.error('PAL VERIFY load error:',err);setError(err?.message||'Could not load your dashboard. Check your internet connection and database setup.')}finally{setLoading(false)}}
 async function login(e){e.preventDefault();setError('');const{data,error}=await db.auth.signInWithPassword({email,password});if(error){setError(error.message);return}const p=await db.from('profiles').select('role').eq('id',data.user.id).maybeSingle();if(p.error||!p.data){await db.auth.signOut();setError('Your account role could not be verified. Contact Admin.');return}if(p.data.role!==role){await db.auth.signOut();setError('This account is registered as '+p.data.role+'. Please select the correct role.');return}}
 async function signup(e){e.preventDefault();setError('');if(role==='company'&&!passcode.trim()){setError('Company pass/code is required.');return}const{data,error}=await db.auth.signUp({email,password,options:{emailRedirectTo:appUrl,data:{full_name:email.split('@')[0],requested_role:role,company_code:passcode}}});if(error)setError(error.message);else{setError(data.session?'Account created.':'Check your email to confirm your account.');setPendingConfirmation(!data.session)}}
 async function resendConfirmation(){setError('');const{error}=await db.auth.resend({type:'signup',email,options:{emailRedirectTo:appUrl}});setError(error?error.message:'Confirmation email sent. Check your inbox and spam folder.')}
 async function sendReset(e){e.preventDefault();setError('');const{error}=await db.auth.resetPasswordForEmail(email,{redirectTo:appUrl});setError(error?error.message:'Password reset email sent. Check your inbox and spam folder.')}
 async function updatePassword(e){e.preventDefault();setError('');const{error}=await db.auth.updateUser({password:newPassword});if(error)setError(error.message);else{setRecovery(false);setNewPassword('');setError('Password updated. You can now use your new password.')}}
 async function saveCase(e){e.preventDefault();setError('');const payload={case_number:form.case_number,customer_name:form.customer_name,phone:form.phone,type:form.type,address:form.address,notes:form.notes,status:form.status,supervisor_id:form.supervisor_id||null,verifier_id:form.verifier_id||null};if(!form.id)payload.created_by=session.user.id;const {error}=form.id?await db.from('cases').update(payload).eq('id',form.id):await db.from('cases').insert(payload);if(error){setError(error.message);return}setShowForm(false);setForm({case_number:'',customer_name:'',phone:'',type:types[0],address:'',notes:'',status:'Pending',supervisor_id:'',verifier_id:''});loadData()}
 async function removeCase(id){if(!confirm('Delete this verification case?'))return;const{error}=await db.from('cases').delete().eq('id',id);if(error)setError(error.message);else loadData()}
 async function changeStatus(c,status){const{error}=await db.from('cases').update({status}).eq('id',c.id);if(error)setError(error.message);else loadData()}
 async function changeUserRole(u,nextRole){if(u.id===session.user.id){setError('You cannot change your own admin role here.');return}if(!roles.includes(nextRole)){setError('Invalid role.');return}const{error}=await db.from('profiles').update({role:nextRole}).eq('id',u.id);if(error){setError(error.message);return}await loadData()}
 async function deleteUser(u){
  if((u.email||'').toLowerCase()==='bijupalacc@gmail.com'){setError('The Main Admin account is protected and cannot be deleted.');return}
  if(u.id===session.user.id){setError('You cannot delete your own account.');return}
  if(!confirm('Delete '+(u.full_name||u.email)+'? This will also delete cases created by this account and its attendance records.'))return;
  setLoading(true);setError('');
  try{
   const{data,error:invokeError}=await db.functions.invoke('admin-delete-user',{body:{user_id:u.id}});
   if(invokeError){
    let details=invokeError.message||'The delete request failed.';
    if(invokeError.context){try{const payload=await invokeError.context.json();details=payload?.error||payload?.message||details}catch{}}
    throw new Error(details);
   }
   if(data?.error)throw new Error(data.error);
   const {data:remainingProfile,error:verifyError}=await db.from('profiles').select('id').eq('id',u.id).maybeSingle();
   if(verifyError)throw new Error('Delete request returned success, but verification failed: '+verifyError.message);
   if(remainingProfile)throw new Error(data?.message||'The account still exists in the profiles table. Check the Edge Function delete operation.');
   await loadData();setError('Account deleted successfully.');
  }catch(err){setError('Account deletion failed: '+(err?.message||String(err)))}
  finally{setLoading(false)}
 }
 async function createUser(e){
  e.preventDefault();
  setError('');
  setLoading(true);
  try {
   // Use the Supabase SDK so the current signed-in session and function headers
   // are attached consistently; this also avoids hand-built fetch/CORS mistakes.
   const {data,error:invokeError}=await db.functions.invoke('admin-create-user',{body:userForm});
   if(invokeError){
    let details=invokeError.message||'The account-creation request failed.';
    if(invokeError.context){
     try{
      const payload=await invokeError.context.json();
      details=payload?.error||payload?.message||details;
     }catch{}
    }
    throw new Error(details);
   }
   if(data?.error) throw new Error(data.error);
   if(!data?.success) throw new Error('The server did not confirm account creation. Please check Supabase Function logs.');
   setShowUserForm(false);
   setUserForm({full_name:'',email:'',password:'',role:'verifier',company_code:''});
   await loadData();
   setError('Account created successfully.');
  } catch(err) {
   console.error('PAL VERIFY admin-create-user invocation error:',err);
   setError('Account creation failed: '+(err?.message||String(err)));
  } finally {
   setLoading(false);
  }
 }
 const visible=useMemo(()=>cases.filter(c=>[c.case_number,c.customer_name,c.phone,c.type,c.status].join(' ').toLowerCase().includes(query.toLowerCase())&&(profile?.role==='admin'||(profile?.role==='company'&&c.created_by===session?.user?.id)||(profile?.role==='supervisor'&&c.supervisor_id===session?.user?.id)||(profile?.role==='verifier'&&c.verifier_id===session?.user?.id))),[cases,query,profile,session]);
 const stats=[['Total Cases',visible.length,ClipboardList],['Pending',visible.filter(c=>c.status==='Pending').length,Clock],['In Progress',visible.filter(c=>c.status==='In Progress').length,RefreshCw],['Completed',visible.filter(c=>c.status==='Completed').length,CheckCircle]];
 function exportPDF(){const pdf=new jsPDF();pdf.setFontSize(18);pdf.text('PAL VERIFY - CASE REPORT',14,18);pdf.setFontSize(9);pdf.text(new Date().toLocaleString(),14,25);let y=35;visible.forEach((c,i)=>{const line=[c.case_number||'-',c.customer_name||'-',c.type,c.status].join(' | ');pdf.text(line.slice(0,110),14,y);y+=7;if(y>280){pdf.addPage();y=18}});pdf.save('pal-verify-report.pdf')}
 if(!db)return <div className="setup"><div className="brand big"><ShieldCheck/> PAL VERIFY</div><h1>Connect your Supabase project</h1><p>The app source is ready. Add your Supabase URL and anon/publishable key in GitHub repository secrets or deployment environment variables.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_ANON_KEY</code><p>Then run the SQL in <b>supabase/schema.sql</b> once in Supabase SQL Editor.</p></div>;
 if(recovery)return <main className="auth"><section className="auth-card"><div className="brand"><ShieldCheck/> PAL VERIFY</div><h1>Set a new password</h1><form onSubmit={updatePassword}><label>New password</label><input type="password" minLength="6" required value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="At least 6 characters"/><button className="primary wide">Update password</button></form>{error&&<p className="error">{error}</p>}</section></main>;
 if(!session&&authMode==='forgot')return <main className="auth"><section className="auth-card"><div className="brand"><ShieldCheck/> PAL VERIFY</div><h1>Reset password</h1><form onSubmit={sendReset}><label>Email address</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/><button className="primary wide">Send reset link</button></form>{error&&<p className="error">{error}</p>}<button className="link" onClick={()=>{setAuthMode('login');setError('')}}>Back to login</button></section></main>;
 if(!session)return <main className="auth"><section className="auth-card"><div className="brand"><ShieldCheck/> PAL VERIFY</div><p className="muted">Field verification management system</p><h1>{authMode==='login'?'Welcome back':'Company registration'}</h1><form onSubmit={authMode==='login'?login:signup}><label>Select role</label><select value={role} onChange={e=>{setRole(e.target.value);setAuthMode('login');setError('')}}><option value="admin">Admin</option><option value="company">Company</option><option value="supervisor">Supervisor</option><option value="verifier">Verifier</option></select><label>Email address</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/><label>Password</label><input type="password" minLength="6" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/>{authMode==='signup'&&role==='company'&&<><label>Company pass/code</label><input value={passcode} onChange={e=>setPasscode(e.target.value)} required/></>}<button className="primary wide">{authMode==='login'?'Sign in':'Register company'}</button></form>{error&&<p className="error">{error}</p>}{pendingConfirmation&&<button className="link" onClick={resendConfirmation}>Resend confirmation email</button>}<button className="link" onClick={()=>{setAuthMode('forgot');setError('')}}>Forgot password?</button>{role==='company'&&<button className="link" onClick={()=>{setAuthMode(authMode==='login'?'signup':'login');setError('')}}>{authMode==='login'?'New company? Create an account':'Already registered? Sign in'}</button>}<p className="tiny">{role==='admin'?'Admin accounts are created securely and cannot be self-registered.':role==='company'?'Only Company accounts can self-register using a valid Company pass/code.':'This role is created by Admin. Use the ID and password provided by Admin.'}</p></section></main>
 const nav=[['Dashboard',LayoutDashboard],['Verification Cases',ClipboardList],...(profile?.role==='admin'||profile?.role==='supervisor'?[['Team & Users',Users]]:[]),...(['admin','supervisor','verifier'].includes(profile?.role)?[['Attendance',Clock]]:[])];
 return <div className="app"><aside className={mobile?'sidebar open':'sidebar'}><div className="brand"><ShieldCheck/> PAL VERIFY</div><div className="role-chip">{profile?.role||'user'} workspace</div><nav>{nav.map(([n,I])=><button className={page===n?'active':''} onClick={()=>{setPage(n);setMobile(false)}}><I size={18}/>{n}</button>)}</nav><div className="side-bottom"><div className="user"><div className="avatar">{(profile?.full_name||'P')[0].toUpperCase()}</div><div><b>{profile?.full_name||profile?.email}</b><small>{profile?.email}</small></div></div><button className="logout" onClick={()=>db.auth.signOut()}><LogOut size={17}/> Sign out</button></div></aside><main className="main"><header><button className="mobile-menu" onClick={()=>setMobile(!mobile)}><Menu/></button><div><h1>{page}</h1><p className="muted">Good day, {profile?.full_name||'User'}</p></div><span className="role-chip desktop">{profile?.role}</span></header>{error&&<div className="notice">{error}<button onClick={()=>setError('')}><X size={16}/></button></div>}
 {page==='Dashboard'&&<><div className="stats">{stats.map(([n,v,I])=><article className="stat"><div><span>{n}</span><strong>{v}</strong></div><I/></article>)}</div><section className="panel"><div className="panel-head"><div><h2>Recent verification cases</h2><p className="muted">Latest activity across your workspace</p></div><button className="secondary" onClick={()=>setPage('Verification Cases')}>View all</button></div><CaseTable rows={visible.slice(0,6)} edit={c=>{setForm(c);setShowForm(true)}} remove={removeCase} changeStatus={changeStatus} role={(profile?.role||'company')} users={users}/></section></>}
 {page==='Verification Cases'&&<section className="panel"><div className="panel-head"><div><h2>All cases</h2><p className="muted">Create, assign and track field verification work</p></div><div className="actions"><button className="secondary" onClick={exportPDF}><FileDown size={16}/> PDF Report</button>{(profile?.role||'company')!=='verifier'&&<button className="primary" onClick={()=>{setForm({case_number:'',customer_name:'',phone:'',type:types[0],address:'',notes:'',status:'Pending',supervisor_id:'',verifier_id:''});setShowForm(true)}}><Plus size={17}/> New Case</button>}</div></div><div className="search"><Search size={17}/><input placeholder="Search case, customer, phone..." value={query} onChange={e=>setQuery(e.target.value)}/></div><CaseTable rows={visible} edit={c=>{setForm(c);setShowForm(true)}} remove={removeCase} changeStatus={changeStatus} role={(profile?.role||'company')} users={users}/></section>}
 {page==='Team & Users'&&<section className="panel"><div className="panel-head"><div><h2>Team & Users</h2><p className="muted">Accounts and roles registered in this workspace.</p></div>{profile?.role==='admin'&&<button className="primary" onClick={()=>setShowUserForm(true)}><Plus size={17}/> Create Account</button>}</div>{users.map(u=><div className="user-row"><div className="avatar">{(u.full_name||u.email||'U')[0].toUpperCase()}</div><div><b>{u.full_name||u.email}</b><small>{u.email}</small></div>{profile?.role==='admin'&&<select aria-label={'Role for '+u.email} value={u.role} disabled={u.id===session.user.id} onChange={e=>changeUserRole(u,e.target.value)}>{roles.map(r=><option value={r}>{r[0].toUpperCase()+r.slice(1)}</option>)}</select>}{profile?.role==='admin'&&(u.email||'').toLowerCase()!=='bijupalacc@gmail.com'&&u.id!==session.user.id&&<button className="danger" disabled={loading} onClick={()=>deleteUser(u)}>Delete</button>}</div>)}</section>}
 {page==='Attendance'&&<Attendance db={db} user={session.user} role={profile?.role} users={users}/>}
 </main>{showUserForm&&<div className="overlay"><form className="modal" onSubmit={createUser}><div className="panel-head"><h2>Create User Account</h2><button type="button" className="icon-btn" onClick={()=>setShowUserForm(false)}><X/></button></div><div className="form-grid"><div className="full"><label>Full name</label><input required value={userForm.full_name} onChange={e=>setUserForm({...userForm,full_name:e.target.value})}/></div><div className="full"><label>Email address</label><input type="email" required value={userForm.email} onChange={e=>setUserForm({...userForm,email:e.target.value})}/></div><div className="full"><label>Temporary password (minimum 6 characters)</label><input type="password" minLength="6" required value={userForm.password} onChange={e=>setUserForm({...userForm,password:e.target.value})}/></div><div className="full"><label>Account role</label><select value={userForm.role} onChange={e=>setUserForm({...userForm,role:e.target.value})}>{roles.map(r=><option value={r}>{r[0].toUpperCase()+r.slice(1)}</option>)}</select></div>{userForm.role==='company'&&<div className="full"><label>Company pass/code</label><input required value={userForm.company_code} onChange={e=>setUserForm({...userForm,company_code:e.target.value})}/></div>}</div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowUserForm(false)}>Cancel</button><button disabled={loading} className="primary">{loading?'Creating...':'Create Account'}</button></div></form></div>}{showForm&&<div className="overlay"><form className="modal" onSubmit={saveCase}><div className="panel-head"><h2>{form.id?'Edit case':'New verification case'}</h2><button type="button" className="icon-btn" onClick={()=>setShowForm(false)}><X/></button></div><div className="form-grid"><div><label>Case number</label><input value={form.case_number} onChange={e=>setForm({...form,case_number:e.target.value})} placeholder="PV-0001"/></div><div><label>Customer name</label><input required value={form.customer_name} onChange={e=>setForm({...form,customer_name:e.target.value})}/></div><div><label>Phone</label><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></div><div><label>Verification type</label><select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>{types.map(t=><option>{t}</option>)}</select></div><div className="full"><label>Address / location</label><textarea value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></div><div className="full"><label>Notes / instructions</label><textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></div>{['admin','company'].includes(profile?.role)&&<div className="full"><label>Assign to Supervisor</label><select aria-label="Assign to Supervisor" value={form.supervisor_id||''} onChange={e=>setForm({...form,supervisor_id:e.target.value})}><option value=''>Not assigned</option>{users.filter(u=>u.role==='supervisor').map(u=><option key={u.id} value={u.id}>{u.full_name||u.email}</option>)}</select></div>}{profile?.role==='supervisor'&&<div className="full"><label>Assign to Verifier</label><select aria-label="Assign to Verifier" value={form.verifier_id||''} onChange={e=>setForm({...form,verifier_id:e.target.value})}><option value=''>Not assigned</option>{users.map(u=><option key={u.id} value={u.id}>{u.full_name||u.email}</option>)}</select></div>}<div><label>Status</label><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{['Pending','In Progress','Completed','Rejected'].map(s=><option>{s}</option>)}</select></div></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowForm(false)}>Cancel</button><button className="primary">Save case</button></div></form></div>}</div>
}
function CaseTable({rows,edit,remove,changeStatus,role,users}){return <div className="table-wrap"><table><thead><tr><th>Case</th><th>Customer</th><th>Type</th><th>{role==='supervisor'?'Assigned Verifier':'Assigned Supervisor'}</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>{rows.map(c=><tr><td><b>{c.case_number||'—'}</b></td><td>{c.customer_name}<small>{c.phone}</small></td><td>{c.type}</td><td>{(role==='supervisor'?users.find(u=>u.id===c.verifier_id):users.find(u=>u.id===c.supervisor_id))?.full_name||(role==='supervisor'?users.find(u=>u.id===c.verifier_id):users.find(u=>u.id===c.supervisor_id))?.email||'Not assigned'}</td><td><span className={'status '+(c.status||'Pending').toLowerCase().replace(' ','-')}>{c.status}</span></td><td>{c.created_at?new Date(c.created_at).toLocaleDateString():'—'}</td><td><div className="table-actions">{role!=='verifier'&&<button onClick={()=>edit(c)}>Edit</button>}{role==='admin'&&<button className="danger" onClick={()=>remove(c.id)}>Delete</button>}<select aria-label="Update status" value={c.status} onChange={e=>changeStatus(c,e.target.value)}>{['Pending','In Progress','Completed','Rejected'].map(s=><option>{s}</option>)}</select></div></td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No verification cases found.</div>}</div>}
function Attendance({db,user,role,users=[]}){
 const [rows,setRows]=useState([]),[attendanceUsers,setAttendanceUsers]=useState(users),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 async function load(){
  const{data,error}=await db.from('attendance').select('*').order('created_at',{ascending:false}).limit(500);
  if(error)setErr(error.message);else {setRows(data||[]);if(role==='admin'){const ids=[...new Set((data||[]).map(r=>r.user_id).filter(Boolean))];if(ids.length){const p=await db.from('profiles').select('id,full_name,email').in('id',ids);if(p.error)setErr('Attendance loaded, but employee names could not be loaded: '+p.error.message);else setAttendanceUsers(p.data||[]);}}}
 }
 useEffect(()=>{load()},[]);
 async function mark(action){
  setBusy(true);setErr('');
  const{error}=await db.from('attendance').insert({user_id:user.id,action,marked_at:new Date().toISOString()});
  if(error)setErr(error.message);else await load();
  setBusy(false);
 }
 async function review(id,status){
  setBusy(true);setErr('');
  const{error}=await db.from('attendance').update({approval_status:status}).eq('id',id);
  if(error)setErr(error.message);else await load();
  setBusy(false);
 }
 const visibleRows=rows.filter(r=>role==='admin'||r.user_id===user.id);
 const dateKey=value=>{const d=new Date(value);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 const dayStates={};
 visibleRows.forEach(r=>{const key=dateKey(r.marked_at||r.created_at);const state=(r.approval_status||'Pending').toLowerCase();if(!dayStates[key]||state==='approved'||(state==='pending'&&dayStates[key]!=='approved'))dayStates[key]=state});
 const first=new Date(month.getFullYear(),month.getMonth(),1),offset=first.getDay(),days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const cells=[...Array(offset).fill(null),...Array.from({length:days},(_,i)=>i+1)];
 return <section className="panel">
  <h2>Attendance</h2><p className="muted">{role==='admin'?'Review team attendance and approval dates.':'Record your field duty check-in and check-out.'}</p>
  {err&&<p className="error">{err}</p>}
  {role!=='admin'&&<div className="attendance-actions"><button disabled={busy} className="primary" onClick={()=>mark('Check In')}>Check In</button><button disabled={busy} className="secondary" onClick={()=>mark('Check Out')}>Check Out</button></div>}
  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,marginTop:20}}>
   <button className="secondary" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}>Previous</button>
   <h3 style={{margin:0}}>{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h3>
   <button className="secondary" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}>Next</button>
  </div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(7,minmax(0,1fr))',gap:6,marginTop:14,textAlign:'center'}}>
   {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><b style={{padding:'8px 0'}}>{d}</b>)}
   {cells.map((day,i)=>{if(!day)return <span key={'blank'+i}/>;const key=dateKey(new Date(month.getFullYear(),month.getMonth(),day));const state=dayStates[key];const bg=state==='approved'?'#16803c':state==='rejected'?'#b42318':state==='pending'?'#f3c969':'transparent';const color=state==='pending'?'#222':state?'#fff':'inherit';return <div key={key} title={state?state+' attendance':''} style={{padding:'10px 2px',borderRadius:8,background:bg,color,border:state?'1px solid transparent':'1px solid var(--border,#ddd)',fontWeight:state==='approved'?'700':'500'}}>{day}</div>})}
  </div>
  <p className="muted" style={{fontSize:12,marginTop:10}}>Green = Approved · Yellow = Pending · Red = Rejected</p>
  <h3>{role==='admin'?'Team attendance':'My recent attendance'}</h3>
  {visibleRows.map(r=><div className="attendance-row" key={r.id}><div><b>{r.action}</b><small>{role==='admin'?(attendanceUsers.find(u=>u.id===r.user_id)?.full_name||attendanceUsers.find(u=>u.id===r.user_id)?.email||users.find(u=>u.id===r.user_id)?.full_name||users.find(u=>u.id===r.user_id)?.email||'Profile not found')+' · ':''}{new Date(r.marked_at||r.created_at).toLocaleString()}</small><small>Approval: {r.approval_status||'Pending'}</small></div>{role==='admin'&&(r.approval_status||'Pending')==='Pending'&&<div className="table-actions"><button disabled={busy} onClick={()=>review(r.id,'Approved')}>Approve</button><button disabled={busy} className="danger" onClick={()=>review(r.id,'Rejected')}>Reject</button></div>}</div>)}
 </section>;
}
createRoot(document.getElementById('root')).render(<App/>);