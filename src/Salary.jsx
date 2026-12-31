import React,{useEffect,useState} from 'react';
import {jsPDF} from 'jspdf';
import {FileDown,RefreshCw,Save,Wallet,CalendarDays,UserRound,Download,ChevronDown,ChevronUp} from 'lucide-react';

export default function Salary({db,profile}){
 const [people,setPeople]=useState([]),[rates,setRates]=useState({}),[slips,setSlips]=useState([]),[month,setMonth]=useState(()=>new Date().toISOString().slice(0,7)),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[expanded,setExpanded]=useState({});
 const isAdmin=String(profile?.role||'').toLowerCase()==='admin';
 const money=n=>'INR '+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const earningFields=[['basic','Basic Salary'],['hra','HRA'],['da','DA'],['conveyance','Conveyance'],['medical','Medical Allowance'],['other','Other Allowances']];
 const deductionFields=[['pf','PF'],['esi','ESI'],['pt','Professional Tax'],['tds','TDS'],['otherDeduction','Other Deductions']];
 const blank={basic:'',hra:'',da:'',conveyance:'',medical:'',other:'',pf:'',esi:'',pt:'',tds:'',otherDeduction:'',paid_days:'',working_days:'',payment_date:'',payment_mode:'Bank Transfer',bank_details:'',uan_number:'',esi_number:'',remarks:''};
 const total=(p,fields)=>fields.reduce((n,[k])=>n+Math.max(0,Number(p?.[k])||0),0);
 const monthLabel=value=>new Date(value+'T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
 async function load(){
  setBusy(true);setMessage('');
  const [s,p,r]=await Promise.all([
   db.from('salary_slips').select('*').order('salary_month',{ascending:false}),
   isAdmin?db.from('profiles').select('id,full_name,email,role,employee_id,designation,phone,address,company_name').in('role',['supervisor','verifier']).order('full_name'):Promise.resolve({data:[],error:null}),
   isAdmin?db.from('employee_salary').select('*'):Promise.resolve({data:[],error:null})
  ]);
  if(s.error)setMessage(s.error.message);else setSlips(s.data||[]);
  if(p.error)setMessage(p.error.message);else setPeople(p.data||[]);
  if(r.error)setMessage(r.error.message);else setRates(Object.fromEntries((r.data||[]).map(x=>[x.user_id,{...blank,...(x.payroll_components||{}),basic:x.payroll_components?.basic??String(x.monthly_salary??'')}])));
  setBusy(false);
 }
 useEffect(()=>{load()},[]);
 function changePay(id,key,value){setRates(v=>({...v,[id]:{...blank,...v[id],[key]:value}}))}
 async function saveRate(id){
  const p={...blank,...rates[id]},gross=total(p,earningFields);
  if(gross<=0){setMessage('Enter Basic Salary or another earning amount.');return}
  setBusy(true);const{error}=await db.from('employee_salary').upsert({user_id:id,monthly_salary:gross,payroll_components:p,updated_at:new Date().toISOString()},{onConflict:'user_id'});
  setMessage(error?error.message:'Payroll details saved successfully.');setBusy(false);
 }
 async function issueSlips(){
  const monthDate=month+'-01';setBusy(true);setMessage('');
  const payload=people.filter(person=>total(rates[person.id]||{},earningFields)>0).map(person=>{
   const p={...blank,...rates[person.id]},gross=total(p,earningFields),ded=total(p,deductionFields);
   return {user_id:person.id,employee_name:person.full_name||person.email,employee_role:person.designation||person.role,salary_month:monthDate,monthly_salary:gross,deductions:ded,net_salary:Math.max(0,gross-ded),payroll_details:{...p,employee:{employee_id:person.employee_id||'',designation:person.designation||person.role,phone:person.phone||'',address:person.address||'',company_name:person.company_name||'PAL VERIFY'}},payment_date:p.payment_date||null,payment_mode:p.payment_mode,bank_details:p.bank_details,uan_number:p.uan_number,esi_number:p.esi_number,paid_days:Number(p.paid_days)||0,total_working_days:Number(p.working_days)||0,remarks:p.remarks};
  });
  if(!payload.length){setMessage('Enter salary details before generating payslips.');setBusy(false);return}
  const{error}=await db.from('salary_slips').upsert(payload,{onConflict:'user_id,salary_month'});
  setMessage(error?'Salary slip could not be generated: '+error.message:'Professional salary slips generated successfully.');await load();
 }
 async function download(slip){
  try{
   const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'}),d=slip.payroll_details||{},emp=d.employee||people.find(p=>p.id===slip.user_id)||{};
   const navy=[20,48,82],ink=[38,49,63],muted=[105,116,130],line=[218,225,233],pale=[246,248,251],gold=[194,151,69],green=[28,112,82];
   let logo=null;try{const response=await fetch(import.meta.env.BASE_URL+'pal-verify-user-logo.jpg');if(response.ok){const blob=await response.blob();logo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})}}catch(e){}
   pdf.setFillColor(...navy);pdf.rect(0,0,210,40,'F');pdf.setFillColor(...gold);pdf.rect(0,40,210,1.4,'F');if(logo)try{pdf.addImage(logo,'JPEG',14,6,27,27,undefined,'FAST')}catch(e){}
   pdf.setTextColor(255,255,255);pdf.setFont('helvetica','bold');pdf.setFontSize(19);pdf.text('PAL VERIFY',48,18);pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.text('EMPLOYEE PAYROLL STATEMENT',48,26);pdf.setFontSize(7);pdf.text('CONFIDENTIAL  |  OFFICIAL MONTHLY PAY SLIP',48,33);
   pdf.setTextColor(...navy);pdf.setFont('helvetica','bold');pdf.setFontSize(16);pdf.text('SALARY SLIP',14,55);pdf.setFontSize(9);pdf.setTextColor(...muted);pdf.text('PAY PERIOD',14,63);pdf.setFontSize(11);pdf.setTextColor(...ink);pdf.text(monthLabel(slip.salary_month),14,70);
   pdf.setFillColor(...pale);pdf.roundedRect(145,49,51,25,2,2,'F');pdf.setFontSize(6.5);pdf.setTextColor(...muted);pdf.text('SLIP REFERENCE',150,57);pdf.setFontSize(8);pdf.setTextColor(...navy);pdf.text(String(slip.id||'PAL PAYROLL').slice(0,22),150,65);
   pdf.setDrawColor(...line);pdf.line(14,79,196,79);pdf.setFont('helvetica','bold');pdf.setFontSize(9);pdf.setTextColor(...navy);pdf.text('EMPLOYEE DETAILS',14,89);
   const info=[['EMPLOYEE NAME',slip.employee_name||'—'],['EMPLOYEE ID',emp.employee_id||'—'],['DESIGNATION',String(emp.designation||slip.employee_role||'—').toUpperCase()],['PHONE',emp.phone||'—'],['ADDRESS',emp.address||'—'],['COMPANY',emp.company_name||'PAL VERIFY']];
   info.forEach(([label,value],i)=>{const x=14+(i%2)*94,y=98+Math.floor(i/2)*14;pdf.setFont('helvetica','normal');pdf.setFontSize(6);pdf.setTextColor(...muted);pdf.text(label,x,y);pdf.setFont('helvetica','bold');pdf.setFontSize(8);pdf.setTextColor(...ink);pdf.text(pdf.splitTextToSize(String(value),86).slice(0,2),x,y+5)});
   let y=145;const drawSection=(title,fields)=>{pdf.setFillColor(...navy);pdf.roundedRect(14,y,182,9,1.5,1.5,'F');pdf.setFont('helvetica','bold');pdf.setFontSize(8);pdf.setTextColor(255,255,255);pdf.text(title,20,y+6);pdf.text('AMOUNT',190,y+6,{align:'right'});y+=16;fields.forEach(([key,label])=>{const value=Number(d[key])||0;if(value<=0)return;pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(...ink);pdf.text(label,20,y);pdf.setFont('helvetica','bold');pdf.text(money(value),190,y,{align:'right'});pdf.setDrawColor(...line);pdf.line(20,y+3,190,y+3);y+=8})};
   drawSection('EARNINGS',[['basic','Basic Salary'],['hra','House Rent Allowance'],['da','Dearness Allowance'],['conveyance','Conveyance'],['medical','Medical Allowance'],['other','Other Allowances']]);
   y+=3;drawSection('DEDUCTIONS',[['pf','Provident Fund (PF)'],['esi','ESI'],['pt','Professional Tax'],['tds','TDS'],['otherDeduction','Other Deductions']]);
   y=Math.min(y+5,245);pdf.setFillColor(238,245,250);pdf.roundedRect(14,y,182,20,2,2,'F');pdf.setFont('helvetica','bold');pdf.setFontSize(9);pdf.setTextColor(...navy);pdf.text('GROSS EARNINGS',20,y+7);pdf.text(money(slip.monthly_salary),190,y+7,{align:'right'});pdf.setTextColor(...green);pdf.text('NET SALARY PAYABLE',20,y+15);pdf.setFontSize(12);pdf.text(money(slip.net_salary),190,y+15,{align:'right'});
   const metaY=Math.min(y+28,270);pdf.setFont('helvetica','normal');pdf.setFontSize(7);pdf.setTextColor(...muted);pdf.text('Paid days: '+(slip.paid_days||'—')+' / '+(slip.total_working_days||'—'),14,metaY);pdf.text('Payment mode: '+(slip.payment_mode||'—'),75,metaY);pdf.text('Payment date: '+(slip.payment_date||'—'),145,metaY);
   if(slip.uan_number||slip.esi_number)pdf.text('UAN: '+(slip.uan_number||'—')+'   ESI No: '+(slip.esi_number||'—'),14,metaY+7);
   if(slip.bank_details)pdf.text('Bank details: '+String(slip.bank_details).slice(0,90),14,metaY+14);
   if(slip.remarks)pdf.text('Remarks: '+String(slip.remarks).slice(0,90),14,metaY+21);
   pdf.setDrawColor(...line);pdf.line(14,280,196,280);pdf.setFontSize(7);pdf.text('Employee Signature',25,287);pdf.text('Authorized Signatory',165,287,{align:'center'});pdf.text('PAL VERIFY  |  Confidential payroll document',105,293,{align:'center'});
   pdf.save('PAL-VERIFY-Payslip-'+String(slip.salary_month).slice(0,7)+'.pdf');
  }catch(error){console.error(error);setMessage('Could not download salary slip: '+(error?.message||String(error)))}
 }
 return <section className="salary-workspace">
  <section className="salary-hero"><div className="salary-hero-mark" style={{width:58,height:58,background:"transparent",border:"0",borderRadius:0,boxShadow:"none"}}><img src={import.meta.env.BASE_URL+'pal-verify-user-logo.jpg'} alt="PAL VERIFY logo" style={{width:58,height:58,objectFit:"contain",display:"block"}}/></div><div className="salary-hero-copy"><span>PAL VERIFY · PAYROLL</span><h2>{isAdmin?'Monthly Salary Management':'My Salary Slips'}</h2><p>{isAdmin?'Manage employee monthly salary and issue professional salary statements.':'View your issued monthly salary statements and download PDF copies.'}</p></div><button className="secondary" onClick={load} disabled={busy}><RefreshCw size={16}/> Refresh</button></section>
  {message&&<div className={message.includes('saved')||message.includes('generated')?'salary-message success':'salary-message error'} role="status">{message}</div>}
  {isAdmin&&<section className="salary-panel"><div className="salary-section-heading"><div><span>PAYROLL CONFIGURATION</span><h3>Employee Salary & Deductions</h3><p>Enter earnings, deductions and payment details separately for each employee.</p></div><div className="salary-heading-icon"><Wallet size={20}/></div></div>
   <div className="salary-month-picker"><label htmlFor="salary-month"><CalendarDays size={16}/> Salary Month</label><input id="salary-month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div>
   <div className="salary-employee-list">{people.map(person=>{const p={...blank,...rates[person.id]},gross=total(p,earningFields),ded=total(p,deductionFields),net=gross-ded,open=!!expanded[person.id];const style={width:'100%',padding:'9px 10px',border:'1px solid #d8e0e9',borderRadius:7,fontSize:13,background:'#fff',color:'#26313f'};const label={display:'block',fontSize:11,fontWeight:700,color:'#667487',marginBottom:5};return <article key={person.id} style={{padding:14,marginBottom:12,border:'1px solid #dfe5ec',borderRadius:12,background:'#fff'}}>
    <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}><div className="salary-employee-avatar"><UserRound size={19}/></div><div className="salary-employee-info" style={{flex:1,minWidth:130}}><strong>{person.full_name||person.email}</strong><span>{person.employee_id||person.email}</span><small>{String(person.role||'').toUpperCase()}</small></div><strong style={{color:'#173b60'}}>{money(Math.max(0,net))}</strong><button type="button" className="secondary" onClick={()=>setExpanded(v=>({...v,[person.id]:!v[person.id]}))}>{open?'Close':'Edit Payroll'} {open?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</button></div>
    {open&&<div style={{marginTop:15}}><h4 style={{fontSize:13,color:'#173b60'}}>Earnings</h4><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:10}}>{earningFields.map(([key,name])=><label key={key} style={label}>{name}<input style={style} type="number" min="0" step="0.01" value={p[key]} onChange={e=>changePay(person.id,key,e.target.value)} placeholder="0.00"/></label>)}</div>
     <h4 style={{fontSize:13,color:'#173b60',marginTop:17}}>Deductions</h4><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:10}}>{deductionFields.map(([key,name])=><label key={key} style={label}>{name}<input style={style} type="number" min="0" step="0.01" value={p[key]} onChange={e=>changePay(person.id,key,e.target.value)} placeholder="0.00"/></label>)}</div>
     <h4 style={{fontSize:13,color:'#173b60',marginTop:17}}>Payment & Employee Details</h4><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:10}}>{[['paid_days','Paid Days','number'],['working_days','Working Days','number'],['payment_date','Payment Date','date'],['payment_mode','Payment Mode','text'],['bank_details','Bank Details','text'],['uan_number','UAN Number','text'],['esi_number','ESI Number','text'],['remarks','Remarks','text']].map(([key,name,type])=><label key={key} style={label}>{name}<input style={style} type={type} value={p[key]} onChange={e=>changePay(person.id,key,e.target.value)} placeholder={name}/></label>)}</div>
     <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap',paddingTop:14,marginTop:14,borderTop:'1px solid #e3e8ef',fontSize:13}}><span>Gross: <b>{money(gross)}</b></span><span>Deduction: <b>{money(ded)}</b></span><span>Net Pay: <b>{money(Math.max(0,net))}</b></span><button type="button" className="secondary" disabled={busy} onClick={()=>saveRate(person.id)}><Save size={15}/> Save Payroll</button></div>
    </div>}</article>})}{!people.length&&<div className="empty">No Supervisor or Verifier accounts found.</div>}</div>
   <button className="primary salary-generate-button" disabled={busy||!month} onClick={issueSlips}><FileDown size={17}/> Generate Monthly Salary Slips</button></section>}
  <section className="salary-panel"><div className="salary-section-heading"><div><span>{isAdmin?'ISSUED PAYROLL':'PAYROLL HISTORY'}</span><h3>{isAdmin?'Issued Salary Slips':'My Salary Slips'}</h3><p>{isAdmin?'Download the generated employee salary statements.':'Your monthly salary statements are listed below.'}</p></div><div className="salary-heading-icon"><Download size={20}/></div></div>
   {slips.length?<div className="salary-slip-list">{slips.map(s=><article className="salary-slip-row" key={s.id}><div className="salary-slip-icon"><FileDown size={20}/></div><div className="salary-slip-info">{isAdmin&&<strong>{s.employee_name||'Employee'}</strong>}<b>{monthLabel(s.salary_month)}</b><span>{String(s.employee_role||'Employee').toUpperCase()} · Salary statement</span></div><div className="salary-slip-amount"><small>NET PAY</small><strong>{money(s.net_salary)}</strong></div><button className="primary" onClick={()=>download(s)}><FileDown size={16}/> Download PDF</button></article>)}</div>:<div className="salary-empty"><Wallet size={28}/><strong>No salary slips issued yet</strong><span>Generated monthly salary slips will appear here.</span></div>}
  </section>
 </section>;
}
