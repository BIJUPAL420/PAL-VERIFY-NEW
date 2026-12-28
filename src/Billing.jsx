import React,{useEffect,useMemo,useState} from 'react';
import {jsPDF} from 'jspdf';

const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(value||0));
const monthLabel=value=>new Date(value+'T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
const dateTimeLabel=value=>value?new Date(value).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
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
 const [selectedCaseIds,setSelectedCaseIds]=useState([]);
 const [caseCompanyOverrides,setCaseCompanyOverrides]=useState({});
 const range=useMemo(()=>{const [y,m]=month.split('-').map(Number);const start=new Date(y,m-1,1);const end=new Date(y,m,1);return {start:start.toISOString(),end:end.toISOString(),date:y+'-'+String(m).padStart(2,'0')+'-01'}},[month]);
 const normalizeCompanyName=value=>String(value||'').trim().replace(/\s+/g,' ').toLowerCase();
 const ownerForCase=c=>{
  const override=companies.find(x=>x.id===caseCompanyOverrides[c.id]);
  if(override)return override;
  const byCreator=companies.find(x=>x.id===c.created_by);
  if(byCreator)return byCreator;
  const caseNames=[c.organization_name,c.product_name,c.company_name].map(normalizeCompanyName).filter(Boolean);
  return companies.find(x=>[x.company_name,x.full_name,x.email].map(normalizeCompanyName).filter(Boolean).some(name=>caseNames.includes(name)))||null;
 };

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
   db.from('cases').select('id,case_number,customer_name,created_by,organization_name,product_name,status,created_at,completed_at,type,verification_types,field_reports(submitted_at)').eq('status','Completed')
  ]);
  if(p.error||i.error||s.error||c.error){setError([p.error,i.error,s.error,c.error].filter(Boolean).map(x=>x.message).join(' · '));return}
  const inMonth=(c.data||[]).filter(row=>{const reportDates=(row.field_reports||[]).map(r=>r.submitted_at).filter(Boolean).sort();const completedAt=row.completed_at||reportDates[reportDates.length-1]||row.created_at||null;if(!completedAt)return false;const stamp=new Date(completedAt).getTime();return stamp>=new Date(range.start).getTime()&&stamp<new Date(range.end).getTime()});setCompanies(p.data||[]);setInvoices(i.data||[]);setRate(String(s.data?.per_case_rate??0));setCompletedCases(inMonth);
 }
 useEffect(()=>{setSelectedCaseIds([]);load()},[month,profile?.id,profile?.role]);

 async function saveRate(e){
  e.preventDefault();const value=Number(rate);
  if(!Number.isFinite(value)||value<0){setError('Enter a valid per-verification rate.');return}
  setBusy(true);setError('');setMessage('');
  const {error}=await db.from('billing_settings').upsert({id:1,per_case_rate:value,updated_at:new Date().toISOString()});
  if(error)setError('Could not save rate: '+error.message);else setMessage('Per-verification rate saved.');
  setBusy(false);
 }
 async function createInvoice(company){
  const rows=completedCases.filter(c=>c.status==='Completed'&&ownerForCase(c)?.id===company.id&&!billedCaseIds.has(c.id));
  const totalVerifications=rows.reduce((sum,c)=>sum+verificationCount(c),0);
  if(!totalVerifications){setError('No completed verification types found for '+(company.company_name||company.full_name||company.email)+' in '+monthLabel(range.date)+'.');return}
  const unitRate=Number(rate);
  if(!Number.isFinite(unitRate)||unitRate<0){setError('Set a valid per-verification rate first.');return}
  setBusy(true);setError('');setMessage('');
  const existing=currentInvoices.find(i=>i.company_id===company.id);
  const oldCaseIds=Array.isArray(existing?.case_ids)?existing.case_ids:[];
  const oldVerificationCount=Number(existing?.verification_count??existing?.completed_case_count??0);
  const oldCaseCount=Number(existing?.completed_case_count||0);
  const oldAmount=Number(existing?.total_amount||0);
  const combinedVerificationCount=oldVerificationCount+totalVerifications;
  const combinedAmount=Number((oldAmount+totalVerifications*unitRate).toFixed(2));
  const payload={company_id:company.id,company_name:company.company_name||company.full_name||company.email,billing_month:range.date,completed_case_count:oldCaseCount+rows.length,verification_count:combinedVerificationCount,rate_per_case:combinedVerificationCount?Number((combinedAmount/combinedVerificationCount).toFixed(2)):unitRate,total_amount:combinedAmount,case_ids:[...new Set([...oldCaseIds,...rows.map(c=>c.id)])]};
  const {error}=await db.from('company_invoices').upsert(payload,{onConflict:'company_id,billing_month'});
  if(error)setError('Invoice generation failed: '+error.message);
  else{setMessage('Bill generated/updated for '+payload.company_name+'.');await load()}
  setBusy(false);
 }
 async function createSelectedInvoice(){
  const rows=completedCases.filter(c=>selectedCaseIds.includes(c.id)&&!billedCaseIds.has(c.id));
  if(!rows.length){setError('Select at least one completed case.');return}
    const companyIds=[...new Set(rows.map(c=>ownerForCase(c)?.id).filter(Boolean))];
  if(companyIds.length!==1||rows.some(c=>!ownerForCase(c))){setError('Select cases from one Company only.');return}
  const company=companies.find(c=>c.id===companyIds[0]);
  if(!company){setError('Could not identify the selected Company.');return}
  if(rows.length!==selectedCaseIds.length){setError('Some selected cases have already been billed. Please select only unbilled cases.');return}
  const totalVerifications=rows.reduce((sum,c)=>sum+verificationCount(c),0);const unitRate=Number(rate);
  if(!totalVerifications){setError('The selected cases have no verification types.');return}
  if(!Number.isFinite(unitRate)||unitRate<0){setError('Set a valid per-verification rate first.');return}
  setBusy(true);setError('');setMessage('');
  const existing=currentInvoices.find(i=>i.company_id===company.id);
  const oldCaseIds=Array.isArray(existing?.case_ids)?existing.case_ids:[];
  const oldVerificationCount=Number(existing?.verification_count??existing?.completed_case_count??0);
  const oldCaseCount=Number(existing?.completed_case_count||0);
  const oldAmount=Number(existing?.total_amount||0);
  const combinedVerificationCount=oldVerificationCount+totalVerifications;
  const combinedAmount=Number((oldAmount+totalVerifications*unitRate).toFixed(2));
  const payload={company_id:company.id,company_name:company.company_name||company.full_name||company.email,billing_month:range.date,completed_case_count:oldCaseCount+rows.length,verification_count:combinedVerificationCount,rate_per_case:combinedVerificationCount?Number((combinedAmount/combinedVerificationCount).toFixed(2)):unitRate,total_amount:combinedAmount,case_ids:[...new Set([...oldCaseIds,...rows.map(c=>c.id)])]};
  const {error}=await db.from('company_invoices').upsert(payload,{onConflict:'company_id,billing_month'});
  if(error)setError('Bill generation failed: '+error.message);
  else{setMessage('Bill generated/updated for '+payload.company_name+' with '+rows.length+' selected cases.');setSelectedCaseIds([]);await load()}
  setBusy(false);
 }
 async function setPaid(invoice,status){
  setBusy(true);setError('');setMessage('');
  const {error}=await db.from('company_invoices').update({payment_status:status,paid_at:status==='Paid'?new Date().toISOString():null}).eq('id',invoice.id);
  if(error)setError('Payment status update failed: '+error.message);else{setMessage('Invoice marked '+status+'.');await load()}
  setBusy(false);
 }
 function downloadInvoice(invoice){
  const pdf=new jsPDF();
  const date=invoice.billing_month;
  const pageW=210;
  const navy=[18,38,70], blue=[27,91,150], pale=[239,245,251], ink=[37,48,63], muted=[105,117,132], green=[24,132,91];
  const completed=Number(invoice.completed_case_count||0);
  const verifications=Number(invoice.verification_count??invoice.completed_case_count??0);
  const rateValue=Number(invoice.rate_per_case||0);
  const total=Number(invoice.total_amount||0);
  const issued=invoice.issued_at?new Date(invoice.issued_at).toLocaleString('en-IN'):'—';
  // Premium navy header with a clean invoice identity block.
  pdf.setFillColor(...navy);pdf.rect(0,0,pageW,54,'F');
  pdf.setFillColor(...blue);pdf.rect(0,49,pageW,5,'F');
  pdf.setTextColor(255,255,255);pdf.setFont('helvetica','bold');pdf.setFontSize(23);pdf.text('PAL VERIFY',15,22);
  pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.text('FIELD VERIFICATION SERVICES',15,30);
  pdf.setFont('helvetica','bold');pdf.setFontSize(16);pdf.text('TAX / SERVICE INVOICE',195,22,{align:'right'});
  pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.text('MONTHLY BILLING STATEMENT',195,30,{align:'right'});
  // Invoice and customer details.
  pdf.setTextColor(...ink);pdf.setFont('helvetica','bold');pdf.setFontSize(10);pdf.text('BILL TO',15,68);
  pdf.setFont('helvetica','bold');pdf.setFontSize(15);pdf.text(String(invoice.company_name||'Company'),15,78,{maxWidth:105});
  pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.setTextColor(...muted);
  pdf.text('Billing period',130,67);pdf.text(monthLabel(date),195,74,{align:'right'});
  pdf.text('Invoice No.',130,84);pdf.setTextColor(...ink);pdf.setFontSize(10);pdf.setFont('helvetica','bold');pdf.text(String(invoice.invoice_number??'—'),195,90,{align:'right'});
  pdf.setTextColor(...muted);pdf.setFontSize(9);pdf.text('Issue date',130,101);
  pdf.setTextColor(...ink);pdf.text(issued,195,107,{align:'right'});
  pdf.setDrawColor(220,228,237);pdf.line(15,116,195,116);
  // Two clear activity metrics.
  pdf.setFillColor(...pale);pdf.roundedRect(15,126,86,30,3,3,'F');
  pdf.setFillColor(246,249,252);pdf.roundedRect(109,126,86,30,3,3,'F');
  pdf.setTextColor(...muted);pdf.setFont('helvetica','bold');pdf.setFontSize(8);
  pdf.text('COMPLETED CASES',22,136);pdf.text('VERIFICATION COUNT',116,136);
  pdf.setTextColor(...navy);pdf.setFontSize(19);pdf.text(String(completed),22,149);pdf.text(String(verifications),116,149);
  // Itemized billing row.
  pdf.setFillColor(...navy);pdf.roundedRect(15,169,180,12,2,2,'F');
  pdf.setTextColor(255,255,255);pdf.setFont('helvetica','bold');pdf.setFontSize(8);
  pdf.text('DESCRIPTION',21,177);pdf.text('QTY',127,177,{align:'right'});pdf.text('RATE',158,177,{align:'right'});pdf.text('AMOUNT',189,177,{align:'right'});
  pdf.setFillColor(250,252,254);pdf.rect(15,181,180,20,'F');
  pdf.setTextColor(...ink);pdf.setFont('helvetica','normal');pdf.setFontSize(9);
  pdf.text('Verification service charges',21,193);pdf.text(String(verifications),127,193,{align:'right'});
  pdf.text(money(rateValue),158,193,{align:'right'});pdf.text(money(total),189,193,{align:'right'});
  pdf.setDrawColor(220,228,237);pdf.line(15,202,195,202);
  // Amount due panel.
  pdf.setFillColor(...pale);pdf.roundedRect(112,213,83,34,3,3,'F');
  pdf.setTextColor(...muted);pdf.setFont('helvetica','bold');pdf.setFontSize(8);pdf.text('TOTAL AMOUNT',119,224);
  pdf.setTextColor(...navy);pdf.setFontSize(17);pdf.text(money(total),188,240,{align:'right'});
  // Payment status stamp.
  const paid=String(invoice.payment_status||'Unpaid').toLowerCase()==='paid';
  pdf.setDrawColor(...(paid?green:[190,115,32]));pdf.setTextColor(...(paid?green:[170,101,24]));
  pdf.roundedRect(15,218,78,17,3,3,'S');pdf.setFont('helvetica','bold');pdf.setFontSize(10);
  pdf.text(paid?'PAID':'PAYMENT DUE',54,229,{align:'center'});
  pdf.setTextColor(...muted);pdf.setFont('helvetica','normal');pdf.setFontSize(8);
  pdf.text('Billing basis: each selected verification type is charged separately.',15,263,{maxWidth:180});
  pdf.text('Please contact PAL VERIFY for any billing clarification.',15,270,{maxWidth:180});
  pdf.setDrawColor(220,228,237);pdf.line(15,282,195,282);
  pdf.setTextColor(...muted);pdf.setFontSize(8);pdf.text('Thank you for working with PAL VERIFY.',15,290);
  pdf.setFont('helvetica','bold');pdf.text('PAL VERIFY  |  MONTHLY BILLING',195,290,{align:'right'});
  pdf.save('PAL-VERIFY-Invoice-'+String(invoice.company_name||'Company').replace(/[^a-z0-9]+/gi,'-')+'-'+date+'.pdf');
 }
 const currentInvoices=invoices.filter(i=>i.billing_month===range.date);
 const billedCaseIds=new Set(invoices.flatMap(i=>Array.isArray(i.case_ids)?i.case_ids:[]));
 return <section className="panel billing-dashboard">
  <div className="panel-head billing-heading"><div><span className="billing-eyebrow">PAL VERIFY · FINANCE</span><h2>{isAdmin?'Monthly Company Billing':'My Company Bills'}</h2><p className="muted">{isAdmin?'Manage company invoices, verification charges and monthly payments.':'View and download the monthly bills issued for your Company.'}</p></div><button className="secondary billing-refresh" onClick={load} disabled={busy}>↻ Refresh</button></div>
  {error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success" role="status">{message}</p>}
  <div className="billing-kpis">{isAdmin?<><article><span>Completed Cases</span><strong>{completedCases.length}</strong><small>Selected billing month</small></article><article><span>Verification Count</span><strong>{completedCases.reduce((n,c)=>n+verificationCount(c),0)}</strong><small>Chargeable verifications</small></article><article><span>Invoices This Month</span><strong>{currentInvoices.length}</strong><small>Companies billed</small></article><article><span>Monthly Bill Total</span><strong>{money(currentInvoices.reduce((n,i)=>n+Number(i.total_amount||0),0))}</strong><small>{monthLabel(range.date)} · All Companies</small></article></>:<><article><span>Total Bills</span><strong>{invoices.length}</strong><small>Issued to your company</small></article><article><span>Paid Amount</span><strong>{money(invoices.filter(i=>i.payment_status==='Paid').reduce((n,i)=>n+Number(i.total_amount||0),0))}</strong><small>Payments completed</small></article><article><span>Due Amount</span><strong>{money(invoices.filter(i=>i.payment_status!=='Paid').reduce((n,i)=>n+Number(i.total_amount||0),0))}</strong><small>Awaiting payment</small></article></>}</div>
  {isAdmin&&<>
   <form onSubmit={saveRate} className="form-grid billing-rate-card" style={{marginBottom:22}}>
    <div><label>Per-verification rate (INR)</label><input type="number" min="0" step="0.01" required value={rate} onChange={e=>setRate(e.target.value)}/></div>
    <div style={{display:'flex',alignItems:'end'}}><button className="primary" disabled={busy}>{busy?'Saving...':'Save Rate'}</button></div>
   </form>
   <div className="panel-head billing-section-heading"><div><h3>Generate invoices</h3><p className="muted">Each selected Verification Type counts as one charge after the Verifier submits the case.</p></div><input aria-label="Billing month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div>
   <div className="panel-head billing-section-heading" style={{marginTop:18}}><div><h3>Select cases for one invoice</h3><p className="muted">Choose completed cases from one Company. All selected cases will be combined into one monthly invoice.</p><p className="muted" style={{marginTop:6}}>Selected: {selectedCaseIds.length} case(s)</p></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="secondary" disabled={busy||!completedCases.some(c=>ownerForCase(c)&&!billedCaseIds.has(c.id))} onClick={()=>{const eligible=completedCases.filter(c=>ownerForCase(c)&&!billedCaseIds.has(c.id));const firstCompany=ownerForCase(eligible[0]||{})?.id;setSelectedCaseIds(eligible.filter(c=>ownerForCase(c)?.id===firstCompany).map(c=>c.id))}}>Select All Eligible</button><button type="button" className="secondary" disabled={busy||selectedCaseIds.length===0} onClick={()=>setSelectedCaseIds([])}>Clear</button><button type="button" className="primary" disabled={busy||selectedCaseIds.length===0} onClick={createSelectedInvoice}>Generate One Invoice ({selectedCaseIds.length})</button></div></div>
   <div className="table-wrap billing-table-wrap"><table><thead><tr><th>Select</th><th>Case No.</th><th>Customer</th><th>Company</th><th>Verification Types</th><th>Charges</th></tr></thead><tbody>
    {completedCases.map(c=>{const owner=ownerForCase(c);const selected=selectedCaseIds.includes(c.id);const selectedOwnerRow=completedCases.find(x=>selectedCaseIds.includes(x.id));const selectedOwner=selectedOwnerRow?ownerForCase(selectedOwnerRow)?.id:null;const types=Array.isArray(c.verification_types)&&c.verification_types.length?c.verification_types:[c.type].filter(Boolean);return <tr key={c.id}><td><input type="checkbox" aria-label={'Select case '+(c.case_number||c.id)} title={billedCaseIds.has(c.id)?'This case has already been billed':selectedOwner&&selectedOwner!==owner?.id?'Select cases from one Company only':'Select this case'} checked={selected} disabled={busy||!owner||billedCaseIds.has(c.id)||Boolean(selectedOwner&&selectedOwner!==owner.id)} style={{width:22,height:22,margin:0,padding:0,display:"block",accentColor:"#137d70",cursor:"pointer",opacity:1}} onClick={e=>e.stopPropagation()} onChange={e=>setSelectedCaseIds(prev=>e.target.checked?[...prev,c.id]:prev.filter(id=>id!==c.id))}/></td><td>{c.case_number||c.id}</td><td>{c.customer_name||'—'}</td><td>{owner?(owner.company_name||owner.full_name||owner.email):<select aria-label={'Choose company for '+(c.case_number||c.id)} value={caseCompanyOverrides[c.id]||''} onChange={e=>setCaseCompanyOverrides(prev=>({...prev,[c.id]:e.target.value}))} style={{minWidth:130,maxWidth:180}}><option value=''>Choose Company</option>{companies.map(company=><option key={company.id} value={company.id}>{company.company_name||company.full_name||company.email}</option>)}</select>}</td><td>{types.join(', ')||'—'}</td><td>{verificationCount(c)}</td></tr>})}
   </tbody></table>{!completedCases.length&&<div className="empty">No completed cases are available for this month.</div>}</div>
   <div className="table-wrap"><table><thead><tr><th>Company</th><th>Completed Cases</th><th>Verification Count</th><th>Rate</th><th>Amount</th><th>Action</th></tr></thead><tbody>
    {companies.map(company=>{const rows=completedCases.filter(c=>c.status==='Completed'&&ownerForCase(c)?.id===company.id&&!billedCaseIds.has(c.id));const count=rows.reduce((sum,c)=>sum+verificationCount(c),0);const existing=currentInvoices.find(i=>i.company_id===company.id);return <tr key={company.id}><td>{company.company_name||company.full_name||company.email}</td><td>{rows.length}</td><td>{count}</td><td>{money(rate)}</td><td>{money(count*Number(rate||0))}</td><td><button type="button" className="primary" disabled={busy} onClick={()=>createInvoice(company)}>{existing?'Regenerate Bill':'Generate Invoice'}</button></td></tr>})}
   </tbody></table>{!companies.length&&<div className="empty">No Company accounts found.</div>}</div>
  </>}
  {!isAdmin&&<div className="panel-head billing-section-heading"><div><h3>Issued bills</h3><p className="muted">Only bills belonging to your signed-in Company account are shown.</p></div><input aria-label="Billing month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div>}
  <h3 className="billing-history-title" style={{marginTop:24}}>{isAdmin?'Invoice history':'My Monthly Bills'}</h3>
  <div className="table-wrap"><table><thead><tr><th>Invoice No.</th><th>Bill Date</th><th>Company</th><th>Billing Month</th><th>Completed Cases</th><th>Verification Count</th><th>Rate</th><th>Total</th><th>Payment</th><th>Actions</th></tr></thead><tbody>
   {(isAdmin?invoices:invoices.filter(i=>i.billing_month===range.date)).map(invoice=><tr key={invoice.id}><td>{invoice.invoice_number??'—'}</td><td>{dateTimeLabel(invoice.issued_at||invoice.created_at)}</td><td>{invoice.company_name}</td><td>{monthLabel(invoice.billing_month)}</td><td>{invoice.completed_case_count||0}</td><td>{invoice.verification_count??invoice.completed_case_count??0}</td><td>{money(invoice.rate_per_case)}</td><td>{money(invoice.total_amount)}</td><td><span className={'status '+invoice.payment_status.toLowerCase()}>{invoice.payment_status}</span></td><td><div className="table-actions"><button type="button" className="secondary" onClick={()=>downloadInvoice(invoice)}>Download PDF</button>{isAdmin&&<button type="button" disabled={busy} onClick={()=>setPaid(invoice,invoice.payment_status==='Paid'?'Unpaid':'Paid')}>{invoice.payment_status==='Paid'?'Mark Unpaid':'Mark Paid'}</button>}</div></td></tr>)}
  </tbody></table>{!invoices.length&&<div className="empty">No invoices have been issued yet.</div>}</div>
 </section>;
}
