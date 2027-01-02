import React,{useEffect,useMemo,useState} from 'react';
import {jsPDF} from 'jspdf';
import {Capacitor} from '@capacitor/core';
import {Directory,Filesystem} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';

const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(value||0));
const monthLabel=value=>new Date(value+'T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
const dateTimeLabel=value=>value?new Date(value).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const BILLABLE_TYPES=['Address Verification','Residence Verification','Identity / KYC Verification','Reference Verification','Guarantor Verification','Business Verification','Office Verification','Employee Verification','Education Verification','Document Verification','Income Verification','SLI / Group Verification','Tele Verification','Property Verification','Vehicle Verification','Loan / Asset Verification'];
// Every verification type is billable. Newly added categories start at zero until the Admin sets a company rate.
const DEFAULT_RATES={'Address Verification':0,'Residence Verification':450,'Identity / KYC Verification':0,'Reference Verification':0,'Guarantor Verification':0,'Business Verification':500,'Office Verification':550,'Employee Verification':400,'Education Verification':0,'Document Verification':300,'Income Verification':0,'SLI / Group Verification':0,'Tele Verification':0,'Property Verification':0,'Vehicle Verification':0,'Loan / Asset Verification':0};
const caseTypes=c=>(Array.isArray(c.verification_types)&&c.verification_types.length?c.verification_types:[c.type].filter(Boolean));
const caseDocumentTypes=c=>{const values=c?.verification_details?.['Document Verification']?.document_types;return Array.isArray(values)?values.filter(Boolean):String(c?.document_name||'').split(',').map(x=>x.trim()).filter(Boolean)};
const chargeCountForType=(c,type)=>String(type).toLowerCase()==='document verification'?caseDocumentTypes(c).length:caseTypes(c).filter(t=>String(t).toLowerCase()===String(type).toLowerCase()).length;
const verificationCount=c=>BILLABLE_TYPES.reduce((sum,type)=>sum+chargeCountForType(c,type),0);

export default function Billing({db,profile}){
 const isAdmin=profile?.role==='admin';
 const [companies,setCompanies]=useState([]);
 const [invoices,setInvoices]=useState([]);
 const [completedCases,setCompletedCases]=useState([]);
 const [rates,setRates]=useState({...DEFAULT_RATES});
 const [rateRows,setRateRows]=useState([]);
 const [month,setMonth]=useState(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')});
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const [selectedCaseIds,setSelectedCaseIds]=useState([]);
 const [caseCompanyOverrides,setCaseCompanyOverrides]=useState({});
 const [selectedCompanyId,setSelectedCompanyId]=useState('');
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
   const {data,error}=await db.from('company_invoices').select('*').eq('company_id',profile.id).order('issued_at',{ascending:false});
   if(error)setError('Could not load your company bills: '+error.message);
   else setInvoices(data||[]);
   return;
  }
  const [p,i,s,c,r,fr]=await Promise.all([
   db.from('profiles').select('id,full_name,email,company_name').eq('role','company').order('company_name'),
   db.from('company_invoices').select('*').order('billing_month',{ascending:false}).order('issued_at',{ascending:false}),
   db.from('billing_settings').select('per_case_rate').eq('id',1).maybeSingle(),
   db.from('cases').select('id,case_number,customer_name,created_by,organization_name,product_name,status,created_at,completed_at,type,verification_types,verification_details,document_name').eq('status','Completed'),
   db.from('company_verification_rates').select('company_id,verification_type,rate'),
   db.from('field_reports').select('case_id,submitted_at,reviewed_at')
  ]);
  if(p.error||i.error||s.error||c.error||r.error||fr.error){setError([p.error,i.error,s.error,c.error,r.error,fr.error].filter(Boolean).map(x=>x.message).join(' · '));return}
  const reportsByCase=new Map();(fr.data||[]).forEach(report=>{if(!reportsByCase.has(report.case_id))reportsByCase.set(report.case_id,[]);reportsByCase.get(report.case_id).push(report)});const inMonth=(c.data||[]).filter(row=>{const reports=reportsByCase.get(row.id)||[];const reportDates=reports.flatMap(report=>[report.submitted_at,report.reviewed_at]).filter(Boolean).sort((a,b)=>new Date(a).getTime()-new Date(b).getTime());const completedAt=row.completed_at||reportDates[reportDates.length-1]||row.created_at||null;if(!completedAt)return false;const stamp=new Date(completedAt).getTime();return stamp>=new Date(range.start).getTime()&&stamp<new Date(range.end).getTime()});const companyRows=p.data||[];const nextCompanyId=companyRows.some(x=>x.id===selectedCompanyId)?selectedCompanyId:'';setCompanies(companyRows);setSelectedCompanyId(nextCompanyId);setInvoices(i.data||[]);setRateRows(r.data||[]);const rateMap={...DEFAULT_RATES};(r.data||[]).filter(row=>row.company_id===nextCompanyId).forEach(row=>{rateMap[row.verification_type]=Number(row.rate)});setRates(rateMap);setCompletedCases(inMonth);
 }
 useEffect(()=>{setSelectedCaseIds([]);load()},[month,profile?.id,profile?.role]);

 async function saveRate(e){
  e.preventDefault();
  if(!selectedCompanyId){setError('Select a Company first.');return}
  const invalid=BILLABLE_TYPES.find(type=>!Number.isFinite(Number(rates[type]))||Number(rates[type])<0);
  if(invalid){setError('Enter a valid rate for '+invalid+'.');return}
  setBusy(true);setError('');setMessage('');
  const rows=BILLABLE_TYPES.map(verification_type=>({company_id:selectedCompanyId,verification_type,rate:Number(rates[verification_type])}));
  const {error}=await db.from('company_verification_rates').upsert(rows,{onConflict:'company_id,verification_type'});
  if(error)setError('Could not save Company rates: '+error.message);else{setRateRows(prev=>[...prev.filter(row=>row.company_id!==selectedCompanyId),...rows.map(row=>({...row,id:'local-'+row.verification_type}))]);setMessage('Separate verification rates saved for '+(selectedCompany?.company_name||selectedCompany?.full_name||'this Company')+'.');}
  setBusy(false);
 }
 async function createInvoice(company){
  const rows=completedCases.filter(c=>c.status==='Completed'&&ownerForCase(c)?.id===company.id&&!billedCaseIds.has(c.id));
  const totalVerifications=rows.reduce((sum,c)=>sum+verificationCount(c),0);
  if(!totalVerifications){setError('No completed verification types found for '+(company.company_name||company.full_name||company.email)+' in '+monthLabel(range.date)+'.');return}
  const breakdown=BILLABLE_TYPES.map(type=>{const qty=rows.reduce((n,c)=>n+chargeCountForType(c,type),0);const unit=Number(rates[type]??DEFAULT_RATES[type]);return {type,quantity:qty,rate:unit,amount:Number((qty*unit).toFixed(2))}}).filter(x=>x.quantity>0);const totalAmount=breakdown.reduce((n,x)=>n+x.amount,0);const unpriced=breakdown.filter(x=>x.rate<=0);if(unpriced.length){setError('Please set a rate for: '+unpriced.map(x=>x.type).join(', ')+' before generating this invoice.');return}
  setBusy(true);setError('');setMessage('');
  const payload={company_id:company.id,company_name:company.company_name||company.full_name||company.email,billing_month:range.date,issued_at:new Date().toISOString(),completed_case_count:rows.length,verification_count:totalVerifications,rate_per_case:0,rate_breakdown:breakdown,total_amount:Number(totalAmount.toFixed(2)),case_ids:rows.map(c=>c.id)};
  const {error}=await db.from('company_invoices').insert(payload);
  if(error)setError('Bill generation failed: '+error.message);
  else{setMessage('A new separate bill was generated for '+payload.company_name+'.');await load()}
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
  const totalVerifications=rows.reduce((sum,c)=>sum+verificationCount(c),0);if(!totalVerifications){setError('The selected cases have no verification types.');return}const breakdown=BILLABLE_TYPES.map(type=>{const qty=rows.reduce((n,c)=>n+chargeCountForType(c,type),0);const unit=Number(rates[type]??DEFAULT_RATES[type]);return {type,quantity:qty,rate:unit,amount:Number((qty*unit).toFixed(2))}}).filter(x=>x.quantity>0);const totalAmount=breakdown.reduce((n,x)=>n+x.amount,0);const unpriced=breakdown.filter(x=>x.rate<=0);if(unpriced.length){setError('Please set a rate for: '+unpriced.map(x=>x.type).join(', ')+' before generating this invoice.');return}
  setBusy(true);setError('');setMessage('');
  const payload={company_id:company.id,company_name:company.company_name||company.full_name||company.email,billing_month:range.date,issued_at:new Date().toISOString(),completed_case_count:rows.length,verification_count:totalVerifications,rate_per_case:0,rate_breakdown:breakdown,total_amount:Number(totalAmount.toFixed(2)),case_ids:rows.map(c=>c.id)};
  const {error}=await db.from('company_invoices').insert(payload);
  if(error)setError('Bill generation failed: '+error.message);
  else{setMessage('A separate bill was generated for '+payload.company_name+' with '+rows.length+' selected cases.');setSelectedCaseIds([]);await load()}
  setBusy(false);
 }
 async function setPaid(invoice,status){
  setBusy(true);setError('');setMessage('');
  const {error}=await db.from('company_invoices').update({payment_status:status,paid_at:status==='Paid'?new Date().toISOString():null}).eq('id',invoice.id);
  if(error)setError('Payment status update failed: '+error.message);else{setMessage('Invoice marked '+status+'.');await load()}
  setBusy(false);
 }
 async function deleteInvoice(invoice){
  if(!isAdmin)return;
  const invoiceLabel=invoice.invoice_number??invoice.id;
  if(!window.confirm('Delete invoice '+invoiceLabel+'? This will permanently remove this bill from Invoice History.'))return;
  setBusy(true);setError('');setMessage('');
  const {error}=await db.from('company_invoices').delete().eq('id',invoice.id);
  if(error)setError('Bill deletion failed: '+error.message);
  else{setMessage('Invoice '+invoiceLabel+' was deleted. Its cases are available for billing again.');await load()}
  setBusy(false);
 }
 async function downloadInvoice(invoice){
  const pdf=new jsPDF({unit:'mm',format:'a4'});
  const W=210, navy=[16,39,66], teal=[17,126,119], ink=[35,49,66], muted=[105,119,135], line=[224,231,238], pale=[242,247,250];
  const completed=Number(invoice.completed_case_count||0);
  const verifications=Number(invoice.verification_count??invoice.completed_case_count??0);
  const rateValue=Number(invoice.rate_per_case||0);const breakdown=Array.isArray(invoice.rate_breakdown)?invoice.rate_breakdown:[];
  const total=Number(invoice.total_amount||0);
  const inr=value=>'INR '+Number(value||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const issued=invoice.issued_at?new Date(invoice.issued_at).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
  const company=String(invoice.company_name||'Company');
  const paid=String(invoice.payment_status||'Unpaid').toLowerCase()==='paid';

  // Distinctive masthead.
  pdf.setFillColor(...navy);pdf.rect(0,0,W,57,'F');
  pdf.setFillColor(...teal);pdf.rect(0,54,W,3,'F');
  pdf.setTextColor(255,255,255);pdf.setFont('helvetica','bold');pdf.setFontSize(24);pdf.text('PAL VERIFY',16,23);
  pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.setTextColor(191,218,229);pdf.text('FIELD VERIFICATION SERVICES',16,31);
  pdf.setFont('helvetica','bold');pdf.setFontSize(15);pdf.setTextColor(255,255,255);pdf.text('INVOICE',194,23,{align:'right'});
  pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(191,218,229);pdf.text('BILLING STATEMENT',194,31,{align:'right'});
  pdf.setFontSize(8);pdf.text('PAL VERIFY  /  FINANCE',16,45);

  // Bill-to and invoice meta cards.
  pdf.setFillColor(...pale);pdf.roundedRect(15,68,180,47,4,4,'F');
  pdf.setTextColor(...teal);pdf.setFont('helvetica','bold');pdf.setFontSize(8);pdf.text('BILL TO',23,79);
  pdf.setTextColor(...ink);pdf.setFontSize(16);pdf.text(company,23,89,{maxWidth:88});
  pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(...muted);pdf.text('FIELD VERIFICATION CLIENT',23,99);
  pdf.setDrawColor(...line);pdf.line(119,76,119,107);
  pdf.setTextColor(...muted);pdf.setFontSize(8);pdf.text('BILLING PERIOD',128,80);
  pdf.setTextColor(...ink);pdf.setFont('helvetica','bold');pdf.setFontSize(10);pdf.text(monthLabel(invoice.billing_month),128,87);
  pdf.setTextColor(...muted);pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.text('INVOICE NO.',128,98);
  pdf.setTextColor(...ink);pdf.setFont('helvetica','bold');pdf.setFontSize(9);pdf.text(String(invoice.invoice_number??'—'),194,98,{align:'right'});
  pdf.setTextColor(...muted);pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.text('ISSUED',128,107);
  pdf.setTextColor(...ink);pdf.text(issued,194,107,{align:'right'});

  // Summary metrics.
  pdf.setTextColor(...ink);pdf.setFont('helvetica','bold');pdf.setFontSize(11);pdf.text('BILLING SUMMARY',16,132);
  pdf.setFillColor(247,250,252);pdf.roundedRect(15,139,86,31,3,3,'F');
  pdf.setFillColor(247,250,252);pdf.roundedRect(109,139,86,31,3,3,'F');
  pdf.setFillColor(...teal);pdf.roundedRect(15,139,2,31,1,1,'F');pdf.roundedRect(109,139,2,31,1,1,'F');
  pdf.setTextColor(...muted);pdf.setFont('helvetica','bold');pdf.setFontSize(8);pdf.text('COMPLETED CASES',22,150);pdf.text('VERIFICATION COUNT',116,150);
  pdf.setTextColor(...navy);pdf.setFontSize(20);pdf.text(String(completed),22,163);pdf.text(String(verifications),116,163);

  // Itemized charge table.
  pdf.setTextColor(...ink);pdf.setFont('helvetica','bold');pdf.setFontSize(11);pdf.text('CHARGES',16,190);
  pdf.setFillColor(...navy);pdf.roundedRect(15,197,180,12,2,2,'F');
  pdf.setTextColor(255,255,255);pdf.setFontSize(8);pdf.text('DESCRIPTION',22,205);pdf.text('QTY',126,205,{align:'right'});pdf.text('RATE',158,205,{align:'right'});pdf.text('AMOUNT',188,205,{align:'right'});
  pdf.setFillColor(250,252,254);pdf.rect(15,209,180,19,'F');
  pdf.setTextColor(...ink);pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.text('Verification service charges',22,221);
  pdf.text(String(verifications),126,221,{align:'right'});pdf.text(inr(rateValue),158,221,{align:'right'});pdf.setFont('helvetica','bold');pdf.text(inr(total),188,221,{align:'right'});
  pdf.setDrawColor(...line);pdf.line(15,228,195,228);

  // Payment status and total due.
  pdf.setFillColor(...pale);pdf.roundedRect(15,242,75,27,3,3,'F');
  pdf.setTextColor(...muted);pdf.setFont('helvetica','bold');pdf.setFontSize(7);pdf.text('PAYMENT STATUS',22,251);
  const statusColor=paid?[22,132,91]:[177,105,24];pdf.setTextColor(...statusColor);pdf.setFontSize(11);pdf.text(paid?'PAID':'PAYMENT DUE',22,261);
  pdf.setFillColor(...navy);pdf.roundedRect(101,238,94,35,3,3,'F');
  pdf.setTextColor(190,216,229);pdf.setFont('helvetica','bold');pdf.setFontSize(8);pdf.text('TOTAL AMOUNT',109,249);
  pdf.setTextColor(255,255,255);pdf.setFontSize(17);pdf.text(inr(total),187,263,{align:'right'});

  // Footer.
  pdf.setDrawColor(...line);pdf.line(15,282,195,282);
  pdf.setTextColor(...muted);pdf.setFont('helvetica','normal');pdf.setFontSize(8);
  pdf.text('Billing basis: each selected verification type is charged separately.',15,289);
  pdf.setFont('helvetica','bold');pdf.setTextColor(...navy);pdf.text('System generated bill. Signature not required.',195,294,{align:'right'});
  const fileName='PAL-VERIFY-Invoice-'+company.replace(/[^a-z0-9]+/gi,'-')+'-'+invoice.billing_month+'.pdf';
  if(Capacitor.isNativePlatform()){
   const dataUri=pdf.output('datauristring');
   const base64=dataUri.split(',')[1];
   if(!base64)throw new Error('Could not prepare the invoice PDF.');
   const saved=await Filesystem.writeFile({path:fileName,data:base64,directory:Directory.Cache,recursive:true});
   await Share.share({title:fileName,text:'PAL VERIFY Company Invoice',files:[saved.uri],dialogTitle:'Save or share company bill'});
  }else{
   pdf.save(fileName);
  }
 }
 const selectedCompany=companies.find(c=>c.id===selectedCompanyId)||null;
 const selectedCompanyCases=completedCases.filter(c=>Boolean(selectedCompanyId)&&ownerForCase(c)?.id===selectedCompanyId);
 const currentInvoices=invoices.filter(i=>i.billing_month===range.date&&(!isAdmin||i.company_id===selectedCompanyId));
 const visibleInvoices=isAdmin?invoices.filter(i=>i.company_id===selectedCompanyId):invoices;
 const billedCaseIds=new Set(invoices.flatMap(i=>Array.isArray(i.case_ids)?i.case_ids:[]));
 return <section className="panel billing-dashboard">
  <div className="panel-head billing-heading"><div><span className="billing-eyebrow">PAL VERIFY · FINANCE</span><h2>{isAdmin?'Monthly Company Billing':'My Company Bills'}</h2><p className="muted">{isAdmin?'Manage company invoices, verification charges and monthly payments.':'View and download the monthly bills issued for your Company.'}</p></div><button className="secondary billing-refresh" onClick={load} disabled={busy}>↻ Refresh</button></div>
  {error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success" role="status">{message}</p>}
  {isAdmin&&!selectedCompany&&<div className="billing-company-tabs" role="tablist" aria-label="Select company bill desk">{companies.map(company=><button type="button" role="tab" aria-selected={selectedCompanyId===company.id} className={selectedCompanyId===company.id?"active":""} key={company.id} onClick={()=>{setSelectedCompanyId(company.id);const companyRates={...DEFAULT_RATES};rateRows.filter(row=>row.company_id===company.id).forEach(row=>{companyRates[row.verification_type]=Number(row.rate)});setRates(companyRates);setSelectedCaseIds([]);setError("");setMessage("");}}><span className="billing-tab-mark">{String(company.company_name||company.full_name||company.email||"C").trim().charAt(0).toUpperCase()}</span><span className="billing-tab-name">{company.company_name||company.full_name||company.email}</span><small>{invoices.filter(i=>i.company_id===company.id).length} Bills</small></button>)}</div>}
  {isAdmin&&companies.length===0&&<div className="empty">No Company accounts found. Create a Company account first.</div>}
  {isAdmin&&!selectedCompanyId&&companies.length>0&&<div className="empty billing-company-prompt">Select a Company name above to open its Bill Desk. Other billing options will appear after selection.</div>}
  {(!isAdmin||Boolean(selectedCompany))&&<div className="billing-kpis">{isAdmin?<><article><span>Completed Cases</span><strong>{selectedCompanyCases.filter(c=>ownerForCase(c)?.id===selectedCompanyId).length}</strong><small>{selectedCompany?.company_name||selectedCompany?.full_name||"Selected Company"}</small></article><article><span>Verification Count</span><strong>{selectedCompanyCases.filter(c=>ownerForCase(c)?.id===selectedCompanyId).reduce((n,c)=>n+verificationCount(c),0)}</strong><small>Chargeable verifications</small></article><article><span>Invoices This Month</span><strong>{currentInvoices.length}</strong><small>{monthLabel(range.date)}</small></article><article><span>Monthly Bill Total</span><strong>{money(currentInvoices.reduce((n,i)=>n+Number(i.total_amount||0),0))}</strong><small>Selected Company only</small></article></>:<><article><span>Total Bills</span><strong>{invoices.length}</strong><small>Issued to your company</small></article><article><span>Paid Amount</span><strong>{money(invoices.filter(i=>i.payment_status==='Paid').reduce((n,i)=>n+Number(i.total_amount||0),0))}</strong><small>Payments completed</small></article><article><span>Due Amount</span><strong>{money(invoices.filter(i=>i.payment_status!=='Paid').reduce((n,i)=>n+Number(i.total_amount||0),0))}</strong><small>Awaiting payment</small></article></>}</div>}
  {isAdmin&&selectedCompany&&<>
   <form onSubmit={saveRate} className="form-grid billing-rate-card" style={{marginBottom:22}}>
    <div className="billing-rate-grid">{BILLABLE_TYPES.map(type=><div key={type}><label>{type} (INR)</label><input type="number" min="0" step="0.01" required value={rates[type]??DEFAULT_RATES[type]} onChange={e=>setRates(prev=>({...prev,[type]:e.target.value}))}/></div>)}</div>
    <div style={{display:'flex',alignItems:'end'}}><button className="primary" disabled={busy}>{busy?'Saving...':'Save Company Rates'}</button></div>
   </form>
   <div className="panel-head billing-section-heading"><div><h3>{selectedCompany?.company_name||selectedCompany?.full_name||"Company"} Bill Desk</h3><p className="muted">Only this Company’s completed cases and invoices are shown. Each selected Verification Type counts as one charge.</p></div><div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}><button type="button" className="secondary" disabled={busy} onClick={()=>{setSelectedCompanyId("");setSelectedCaseIds([]);setError("");setMessage("");}}>← All Companies</button><input aria-label="Billing month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div></div>
   <div className="panel-head billing-section-heading billing-select-toolbar" style={{marginTop:18}}><div><h3>Select cases for one invoice</h3><p className="muted">Choose completed cases for the selected Company. All selected cases will be combined into one separate invoice.</p><p className="muted" style={{marginTop:6}}>Selected: {selectedCaseIds.length} case(s)</p></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="secondary" disabled={busy||!selectedCompanyCases.some(c=>ownerForCase(c)?.id===selectedCompanyId&&!billedCaseIds.has(c.id))} onClick={()=>setSelectedCaseIds(selectedCompanyCases.filter(c=>ownerForCase(c)?.id===selectedCompanyId&&!billedCaseIds.has(c.id)).map(c=>c.id))}>Select All Eligible</button><button type="button" className="secondary" disabled={busy||selectedCaseIds.length===0} onClick={()=>setSelectedCaseIds([])}>Clear</button><button type="button" className="primary" disabled={busy||selectedCaseIds.length===0} onClick={createSelectedInvoice}>Generate One Invoice ({selectedCaseIds.length})</button></div></div>
   <div className="table-wrap billing-table-wrap"><table><thead><tr><th>Select</th><th>Case No.</th><th>Customer</th><th>Company</th><th>Verification Types</th><th>Charges</th></tr></thead><tbody>
    {selectedCompanyCases.map(c=>{const owner=ownerForCase(c);const selected=selectedCaseIds.includes(c.id);const selectedOwnerRow=completedCases.find(x=>selectedCaseIds.includes(x.id));const selectedOwner=selectedOwnerRow?ownerForCase(selectedOwnerRow)?.id:null;const types=caseTypes(c).map(type=>String(type).toLowerCase()==='document verification'&&caseDocumentTypes(c).length?type+' ('+caseDocumentTypes(c).join(', ')+')':type);return <tr key={c.id}><td><input type="checkbox" aria-label={'Select case '+(c.case_number||c.id)} title={billedCaseIds.has(c.id)?'This case has already been billed':selectedOwner&&selectedOwner!==owner?.id?'Select cases from one Company only':'Select this case'} checked={selected} disabled={busy||Boolean(owner&&owner.id!==selectedCompanyId)||billedCaseIds.has(c.id)||Boolean(selectedOwner&&selectedOwner!==owner?.id)} style={{width:22,height:22,margin:0,padding:0,display:"block",accentColor:"#137d70",cursor:"pointer",opacity:1}} onClick={e=>e.stopPropagation()} onChange={e=>setSelectedCaseIds(prev=>e.target.checked?[...prev,c.id]:prev.filter(id=>id!==c.id))}/></td><td>{c.case_number||c.id}</td><td>{c.customer_name||'—'}</td><td>{owner?(owner.company_name||owner.full_name||owner.email):<select aria-label={'Choose company for '+(c.case_number||c.id)} value={caseCompanyOverrides[c.id]||''} onChange={e=>setCaseCompanyOverrides(prev=>({...prev,[c.id]:e.target.value}))} style={{minWidth:130,maxWidth:180}}><option value=''>Choose Company</option>{companies.map(company=><option key={company.id} value={company.id}>{company.company_name||company.full_name||company.email}</option>)}</select>}</td><td>{types.join(', ')||'—'}</td><td>{verificationCount(c)}</td></tr>})}
   </tbody></table>{!selectedCompanyCases.length&&<div className="empty">No completed cases are available for this Company in this month.</div>}</div>
  </>}
  {!isAdmin&&<div className="panel-head billing-section-heading"><div><h3>Issued bills</h3><p className="muted">Only bills belonging to your signed-in Company account are shown.</p></div><input aria-label="Billing month" type="month" value={month} onChange={e=>setMonth(e.target.value)}/></div>}
  {(!isAdmin||Boolean(selectedCompany))&&<><h3 className="billing-history-title" style={{marginTop:24}}>{isAdmin?'Invoice history':'My Monthly Bills'}</h3>
  <div className="table-wrap billing-history-table"><table><thead><tr><th>Invoice No.</th><th>Bill Date</th><th>Company</th><th>Billing Month</th><th>Completed Cases</th><th>Verification Count</th><th>Rate</th><th>Total</th><th>Payment</th><th>Actions</th></tr></thead><tbody>
   {visibleInvoices.map(invoice=><tr key={invoice.id}><td>{invoice.invoice_number??'—'}</td><td>{dateTimeLabel(invoice.issued_at||invoice.created_at)}</td><td>{invoice.company_name}</td><td>{monthLabel(invoice.billing_month)}</td><td>{invoice.completed_case_count||0}</td><td>{invoice.verification_count??invoice.completed_case_count??0}</td><td>{Array.isArray(invoice.rate_breakdown)&&invoice.rate_breakdown.length?'Type-wise rates':'—'}</td><td>{money(invoice.total_amount)}</td><td><span className={'status '+invoice.payment_status.toLowerCase()}>{invoice.payment_status}</span></td><td><div className="table-actions"><button type="button" className="secondary" onClick={()=>downloadInvoice(invoice)}>Download PDF</button>{isAdmin&&<><button type="button" disabled={busy} onClick={()=>setPaid(invoice,invoice.payment_status==='Paid'?'Unpaid':'Paid')}>{invoice.payment_status==='Paid'?'Mark Unpaid':'Mark Paid'}</button><button type="button" className="danger" disabled={busy} onClick={()=>deleteInvoice(invoice)}>Delete Bill</button></>}</div></td></tr>)}
  </tbody></table>{!visibleInvoices.length&&<div className="empty">No invoices have been issued for this Company yet.</div>}</div></>}
 </section>;
}
