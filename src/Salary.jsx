import React,{useEffect,useState} from 'react';
import {jsPDF} from 'jspdf';
import {FileDown,RefreshCw,Save,Wallet} from 'lucide-react';
export default function Salary({db,profile}){
 const [people,setPeople]=useState([]),[rates,setRates]=useState({}),[slips,setSlips]=useState([]),[month,setMonth]=useState(()=>new Date().toISOString().slice(0,7)),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const isAdmin=String(profile?.role||'').toLowerCase()==='admin';
 async function load(){
  setBusy(true);setMessage('');
  const [s,p,r]=await Promise.all([
   db.from('salary_slips').select('*').order('salary_month',{ascending:false}),
   isAdmin?db.from('profiles').select('id,full_name,email,role,employee_id').in('role',['supervisor','verifier']).order('full_name'):Promise.resolve({data:[],error:null}),
   isAdmin?db.from('employee_salary').select('*'):Promise.resolve({data:[],error:null})
  ]);
  if(s.error)setMessage(s.error.message);else setSlips(s.data||[]);
  if(p.error)setMessage(p.error.message);else setPeople(p.data||[]);
  if(r.error)setMessage(r.error.message);else setRates(Object.fromEntries((r.data||[]).map(x=>[x.user_id,String(x.monthly_salary)])));
  setBusy(false);
 }
 useEffect(()=>{load()},[]);
 async function saveRate(id){
  const amount=Number(rates[id]);if(!Number.isFinite(amount)||amount<0){setMessage('Please enter a valid monthly salary.');return}
  setBusy(true);const{error}=await db.from('employee_salary').upsert({user_id:id,monthly_salary:amount,updated_at:new Date().toISOString()},{onConflict:'user_id'});
  setMessage(error?error.message:'Monthly salary saved.');setBusy(false);
 }
 async function issueSlips(){
  const monthDate=month+'-01';setBusy(true);setMessage('');
  const payload=people.filter(p=>Number(rates[p.id])>0).map(p=>{const amount=Number(rates[p.id]);return {user_id:p.id,employee_name:p.full_name||p.email,employee_role:p.role,salary_month:monthDate,monthly_salary:amount,deductions:0,net_salary:amount}});
  if(!payload.length){setMessage('Set the monthly salary for Supervisors/Verifiers first.');setBusy(false);return}
  const{error}=await db.from('salary_slips').upsert(payload,{onConflict:'user_id,salary_month'});
  setMessage(error?'Salary slip could not be generated: '+error.message:'Salary slips for the selected month have been generated/updated.');await load();
 }
 function download(s){
  const pdf=new jsPDF();pdf.setFontSize(19);pdf.text('PAL VERIFY',20,22);pdf.setFontSize(15);pdf.text('MONTHLY SALARY SLIP',20,36);pdf.setFontSize(11);
  pdf.text('Employee: '+s.employee_name,20,54);pdf.text('Employee ID: '+(people.find(p=>p.id===s.user_id)?.employee_id||'—'),20,64);
  pdf.text('Designation: '+s.employee_role.toUpperCase(),20,74);pdf.text('Month: '+new Date(s.salary_month+'T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'}),20,84);
  pdf.line(20,94,190,94);pdf.text('Monthly Fixed Salary',20,108);pdf.text('Rs. '+Number(s.monthly_salary).toFixed(2),150,108);
  pdf.text('Deductions',20,120);pdf.text('Rs. '+Number(s.deductions).toFixed(2),150,120);pdf.line(20,130,190,130);
  pdf.setFontSize(13);pdf.text('Net Salary',20,144);pdf.text('Rs. '+Number(s.net_salary).toFixed(2),150,144);
  pdf.setFontSize(9);pdf.text('Generated on: '+new Date(s.issued_at).toLocaleString('en-IN'),20,166);
  pdf.save('PAL-VERIFY-Salary-'+s.salary_month+'-'+s.employee_role+'.pdf');
 }
 const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 return <section className="panel"><div className="panel-head"><div><h2><Wallet size={19}/> {isAdmin?'Monthly Salary Management':'My Salary Slips'}</h2><p className="muted">{isAdmin?'Set fixed monthly salary and generate employee slips.':'You can only view and download your own issued salary slips.'}</p></div><button className="secondary" onClick={load} disabled={busy}><RefreshCw size={16}/> Refresh</button></div>
 {message&&<p className={message.includes('updated')||message.includes('saved')?'success':'error'}>{message}</p>}
 {isAdmin&&<><div className="form-grid"><div><label>Salary Month</label><input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div></div><h3>Set Monthly Fixed Salary</h3><div className="table-wrap"><table><thead><tr><th>Employee</th><th>Role</th><th>Monthly Salary (₹)</th><th>Action</th></tr></thead><tbody>{people.map(p=><tr key={p.id}><td>{p.full_name||p.email}<small>{p.email}</small></td><td>{p.role}</td><td><input type="number" min="0" step="0.01" value={rates[p.id]??''} placeholder="Enter salary" onChange={e=>setRates(v=>({...v,[p.id]:e.target.value}))}/></td><td><button className="secondary" disabled={busy} onClick={()=>saveRate(p.id)}><Save size={15}/> Save</button></td></tr>)}</tbody></table>{!people.length&&<div className="empty">No Supervisor or Verifier accounts found.</div>}</div><button className="primary" disabled={busy||!month} onClick={issueSlips}>Generate Monthly Salary Slips</button></>}
 <h3>{isAdmin?'Issued Salary Slips':'My Salary Slips'}</h3><div className="table-wrap"><table><thead><tr>{isAdmin&&<th>Employee</th>}<th>Month</th><th>Role</th><th>Net Salary</th><th>PDF</th></tr></thead><tbody>{slips.map(s=><tr key={s.id}>{isAdmin&&<td>{s.employee_name}</td>}<td>{new Date(s.salary_month+'T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</td><td>{s.employee_role}</td><td>{money(s.net_salary)}</td><td><button className="secondary" onClick={()=>download(s)}><FileDown size={16}/> Download PDF</button></td></tr>)}</tbody></table>{!slips.length&&<div className="empty">No salary slips issued yet.</div>}</div></section>;
}
