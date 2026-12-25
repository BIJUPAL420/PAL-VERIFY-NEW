import React,{useEffect,useMemo,useState} from 'react';
import {jsPDF} from 'jspdf';

const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(value||0));
const monthLabel=value=>new Date(value+'T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
const verificationCount=c=>(Array.isArray(c.verification_types)&&c.verification_types.length?c.verification_types:[c.type].filter(Boolean)).length;

export default function Billing({db,profile}){
 const isAdmin=profile?.role==='admin';
 const [companies,setCompanies]=useState([]);
 const [invoices,setInvoices]=useState([]);
 const [completedCases,setCompletedCases]=useState([]);
 const [rate,setRate]=useState('0');
 const [month,setMonth]=useState(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')});
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const range=useMemo(()=>{const [y,m]=month.split('-').map(Number);const start=new Date(y,m-1,1);const end=new Date(y,m,1);return {start:start.toISOString(),end:end.toISOString(),date:y+'-'+String(m).padStart(2,'0')+'-01'}},[month]);

 async function load(){
  setError('');
  if(!isAdmin){
   const {data,error}=await db.from('company_invoices').select('*').eq('company_id',profile.id).order('billing_month',{ascending:false}).order('issued_at',{ascending:false});
   if(error)setError('Could not load your company bills: '+error.message);
   else setInvoices(data||[]);
   return;
  }
  const [p,i,s,c]=await Promise.all([
   db.from('profiles').select('id,full_name,email,company_name').eq('role','company').order('company_name'),
   db.from('company_invoices').select('*').order('billing_month',{ascending:false}).order('issued_at',{ascending:false}),
   db.from('billing_settings').select('per_case_rate').eq('id',1).maybeSingle(),
   db.from('cases').select('id,case_number,customer_name,created_by,status,created_at,completed_at,type,verification_types,field_reports(submitted_at)').eq('status','Completed')
  ]);
  if(p.error||i.error||s.error||c.error){setError([p.error,i.error,s.error,c.error].filter(Boolean).map(x=>x.message).join(' · '));return}
  const inMonth=(c.data||[]).filter(row=>{const reportDates=(row.field_reports||[]).map(r=>r.submitted_at).filter(Boolean).sort();const completedAt=row.completed_at||reportDates[reportDates.length-1]||row.created_at||null;if(!completedAt)return false;const stamp=new Date(completedAt).getTime();return stamp>=new Date(range.start).getTime()&&stamp<new Date(range.end).getTime()});setCompanies(p.data||[]);setInvoices(i.data||[]);setRate(String(s.data?.per_case_rate??0));setCompletedCases(inMonth);
 }
 useEffect(()=>{load()},[month,profile?.id,profile?.role]);

 async function saveRate(e){
  e.preventDefault();const value=Number(rate);
  if(!Number.isFinite(value)||value<0){setError('Enter a valid per-verification rate.');return}
  setBusy(true);setError('');setMessage('');
  const {error}=await db.from('billing_settings').upsert({id:1,per_case_rate:value,updated_at:new Date().toISOString()});
  if(error)setError('Could not save rate: '+error.message);else setMessage('Per-verification rate saved.');
  setBusy(false);
 }
 async function createInvoice(company){
  const rows=completedCases.filter(c=>c.created_by===company.id&&c.status==='Completed');
  const totalVerifications=rows.reduce((sum,c)=>sum+verificationCount(c),0);
  if(!totalVerifications){setError('No completed verification types found for '+(company.company_name||company.full_name||company.email)+' in '+monthLabel(range.date)+'.');return}
  const unitRate=Number(rate);
  if(!Number.isFinite(unitRate)||unitRate<0){setError('Set a valid per-verification rate first.');return}
  setBusy(true);setError('');setMessage('');
  const payload={company_id:company.id,company_name:company.company_name||company.full_name||company.email,billing_month:range.date,completed_case_count:rows.length,verification_count:totalVerifications,rate_per_case:unitRate,total_amount:Number((totalVerifications*unitRate).toFixed(2)),case_ids:rows.map(c=>c.id)};
  const {error}=await db.from('company_invoices').insert(payload);
  if(error)setError(error.code==='23505'?'An invoice already exists for this company and month.': 'Invoice creation failed: '+error.message);
  else{setMessage('Invoice created for '+payload.company_name+'.');await load()}
  setBusy(false);
 }
 async function setPaid(invoice,status){
  setBusy(true);setError('');setMessage('');
  const {error}=await db.from('company_invoices').update({payment_status:status,paid_at:status==='Paid'?new Date().toISOString():null}).eq('id',invoice.id);
  if(error)setError('Payment status update failed: '+error.message);else{setMessage('Invoice marked '+status+'.');await load()}
  setBusy(false);
 }
 function downloadInvoice(invoice){
  const pdf=new jsPDF();const date=invoice.billing_month;
  pdf.setFontSize(20);pdf.text('PAL VERIFY',15,18);
  pdf.setFontSize(14);pdf.text('MONTHLY COMPANY INVOICE',15,29);
  pdf.setFontSize(10);pdf.text('Invoice ID: '+invoice.id,15,40);
  pdf.text('Company: '+invoice.company_name,15,48);
  pdf.text('Billing month: '+monthLabel(date),15,56);
  pdf.text('Issued: '+new Date(invoice.issued_at).toLocaleString('en-IN'),15,64);
  pdf.line(15,72,195,72);
  pdf.setFontSize(11);pdf.text('Completed Cases',15,84);pdf.text(String(invoice.completed_case_count||0),150,84);
  pdf.text('Verification Count',15,94);pdf.text(String(invoice.verification_count??invoice.completed_case_count??0),150,94);
  pdf.text('Rate per verification',15,104);pdf.text(money(invoice.rate_per_case),150,104);
  pdf.line(15,111,195,111);
  pdf.setFontSize(14);pdf.text('Total amount',15,123);pdf.text(money(invoice.total_amount),150,123);
  pdf.setFontSize(10);pdf.text('Payment status: '+invoice.payment_status,15,136);
  pdf.text('Each selected verification type submitted by the Verifier is counted as one charge.',15,150,{maxWidth:175});
  pdf.save('PAL-VERIFY-Invoice-'+invoice.company_name.replace(/[^a-z0-9]+/gi,'-')+'-'+date+'.pdf');
 }
 const currentInvoices=invoices.filter(i=>i.billing_month===range.date);
 return <section className="panel">
  <div className="panel-head"><div><h2>{isAdmin?'Monthly Company Billing':'My Company Bills'}</h2><p className="muted">{isAdmin?'Generate monthly invoices for each Company.':'Download the monthly bills issued by Admin for your Company.'}</p></div><button className="secondary" onClick={load} disabled={busy}>Refresh</button></div>
  {error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success" role="status">{message}</p>}
  {isAdmin&&<>
   <form onSubmit={saveRate} className="form-grid" style={{marginBottom:22}}>
    <div><label>Per-verification rate (INR)</label><input type="number" min="0" step="0.01" required value={rate} onChange={e=>setRate(e.target.value)}/></div>
    <div style={{display:'flex',alignItems:'end'}}><button className="primary" disabled={busy}>{busy?'Saving...':'Save Rate'}</button></div>
   </form>
   <div className="panel-head"><div><h3>Generate invoices</h3><p className="muted">Each selected Verification Type counts as one charge after the Verifier submits the case.</p></div><input aria-label="Billing month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div>
   <div className="table-wrap"><table><thead><tr><th>Company</th><th>Completed Cases</th><th>Verification Count</th><th>Rate</th><th>Amount</th><th>Action</th></tr></thead><tbody>
    {companies.map(company=>{const rows=completedCases.filter(c=>c.created_by===company.id&&c.status==='Completed');const count=rows.reduce((sum,c)=>sum+verificationCount(c),0);const existing=currentInvoices.find(i=>i.company_id===company.id);return <tr key={company.id}><td>{company.company_name||company.full_name||company.email}</td><td>{rows.length}</td><td>{count}</td><td>{money(rate)}</td><td>{money(count*Number(rate||0))}</td><td>{existing?<span className="muted">Invoice issued</span>:<button type="button" className="primary" disabled={busy||!count} onClick={()=>createInvoice(company)}>Generate Invoice</button>}</td></tr>})}
   </tbody></table>{!companies.length&&<div className="empty">No Company accounts found.</div>}</div>
  </>}
  {!isAdmin&&<div className="panel-head"><div><h3>Issued bills</h3><p className="muted">Only bills belonging to your signed-in Company account are shown.</p></div><input aria-label="Billing month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div>}
  <h3 style={{marginTop:24}}>{isAdmin?'Invoice history':'My Monthly Bills'}</h3>
  <div className="table-wrap"><table><thead><tr><th>Company</th><th>Month</th><th>Completed Cases</th><th>Verification Count</th><th>Rate</th><th>Total</th><th>Payment</th><th>Actions</th></tr></thead><tbody>
   {(isAdmin?invoices:invoices.filter(i=>i.billing_month===range.date)).map(invoice=><tr key={invoice.id}><td>{invoice.company_name}</td><td>{monthLabel(invoice.billing_month)}</td><td>{invoice.completed_case_count||0}</td><td>{invoice.verification_count??invoice.completed_case_count??0}</td><td>{money(invoice.rate_per_case)}</td><td>{money(invoice.total_amount)}</td><td><span className={'status '+invoice.payment_status.toLowerCase()}>{invoice.payment_status}</span></td><td><div className="table-actions"><button type="button" className="secondary" onClick={()=>downloadInvoice(invoice)}>Download PDF</button>{isAdmin&&<button type="button" disabled={busy} onClick={()=>setPaid(invoice,invoice.payment_status==='Paid'?'Unpaid':'Paid')}>{invoice.payment_status==='Paid'?'Mark Unpaid':'Mark Paid'}</button>}</div></td></tr>)}
  </tbody></table>{!invoices.length&&<div className="empty">No invoices have been issued yet.</div>}</div>
 </section>;
}
