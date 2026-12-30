import React,{useEffect,useState} from 'react';
import {jsPDF} from 'jspdf';
import {FileDown,RefreshCw,Save,Wallet,CalendarDays,UserRound,Building2,Download} from 'lucide-react';

export default function Salary({db,profile}){
 const [people,setPeople]=useState([]),[rates,setRates]=useState({}),[slips,setSlips]=useState([]),[month,setMonth]=useState(()=>new Date().toISOString().slice(0,7)),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const isAdmin=String(profile?.role||'').toLowerCase()==='admin';
 const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const monthLabel=value=>new Date(value+'T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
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
 async function download(s){
  try{
   const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
   const navy=[20,48,82],blue=[39,82,125],ink=[38,49,63],muted=[105,116,130],line=[218,225,233],pale=[246,248,251],gold=[194,151,69];
   const pageW=210;
   pdf.setFillColor(...navy);pdf.rect(0,0,pageW,43,'F');
   pdf.setFillColor(...gold);pdf.rect(0,43,pageW,1.5,'F');
   let logo=null;
   try{const response=await fetch(import.meta.env.BASE_URL+'pal-verify-user-logo.jpg');if(response.ok){const blob=await response.blob();logo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})}}catch(e){console.warn('Salary slip logo unavailable',e)}
   if(logo){try{pdf.addImage(logo,'JPEG',15,8,28,26,undefined,'FAST')}catch(e){console.warn('Salary logo could not be added',e)}}
   pdf.setTextColor(255,255,255);pdf.setFont('helvetica','bold');pdf.setFontSize(19);pdf.text('PAL VERIFY',51,19);
   pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.text('EMPLOYEE PAYROLL STATEMENT',51,27);
   pdf.setFontSize(8);pdf.setTextColor(220,231,242);pdf.text('OFFICIAL MONTHLY SALARY SLIP',51,34);
   pdf.setTextColor(...navy);pdf.setFont('helvetica','bold');pdf.setFontSize(17);pdf.text('SALARY SLIP',15,59);
   pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.setTextColor(...muted);pdf.text('Pay period',15,68);
   pdf.setFont('helvetica','bold');pdf.setFontSize(11);pdf.setTextColor(...ink);pdf.text(monthLabel(s.salary_month),15,75);
   pdf.setFillColor(...pale);pdf.roundedRect(137,53,58,25,3,3,'F');
   pdf.setFont('helvetica','bold');pdf.setFontSize(7);pdf.setTextColor(...muted);pdf.text('SLIP REFERENCE',143,62);
   pdf.setFontSize(9);pdf.setTextColor(...navy);pdf.text(String(s.id||'PAL-'+String(s.user_id||'').slice(0,8)).slice(0,24),143,70);
   pdf.setDrawColor(...line);pdf.line(15,86,195,86);
   pdf.setFont('helvetica','bold');pdf.setFontSize(10);pdf.setTextColor(...navy);pdf.text('EMPLOYEE INFORMATION',15,98);
   const employee=people.find(p=>p.id===s.user_id)||{};
   const info=[['Employee Name',s.employee_name||employee.full_name||'—'],['Employee ID',employee.employee_id||'—'],['Designation',String(s.employee_role||employee.role||'—').toUpperCase()],['Company','PAL VERIFY']];
   const positions=[[15,110],[108,110],[15,130],[108,130]];
   info.forEach(([label,value],i)=>{const [x,y]=positions[i];pdf.setFont('helvetica','normal');pdf.setFontSize(7);pdf.setTextColor(...muted);pdf.text(label.toUpperCase(),x,y);pdf.setFont('helvetica','bold');pdf.setFontSize(10);pdf.setTextColor(...ink);pdf.text(pdf.splitTextToSize(String(value),78).slice(0,2),x,y+7)});
   pdf.setFillColor(...navy);pdf.roundedRect(15,151,180,11,2,2,'F');
   pdf.setFont('helvetica','bold');pdf.setFontSize(9);pdf.setTextColor(255,255,255);pdf.text('SALARY BREAKDOWN',21,158);
   const rows=[['Monthly Fixed Salary',money(s.monthly_salary)],['Deductions',money(s.deductions)]];
   let y=175;
   rows.forEach(([label,value])=>{pdf.setFont('helvetica','normal');pdf.setFontSize(10);pdf.setTextColor(...ink);pdf.text(label,21,y);pdf.setFont('helvetica','bold');pdf.text(value,189,y,{align:'right'});pdf.setDrawColor(...line);pdf.line(21,y+5,189,y+5);y+=16});
   pdf.setFillColor(239,245,250);pdf.roundedRect(15,207,180,25,2,2,'F');
   pdf.setFont('helvetica','bold');pdf.setFontSize(11);pdf.setTextColor(...navy);pdf.text('NET SALARY PAYABLE',21,217);
   pdf.setFontSize(16);pdf.text(money(s.net_salary),189,224,{align:'right'});
   pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(...muted);
   const issued=s.issued_at?new Date(s.issued_at).toLocaleDateString('en-IN'):'—';
   pdf.text('Generated on: '+issued,15,249);
   pdf.text('This is a system-generated salary statement.',15,256);
   pdf.setDrawColor(...line);pdf.line(15,270,195,270);
   pdf.setFontSize(7);pdf.text('PAL VERIFY  |  Confidential Employee Document',105,278,{align:'center'});
   pdf.save('PAL-VERIFY-Salary-'+String(s.salary_month).slice(0,7)+'-'+String(s.employee_role||'employee')+'.pdf');
  }catch(error){console.error('Salary slip PDF failed:',error);setMessage('Could not download salary slip: '+(error?.message||String(error)))}
 }
 return <section className="salary-workspace">
  <section className="salary-hero"><div className="salary-hero-mark"><Wallet size={25}/></div><div className="salary-hero-copy"><span>PAL VERIFY · PAYROLL</span><h2>{isAdmin?'Monthly Salary Management':'My Salary Slips'}</h2><p>{isAdmin?'Manage employee monthly salary and issue professional salary statements.':'View your issued monthly salary statements and download PDF copies.'}</p></div><button className="secondary" onClick={load} disabled={busy}><RefreshCw size={16}/> Refresh</button></section>
  {message&&<div className={message.includes('saved')||message.includes('generated')?'salary-message success':'salary-message error'} role="status">{message}</div>}
  {isAdmin&&<section className="salary-panel"><div className="salary-section-heading"><div><span>PAYROLL SETTINGS</span><h3>Monthly Fixed Salary</h3><p>Set the fixed monthly amount for each Supervisor and Verifier.</p></div><div className="salary-heading-icon"><Wallet size={20}/></div></div><div className="salary-month-picker"><label htmlFor="salary-month"><CalendarDays size={16}/> Salary Month</label><input id="salary-month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div><div className="salary-employee-list">{people.map(p=><article className="salary-employee-row" key={p.id}><div className="salary-employee-avatar"><UserRound size={19}/></div><div className="salary-employee-info"><strong>{p.full_name||p.email}</strong><span>{p.employee_id||p.email}</span><small>{String(p.role||'').toUpperCase()}</small></div><div className="salary-rate-input"><label htmlFor={'rate-'+p.id}>Monthly salary</label><div><span>₹</span><input id={'rate-'+p.id} type="number" min="0" step="0.01" value={rates[p.id]??''} placeholder="Enter amount" onChange={e=>setRates(v=>({...v,[p.id]:e.target.value}))}/></div></div><button className="secondary" disabled={busy} onClick={()=>saveRate(p.id)}><Save size={15}/> Save</button></article>)}{!people.length&&<div className="empty">No Supervisor or Verifier accounts found.</div>}</div><button className="primary salary-generate-button" disabled={busy||!month} onClick={issueSlips}><FileDown size={17}/> Generate Monthly Salary Slips</button></section>}
  <section className="salary-panel"><div className="salary-section-heading"><div><span>{isAdmin?'ISSUED PAYROLL':'PAYROLL HISTORY'}</span><h3>{isAdmin?'Issued Salary Slips':'My Salary Slips'}</h3><p>{isAdmin?'Download the generated employee salary statements.':'Your monthly salary statements are listed below.'}</p></div><div className="salary-heading-icon"><Download size={20}/></div></div>
   {slips.length?<div className="salary-slip-list">{slips.map(s=><article className="salary-slip-row" key={s.id}><div className="salary-slip-icon"><FileDown size={20}/></div><div className="salary-slip-info">{isAdmin&&<strong>{s.employee_name||'Employee'}</strong>}<b>{monthLabel(s.salary_month)}</b><span>{String(s.employee_role||'Employee').toUpperCase()} · Salary statement</span></div><div className="salary-slip-amount"><small>NET PAY</small><strong>{money(s.net_salary)}</strong></div><button className="primary" onClick={()=>download(s)}><FileDown size={16}/> Download PDF</button></article>)}</div>:<div className="salary-empty"><Wallet size={28}/><strong>No salary slips issued yet</strong><span>Generated monthly salary slips will appear here.</span></div>}
  </section>
 </section>;
}
