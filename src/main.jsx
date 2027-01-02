import React,{useEffect,useMemo,useRef,useState} from 'react';
import{createRoot}from'react-dom/client';
import{createClient}from'@supabase/supabase-js';
import{ShieldCheck,LayoutDashboard,ClipboardList,Users,MapPin,LogOut,Plus,Search,FileDown,Eye,FileText,CheckCircle,Clock,Menu,X,Building2,UserRound,KeyRound,Camera,RefreshCw,Wallet}from'lucide-react';
import{jsPDF}from'jspdf';
import{Capacitor}from'@capacitor/core';
import{App as CapacitorApp}from'@capacitor/app';
import{PushNotifications}from'@capacitor/push-notifications';
import{Directory,Filesystem}from'@capacitor/filesystem';
import{Share}from'@capacitor/share';
import './style.css?v=enterprise20270102';
import Billing from './Billing.jsx';
import Salary from './Salary.jsx';
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const appUrl=import.meta.env.VITE_APP_URL||window.location.origin+import.meta.env.BASE_URL;
const db=url&&key&&!url.includes('YOUR_PROJECT')?createClient(url,key):null;
const roles=['admin','company','supervisor','verifier'];
const types=['Address Verification','Residence Verification','Business Verification','Office Verification','Employee Verification','Document Verification','SLI / Group Verification','Identity / KYC Verification','Income Verification','Education Verification','Tele Verification','Reference Verification','Guarantor Verification','Property Verification','Vehicle Verification','Loan / Asset Verification'];
const verificationTypeGroups=[{name:'Personal & Address',description:'Applicant, identity and residence checks',icon:'⌖',tone:'blue',items:['Address Verification','Residence Verification','Identity / KYC Verification','Reference Verification','Guarantor Verification']},{name:'Business & Employment',description:'Workplace, business and education checks',icon:'▦',tone:'teal',items:['Business Verification','Office Verification','Employee Verification','Education Verification']},{name:'Financial & Documents',description:'Income, documents and group verification',icon:'▤',tone:'violet',items:['Document Verification','Income Verification','SLI / Group Verification','Tele Verification']},{name:'Property & Assets',description:'Property, vehicle and loan-related checks',icon:'⌂',tone:'amber',items:['Property Verification','Vehicle Verification','Loan / Asset Verification']}];
const verificationTypeTileIcons={'Address Verification':'⌖','Residence Verification':'⌂','Identity / KYC Verification':'◉','Reference Verification':'↗','Guarantor Verification':'♙','Business Verification':'▥','Office Verification':'▦','Employee Verification':'♧','Education Verification':'✎','Document Verification':'▤','Income Verification':'₹','SLI / Group Verification':'◎','Tele Verification':'☏','Property Verification':'⌂','Vehicle Verification':'◇','Loan / Asset Verification':'◈'};
function getAssignableVerificationTypes(c){const types=(c?.verification_types?.length?c.verification_types:[c?.type]).filter(Boolean);const active=c?.verification_assignments||[];return types.filter(type=>!active.some(a=>a.verification_type===type));}
function getGroupName(c){const details=c?.verification_details||{};const types=c?.verification_types?.length?c.verification_types:[c?.type];for(const type of types){if(type==='SLI / Group Verification'&&details[type]?.group_name)return details[type].group_name;}return '';}
function getCaseAddress(c){if(!c)return '';const candidates=[];const add=v=>{if(typeof v==='string'&&v.trim())candidates.push(v.trim());};const addressKeys=/^(address|full_address|customer_address|visit_address|address_line|customer_full_address|customeraddress|location_address|fulladdress|permanent_address|current_address|residence_address|business_address|office_address|visitaddress|customeraddress)$/i;const walk=(value,depth=0)=>{if(!value||typeof value!=='object'||depth>5)return;if(Array.isArray(value)){value.forEach(item=>walk(item,depth+1));return;}for(const [key,v] of Object.entries(value)){if(addressKeys.test(key.replace(/[- ]/g,''))||/address|location/i.test(key))add(v);if(v&&typeof v==='object')walk(v,depth+1);}};for(const v of [c.address,c.full_address,c.customer_address,c.visit_address,c.address_line,c.customer_full_address,c.customerAddress,c.location_address,c.fullAddress])add(v);walk(c.verification_details);walk(c);return candidates.find(v=>v.length>5)||candidates[0]||'';}
function generateFieldVisitNarrative(type,values){
 const clean=v=>{if(v===null||v===undefined)return '';if(Array.isArray(v))return v.map(clean).filter(Boolean).join(', ');if(typeof v==='object')return Object.values(v).map(clean).filter(Boolean).join(', ');return String(v).trim().replace(/\\s+/g,' ').replace(/[.]+$/,'');};
 const parts=[];
 const location=clean(values.visit_address||values.document_visit_address||values.address||values.office_address||values.business_address||values.residence_address);
 const person=clean(values.person_met||values.meet_person);
 const designation=clean(values.person_designation||values.designation);
 const intros={'Residence Verification':'Our field team visited the applicant’s stated residential address to carry out the residence verification.','Address Verification':'Our field team visited the address provided for the applicant and carried out the address verification.','Business Verification':'Our field team visited the stated business premises to verify the business and its activities.','Office Verification':'Our field team visited the stated office premises to verify the organisation and employment-related details.','Employee Verification':'Our field team visited the stated workplace to verify the employee and employment details.','Document Verification':'Our field team conducted a field visit to verify the submitted document details.','SLI / Group Verification':'Our field team visited the stated location to verify the group, its activities and the available member details.'};
 parts.push(intros[type]||('Our field team conducted a '+clean(type).toLowerCase()+' visit and recorded the following observations.'));
 if(location)parts.push('The visit was carried out at '+location+'.');
 if(person)parts.push('During the visit, our team met '+person+(designation?', who was identified as '+designation:'')+'.');
 const labels={business_name:'business name',nature_of_business:'nature of business',business_operational:'operational status of the business',business_owner_name:'business owner',business_ownership:'premises ownership',business_age:'period of business operation',stock:'stock available at the premises',staff:'staff strength and availability',building_details:'building and premises condition',sign_board:'signboard',business_license:'trade licence',business_license_details:'licence details',annual_turnover:'annual turnover',profit_margin:'profit margin',business_address_pincode:'business address and PIN code',business_activity_evidence:'business activity',neighbor_feedback:'feedback from neighbours',neighbour_feedback:'feedback from neighbours',residence_type:'type of residence',stay_from:'period of residence',house_details:'house details',house_floor_room:'floor and room details',family_members:'family member details',earning_member:'earning member details',customer_presence:'applicant’s presence',residence_address_confirmed:'residential address',residence_nameplate:'nameplate or utility record',address_pin_code:'residential address and PIN code',residence_landmark:'nearby landmark',address_type:'type of address',address_occupancy:'current occupant',address_occupancy_status:'occupancy status',address_residence_type:'property occupancy',address_stay_duration:'period of association with the address',address_structure:'building structure',address_correct:'address match',address_correct_details:'actual address details',address_person_confirmation:'occupant confirmation',address_landmark:'nearby landmark',address_neighbour_feedback:'feedback from neighbours',office_name:'office or organisation name',office_operational:'office operational status',office_setup:'office setup and activities',office_sign_board:'office signboard',office_since:'period of office operation',office_staff:'staff availability',office_building:'office building condition',office_employee_role:'employee designation and duties',office_employment_proof:'employment proof',office_address_pin:'office address and PIN code',office_hr_confirmation:'HR confirmation',office_hr_details:'details provided by HR',office_salary_confirmation:'salary confirmation',office_neighbour_feedback:'feedback from nearby persons',organization_name:'organisation name',employee_name_confirmed:'employee name',employee_present:'employee presence',employee_designation:'employee designation',employment_type:'type of employment',joining_date:'date of joining',employee_department:'department',employee_work_details:'job responsibilities',salary_confirmed:'salary details',salary_details:'salary information',employee_id_checked:'employee identity proof',employee_attendance:'attendance record',employee_supervisor_details:'employment confirmation',employee_workplace_address:'workplace address and PIN code',employee_colleague_feedback:'feedback from HR, supervisor or colleagues',group_name_confirmed:'group name',group_purpose:'group purpose',group_formation_date:'group formation date',group_leader_name:'group leader',group_total_members:'total group strength',group_present_count:'members present',group_absent_count:'members absent',group_present_names:'names of members present',group_absent_names:'names of members absent',group_absent_reason:'reason for absence',group_address_correct:'group address confirmation',group_correct_address:'correct group address',group_meeting_regular:'meeting regularity',group_meeting_details:'meeting details',group_minutes_record:'meeting register',group_savings_activity:'savings activity',group_savings_details:'savings details',group_bank_account:'group bank account',group_bank_details:'banking details',group_id_proof_checked:'member identity documents',group_id_proof_details:'identity document observations',group_internal_loan:'internal loan activity',group_loan_details:'loan details',group_blood_relation:'relationships among members',group_blood_relation_details:'relationship details',group_negative_observation:'adverse observations',group_negative_details:'details of adverse observations'};
 const excluded=new Set(['visit_address','document_visit_address','address','office_address','business_address','residence_address','person_met','meet_person','person_designation','designation','cooperation','non_cooperation_reason','verification_result','result']);
 const entries=Object.entries(values||{}).filter(([key,value])=>!key.startsWith('_')&&!excluded.has(key)&&!/^document_\\d+_/.test(key)&&clean(value));
 const addObservation=(key,value)=>{const label=labels[key]||key.replace(/_/g,' ').toLowerCase(),v=clean(value);if(!v)return;if(/neighbou?r|feedback|colleague/i.test(key)){parts.push('Our team made local enquiries and received the following feedback: '+v+'.');return;}if(/stock|staff|building|sign_board|house|office_setup|operational|attendance|presence|structure|activity|setup|premises/i.test(key)){parts.push('During the visit, our team observed '+label+' as '+v+'.');return;}if(/check|proof|document|register|license|licence|original|system|authority|id_/i.test(key)){parts.push('Our team checked '+label+' and recorded '+v+'.');return;}if(/name|address|designation|relationship|duration|stay|salary|turnover|profit|employment|result|match|correct|status|date|pincode|pin_code|member|group_/i.test(key)){parts.push('During the verification, our team confirmed or recorded '+label+' as '+v+'.');return;}parts.push('Our team also noted '+label+' as '+v+'.');};
 if(type==='Document Verification'){
  const names=Array.isArray(values._document_names)?values._document_names:[];
  const indexes=[...new Set(Object.keys(values||{}).map(k=>k.match(/^document_(\\d+)_(.+)$/)).filter(Boolean).map(m=>Number(m[1])))].sort((a,b)=>a-b);
  for(const i of indexes){const get=field=>clean(values['document_'+i+'_'+field]),name=clean(names[i])||('Document '+(i+1));parts.push('Our team examined the '+name+(get('document_number')?' bearing document number '+get('document_number'):'')+(get('issuing_authority')?' issued by '+get('issuing_authority'):'')+'.');if(get('visit_address'))parts.push('The visit was carried out at '+get('visit_address')+'.');if(get('meet_person'))parts.push('During the visit, our team met '+get('meet_person')+(get('designation')?', whose designation was '+get('designation'):'')+'.');if(get('cooperation').toLowerCase()==='yes')parts.push('The person met cooperated with our field team and provided the required information.');else if(get('cooperation').toLowerCase()==='no')parts.push('The person met did not cooperate with our field team'+(get('non_cooperation_reason')?' because '+get('non_cooperation_reason'):'')+'.');const docLabels={issue_date:'issue date',expiry_date:'expiry date',person_statement:'information shared by the person',original_seen:'original document check',system_check:'system/database check',information_match:'match with available records',customer_name_match:'applicant name match',address_match:'address match',genuineness:'document genuineness assessment',authority_contacted:'contact with the issuing authority',authority_contact_details:'response from the issuing authority',discrepancies:'discrepancies or adverse observations',person_remarks:'additional remarks',result:'verification result'};Object.entries(docLabels).forEach(([field,label])=>{const value=get(field);if(value)parts.push('Our team recorded '+label+' as '+value+'.');});}
 }else entries.forEach(([key,value])=>addObservation(key,value));
 if(clean(values.cooperation).toLowerCase()==='yes')parts.push('The person met during the visit cooperated with our field team.');else if(clean(values.cooperation).toLowerCase()==='no')parts.push('The person met during the visit did not cooperate with our field team'+(clean(values.non_cooperation_reason)?' because '+clean(values.non_cooperation_reason):'')+'.');
 if(clean(values._remarks))parts.push('Our field team further reported: '+clean(values._remarks)+'.');
 if(clean(values.verification_result||values.result))parts.push('Based on the field observations, the verification result was recorded as '+clean(values.verification_result||values.result)+'.');
 return parts.join(' ').replace(/\\s+/g,' ').trim();
}
function generateSupervisorReviewNarrative(type,entries,caseDetails={}){
 const clean=(entries||[]).filter(x=>x.value!==null&&x.value!==undefined&&String(x.value).trim()!=='').map(x=>({label:String(x.label||'').replace(/[?:]+$/,'').trim(),value:String(x.value).trim().replace(/\\s+/g,' ')})).filter(x=>x.value);
 if(!clean.length)return '';
 const verification=String(type||'Field Verification').trim();
 const clauses=[];
 const get=re=>clean.find(x=>re.test(x.label.toLowerCase()))?.value||'';
 const sentence=v=>{const t=String(v||'').trim().replace(/[.]+$/,'');return t?(/[.!?]$/.test(t)?t:t+'.'):'';};
 const yes=v=>/^(yes|correct|available|checked|present|true|verified)$/i.test(String(v||'').trim());
 const no=v=>/^(no|incorrect|not available|not checked|absent|false|not verified)$/i.test(String(v||'').trim());
 const teamIntro={
  'Residence Verification':'Our field team visited the applicant’s stated residential address to conduct the residence verification.',
  'Address Verification':'Our field team visited the address provided for the applicant and carried out the address verification.',
  'Business Verification':'Our field team visited the stated business premises to verify the business and its activities.',
  'Office Verification':'Our field team visited the stated office premises to verify the organisation and employment-related details.',
  'Employee Verification':'Our field team visited the stated workplace to verify the employee and employment details.',
  'Document Verification':'Our field team conducted a field visit to examine and verify the submitted document details.',
  'SLI / Group Verification':'Our field team visited the group’s stated meeting location to verify its activities, members and records.'
 };
 clauses.push(teamIntro[verification]||('Our field team visited the concerned location to carry out the '+verification.toLowerCase()+'.'));
 const location=get(/visit address|visited address|full address|office address|business address|residential address|location visited/);
 if(location)clauses.push('The visit was conducted at '+location+'.');
 const person=get(/meet person|person met|whom did you meet/),designation=get(/designation|position of person/);
 if(person)clauses.push('During the visit, our team met '+person+(designation?', who was identified as '+designation:'')+'.');
 const handled=new Set();
 const add=(pattern,fn)=>{const x=clean.find(e=>pattern.test(e.label.toLowerCase()));if(x){handled.add(x);const p=fn(x.value);if(p)clauses.push(p);}};
 if(/sli|group/i.test(verification)){
  const groupName=caseDetails.group_name||get(/group name/);
  if(groupName)clauses.push('The verification was carried out for the group named '+groupName+'.');
  const members=Array.isArray(caseDetails.group_people)?caseDetails.group_people:[];
  if(members.length)clauses.push('The group records made available to our team listed '+members.length+' members. The team reviewed the member details as part of the field verification.');
  add(/how many.*present|members.*present/,v=>'During the visit, '+v+' group member(s) were present.');
  add(/how many.*absent|members.*absent/,v=>'A total of '+v+' group member(s) were unavailable during the visit.');
  add(/names.*present|present members/,v=>'The members present during the visit were '+v+'.');
  add(/names.*absent|absent members/,v=>'The members who were unavailable were '+v+'.');
  add(/reason.*absen|absen.*reason/,v=>'The reason provided for their absence was '+v+'.');
  add(/address.*provided.*correct|is the address.*correct/,v=>yes(v)?'Our team checked the group address and found it consistent with the address provided.':no(v)?'The group address did not match the details initially provided.':'The group address was recorded as '+v+'.');
  add(/correct full address|actual address/,v=>'The address confirmed by our team was '+v+'.');
  add(/identity proofs.*personally|id proof.*checked/,v=>yes(v)?'The identity documents of the members were checked by our team.':no(v)?'The members’ identity documents could not be checked during the visit.':'The identity document check was recorded as '+v+'.');
  add(/which members.*id|id proof.*details|discrepancies/,v=>'The related identity-document observations were '+v+'.');
  add(/blood relationship/,v=>yes(v)?'A blood relationship among the group members was reported.':no(v)?'No blood relationship among the group members was reported.':'The relationship information collected was '+v+'.');
  add(/blood relation.*details|relationships.*described/,v=>'The relationship details provided were '+v+'.');
  add(/negative.*suspicious|suspicious.*observation/,v=>yes(v)?'Our team recorded a negative or suspicious observation during the verification.':no(v)?'No negative or suspicious observation was reported by the field team.':'The observation was recorded as '+v+'.');
  add(/negative observation.*recorded|suspicious.*details|inconsistent.*details/,v=>'The details of the observation were '+v+'.');
 }
 const remaining=clean.filter(x=>!handled.has(x)&&!(/visit address|visited address|full address|office address|business address|residential address|location visited|meet person|person met|whom did you meet|^designation$|position of person/i.test(x.label)));
 remaining.forEach(x=>{
  const l=x.label.toLowerCase(),v=x.value;
  if(/neighbou?r|local feedback|colleague feedback/.test(l)){clauses.push('Our field team also made local enquiries. The feedback received from neighbours or nearby persons was '+v+'.');return;}
  if(/stock|inventory/.test(l)){clauses.push('During the visit, our team observed the stock available at the premises as '+v+'.');return;}
  if(/staff|employee count|workforce/.test(l)){clauses.push('The staff availability and strength observed or reported at the premises were '+v+'.');return;}
  if(/building|house|premises|office setup|structure/.test(l)){clauses.push('Our team observed the building and premises to be '+v+'.');return;}
  if(/sign.?board/.test(l)){clauses.push('The signboard observation made during the visit was '+v+'.');return;}
  if(/turnover/.test(l)){clauses.push('The annual business turnover stated during the visit was '+v+'.');return;}
  if(/profit/.test(l)){clauses.push('The profit margin stated for the business was '+v+'.');return;}
  if(/stay|residen|since when|period of occupation/.test(l)){clauses.push('The period of residence or occupation stated to our team was '+v+'.');return;}
  if(/earning member/.test(l)){clauses.push('The earning member details collected during the visit were '+v+'.');return;}
  if(/family|member details/.test(l)){clauses.push('The family and member details shared with our team were '+v+'.');return;}
  if(/document|proof|register|licen[cs]e|original|identity|id proof/.test(l)){clauses.push('Our team examined the relevant documents and recorded the following observation: '+v+'.');return;}
  if(/address|pin code|pincode|location/.test(l)){clauses.push('The address details checked or collected by our team were '+v+'.');return;}
  if(/business name/.test(l)){clauses.push('The business visited was identified as '+v+'.');return;}
  if(/nature of business/.test(l)){clauses.push('The business activity carried out at the premises was described as '+v+'.');return;}
  if(/relationship/.test(l)){clauses.push('The relationship of the person met with the applicant was recorded as '+v+'.');return;}
  if(/designation|position/.test(l)){clauses.push('The designation of the person met was recorded as '+v+'.');return;}
  if(/verification result|verification mark|outcome/.test(l)){clauses.push('The verification outcome recorded by the field team was '+v+'.');return;}
  if(/cooperat/.test(l)){clauses.push(yes(v)?'The person met during the visit cooperated with our field team.':no(v)?'The person met during the visit did not cooperate with our field team.':'The cooperation observed during the visit was recorded as '+v+'.');return;}
  const natural=l.replace(/^please\\s+/i,'').replace(/^what (is|are|was|were|type|details|feedback)\\s+/i,'').replace(/[?:]+$/,'').trim();
  clauses.push('Our team also recorded that '+natural+' was '+v+'.');
 });
 const cooperation=get(/cooperat/);
 if(cooperation&&!clean.some(x=>/cooperat/i.test(x.label)))clauses.push(yes(cooperation)?'The person met during the visit cooperated with our field team.':no(cooperation)?'The person met during the visit did not cooperate with our field team.':'The cooperation status was recorded as '+cooperation+'.');
 const remarks=get(/verifier remarks|field remarks|additional remarks|observations and remarks/);
 if(remarks)clauses.push('Our field team added the following remarks: '+remarks+'.');
 const result=get(/verification result|verification mark|final result/);
 if(result)clauses.push('Based on the observations made during the visit, the field verification result was recorded as '+result+'.');
 return clauses.filter(Boolean).join(' ').replace(/\\s+/g,' ').trim();
}
function getCaseAddFields(type){
 const common=[['customer_name',type==='Employee Verification'?'Employee Name':'Customer / Applicant Name','Enter full name','text',true],['phone_number','Contact Phone Number','Enter 10-digit mobile number','tel',true],['address','Full Address with PIN Code','Enter complete address with PIN code','textarea',true]];
 const specific={
  'Address Verification':[['address_type','Address to Verify','Current / Permanent / Office / Business','text',true],['address_landmark','Nearby Landmark','Enter a nearby landmark','text',false]],
  'Residence Verification':[['father_name','Father / Spouse Name','Enter father or spouse name','text',false],['residence_type','Residence Type','Owned / Rented / Employer Provided','text',true],['stay_from','Staying at this Address Since','Enter month and year / duration','text',true],['residence_landmark','Nearby Landmark','Enter a nearby landmark','text',false]],
  'Business Verification':[['business_name','Business / Trade Name','Enter business name','text',true],['nature_of_business','Nature of Business','Describe products or services','textarea',true],['business_owner','Owner / Proprietor Name','Enter owner name','text',false]],
  'Office Verification':[['office_name','Office / Organization Name','Enter office name','text',true],['office_designation','Employee Designation','Enter designation','text',true],['office_contact_person','Office Contact Person','Enter contact person name','text',false]],
  'Employee Verification':[['father_name','Father Name','Enter father name','text',false],['organization_name','Employer / Organization Name','Enter organization name','text',true],['employee_designation','Employee Designation','Enter designation','text',true]],
  'Document Verification':[['father_name','Father / Spouse Name','Enter father or spouse name','text',false],['document_reference','Document Reference / Number','Enter document reference if available','text',false]],
  'Identity / KYC Verification':[['father_name','Father / Spouse Name','Enter father or spouse name','text',false],['date_of_birth','Date of Birth','Select date of birth','date',false],['identity_document_type','Identity Document Type','Aadhaar / PAN / Voter ID / Passport / Driving Licence','text',true],['identity_document_number','Document Number (masked where possible)','Enter document number','text',false]],
  'Income Verification':[['income_source','Income Source','Salary / Business / Pension / Agriculture / Other','text',true],['employer_or_business','Employer / Business Name','Enter source name','text',false],['monthly_income_claimed','Declared Monthly Income','Enter amount in INR','number',true],['income_period','Income Period','Monthly / Annual','text',true],['income_documents','Income Documents Submitted','Salary Slip / Bank Statement / ITR / Form 16','textarea',false]],
  'Education Verification':[['institution_name','School / College / University','Enter institution name','text',true],['qualification','Qualification / Course','Enter degree, diploma or certificate','text',true],['roll_registration_number','Roll / Registration Number','Enter roll or registration number','text',false],['passing_year','Year of Passing','YYYY','number',true],['course_duration','Course Duration','Enter start and end year','text',false]],
  'Tele Verification':[['alternate_phone','Alternate Contact Number','Enter alternate number if available','tel',false],['best_call_time','Preferred Call Time','Enter suitable time','text',false],['call_purpose','Purpose of Tele Verification','Enter the points to confirm','textarea',true],['reference_contact','Reference Person / Relationship','Enter reference name and relation','text',false]],
  'Reference Verification':[['reference_name','Reference Person Name','Enter full name','text',true],['reference_relationship','Relationship with Applicant','Manager / Colleague / Neighbour / Relative / Other','text',true],['reference_organization','Reference Organization','Enter organization if applicable','text',false],['reference_phone','Reference Contact Number','Enter reference phone','tel',true],['reference_address','Reference Address','Enter reference address','textarea',false]],
  'Guarantor Verification':[['guarantor_name','Guarantor Full Name','Enter guarantor name','text',true],['guarantor_relationship','Relationship with Applicant','Enter relationship','text',true],['guarantor_occupation','Guarantor Occupation','Enter occupation','text',false],['guarantor_income','Guarantor Declared Income','Enter amount in INR','number',false],['guarantor_id_type','Guarantor ID Proof Type','Enter ID type','text',false]],
  'Property Verification':[['property_type','Property Type','Residential / Commercial / Land / Flat / Other','text',true],['property_owner','Owner Name','Enter owner name','text',true],['property_area','Property Area / Size','Enter area and unit','text',false],['property_document','Property Document Details','Sale deed / Tax receipt / Mutation / Other','textarea',false],['property_value','Declared Property Value','Enter amount in INR','number',false]],
  'Vehicle Verification':[['vehicle_type','Vehicle Type','Two-wheeler / Car / Commercial / Other','text',true],['vehicle_registration','Registration Number','Enter vehicle registration number','text',true],['vehicle_make_model','Make and Model','Enter make and model','text',true],['vehicle_owner','Registered Owner Name','Enter registered owner','text',false],['vehicle_chassis_last4','Chassis Number (last 4 digits only)','Enter last 4 digits','text',false],['vehicle_engine_last4','Engine Number (last 4 digits only)','Enter last 4 digits','text',false]],
  'Loan / Asset Verification':[['loan_type','Loan Type','Personal / Home / Vehicle / Business / Education / Other','text',true],['loan_account_reference','Loan / Application Reference','Enter reference number','text',false],['asset_type','Asset / End-use Type','Enter asset or purpose','text',true],['seller_or_supplier','Seller / Supplier Name','Enter seller or supplier','text',false],['invoice_reference','Invoice / Purchase Reference','Enter invoice reference','text',false],['loan_amount','Proposed Loan Amount','Enter amount in INR','number',false]]
 };
 if(type==='SLI / Group Verification')return [];
 return [...common,...(specific[type]||[])];
}
function getVerificationFields(type){
 // Keep only the visit/call context common to a case. The actual verification
 // questions below are specific to each selected verification type.
 const common=type==='Tele Verification'?[
  ['call_number_dialled','Which phone number did you call?']
 ]:[
  ['visit_address','Which exact location / address did you visit?'],
  ['person_met','Whom did you meet? Enter the person’s name.'],
  ['cooperation','Did the person cooperate during verification?']
 ];
 const fields={
  'SLI / Group Verification':[
   ['group_name_confirmed','What is the full name of the group / SLI?'],
   ['group_purpose','What is the main purpose / activity of this group?'],
   ['group_formation_date','When was the group formed?'],
   ['group_leader_name','Who is the group leader / president?'],
   ['group_leader_designation','What is the role of the group leader?'],
   ['group_total_members','How many members are registered in the group?'],
   ['group_present_count','How many registered members were physically present?'],
   ['group_absent_count','How many registered members were absent?'],
   ['group_present_names','Enter the names of members present during the visit.'],
   ['group_absent_names','Enter the names of members who were absent.'],
   ['group_absent_reason','Why were any members absent?'],
   ['group_address_correct','Is the group meeting address the same as the address provided?'],
   ['group_correct_address','If not, provide the correct full group address.'],
   ['group_meeting_regular','Does the group conduct meetings regularly?'],
   ['group_meeting_details','State the meeting frequency, last meeting date and place.'],
   ['group_minutes_record','Was the meeting register / minutes book checked?'],
   ['group_savings_activity','Does the group maintain regular savings / financial transactions?'],
   ['group_savings_details','Describe the savings amount, frequency and transaction records checked.'],
   ['group_bank_account','Does the group operate a bank account in its group name?'],
   ['group_bank_details','Record the bank name and account operation details (do not enter full account number).'],
   ['group_id_proof_checked','Were the available members’ identity proofs checked?'],
   ['group_id_proof_details','Mention whose ID proofs were checked and any mismatch found.'],
   ['group_internal_loan','Does the group provide loans to its members?'],
   ['group_loan_details','Describe the loan / repayment records checked, if applicable.'],
   ['group_blood_relation','Are any group members related to one another?'],
   ['group_blood_relation_details','Specify the members and their relationship, if any.'],
   ['group_negative_observation','Was any irregularity, dispute or suspicious activity noticed?'],
   ['group_negative_details','Describe the irregularity, dispute or adverse observation.']
  ],
  'Business Verification':[
   ['business_name','What is the business / trade name displayed at the premises?'],
   ['nature_of_business','What products are sold or services are provided?'],
   ['business_operational','Was the business open and actively operating at the time of visit?'],
   ['business_owner_name','Who is the owner / proprietor / partner of the business?'],
   ['business_ownership','Is the premises owned, rented or leased?'],
   ['business_age','Since when has this business operated at this location?'],
   ['stock','What type and approximate quantity of stock was physically observed?'],
   ['staff','How many employees were present and what work do they perform?'],
   ['building_details','Describe the shop / business premises, area and physical condition.'],
   ['sign_board','Was a permanent business signboard visible?'],
   ['business_license','Was the trade licence / registration certificate checked?'],
   ['business_license_details','Record licence type, issuing authority and validity, if checked.'],
   ['annual_turnover','What annual turnover was stated by the owner?'],
   ['profit_margin','What approximate monthly / annual profit was stated?'],
   ['business_address_pincode','Confirm the complete business address with PIN code.'],
   ['business_activity_evidence','What physical evidence of ongoing business activity was observed?'],
   ['neighbor_feedback','What did nearby shopkeepers / neighbours say about this business?']
  ],
  'Residence Verification':[
   ['residence_type','Is the house owned, rented or provided by the employer?'],
   ['stay_from','Since when has the customer been living at this residence?'],
   ['house_details','Describe the house type, construction and present condition.'],
   ['house_floor_room','How many floors and rooms are in the residence?'],
   ['family_members','List the family members who normally live at this address.'],
   ['earning_member','Who are the earning members and what are their occupations?'],
   ['customer_presence','Was the customer personally present at the residence?'],
   ['residence_address_confirmed','Does the customer actually reside at the given address?'],
   ['residence_nameplate','Was the customer / family name displayed on a nameplate, letterbox or utility record?'],
   ['address_pin_code','Confirm the complete residential address with PIN code.'],
   ['residence_landmark','Mention a nearby landmark to identify the residence.'],
   ['neighbour_feedback','What did neighbours / local persons confirm about the customer’s residence and stay?']
  ],
  'Address Verification':[
   ['address_type','Which address was verified: current, permanent, office, business or other?'],
   ['address_occupancy','Who currently occupies or uses this address?'],
   ['address_occupancy_status','Was the premises occupied, locked, vacant or not traceable?'],
   ['address_residence_type','Is the property owned, rented, leased or otherwise occupied?'],
   ['address_stay_duration','Since when has the customer been associated with this address?'],
   ['address_structure','Describe the building, floor, premises and surrounding area.'],
   ['address_correct','Does the visited location exactly match the address provided in the case?'],
   ['address_correct_details','If it does not match, enter the actual address and explain the difference.'],
   ['address_person_confirmation','Did the occupant / responsible person confirm the customer’s address association?'],
   ['address_landmark','Mention the landmark and how you identified the exact location.'],
   ['address_neighbour_feedback','What did neighbours, security or local persons confirm about this address?']
  ],
  'Office Verification':[
   ['office_name','What is the full registered / displayed name of the office or organization?'],
   ['office_operational','Was the office open and functioning during the visit?'],
   ['office_setup','Describe the office setup, workstations, departments and activities observed.'],
   ['office_sign_board','Was the organization’s signboard displayed at the building / office?'],
   ['office_since','Since when has the office been operating at this location?'],
   ['office_staff','How many employees were present during the visit?'],
   ['office_building','Describe the building, floor, office number and access to the premises.'],
   ['office_employee_role','What designation and duties does the customer perform in this office?'],
   ['office_employment_proof','Was an employee ID card / appointment letter / attendance record checked?'],
   ['office_address_pin','Confirm the complete office address with PIN code.'],
   ['office_hr_confirmation','Did HR / an authorized manager confirm the customer’s employment?'],
   ['office_hr_details','Record the confirming person’s name, designation and confirmation.'],
   ['office_salary_confirmation','Was the customer’s salary / employment status confirmed by an authorized person?'],
   ['office_neighbour_feedback','What did building security or nearby offices confirm about this organization?']
  ],
  'Employee Verification':[
   ['organization_name','What is the full name and address of the employer / organization?'],
   ['employee_name_confirmed','What is the employee’s full name as confirmed by the employer?'],
   ['employee_present','Was the employee present at the workplace during the visit?'],
   ['employee_designation','What is the employee’s designation / job title?'],
   ['employment_type','Is the employment permanent, contractual, temporary or probationary?'],
   ['joining_date','What is the employee’s date of joining?'],
   ['employee_department','Which department / section does the employee work in?'],
   ['employee_work_details','Describe the employee’s actual duties and work responsibilities.'],
   ['salary_confirmed','Was the stated salary / income confirmed by an authorized person?'],
   ['salary_details','Enter the salary / payment frequency confirmed, if available.'],
   ['employee_id_checked','Was the employee ID card / appointment proof checked?'],
   ['employee_attendance','Was the attendance / employee register checked?'],
   ['employee_supervisor_details','Who confirmed the employment? Enter name and designation.'],
   ['employee_workplace_address','Confirm the complete workplace address with PIN code.'],
   ['employee_colleague_feedback','What did HR / supervisor / colleagues confirm about the employee?']
  ],
  'Document Verification':[],
  'Identity / KYC Verification':[
   ['identity_person_match','Does the person physically match the submitted identity document photograph?'],
   ['identity_name_match','Does the name match the case details and supporting documents?'],
   ['identity_dob_match','Does the date of birth match the submitted proof?'],
   ['identity_document_original','Was the original identity document seen?'],
   ['identity_document_condition','Describe document condition, visible alterations or discrepancies.'],
   ['identity_address_match','Does the identity document address match the address stated in the case?'],
   ['identity_other_proof','Was any second identity proof cross-checked? Mention type only; do not record full sensitive numbers.']
  ],
  'Income Verification':[
   ['income_employer_confirmed','Was the income source confirmed by an authorized person / record?'],
   ['income_person_designation','Enter the name and designation of the person who confirmed income.'],
   ['income_period_confirmed','Which income period was verified?'],
   ['income_amount_confirmed','What income amount was confirmed and on what basis?'],
   ['income_documents_checked','Which supporting income documents were checked?'],
   ['income_bank_credits','Were corresponding bank credits / payment entries seen? Record only relevant dates and amounts.'],
   ['income_consistency','Were the income details consistent across the documents and statements?'],
   ['income_discrepancy','Describe any mismatch or discrepancy.']
  ],
  'Education Verification':[
   ['institution_exists','Does the institution exist at the stated address?'],
   ['institution_recognized','Was the institution / board / university authority identified?'],
   ['student_record_found','Could the student record be confirmed by an authorized source?'],
   ['qualification_confirmed','Was the stated qualification / course confirmed?'],
   ['education_enrolment_period','Confirm admission and completion period.'],
   ['education_result','Was the result / certificate status confirmed?'],
   ['education_authority_name','Name and designation of the person / office providing confirmation.'],
   ['education_discrepancy','Describe any discrepancy or inability to verify.']
  ],
  'Tele Verification':[
   ['call_date_time','Record date and time of call.'],
   ['call_answered','Was the call answered by the intended person?'],
   ['caller_identity_confirmed','How was the respondent identity confirmed?'],
   ['call_questions_confirmed','Which case details were confirmed during the call?'],
   ['call_response_summary','Summarize the respondent answers accurately.'],
   ['call_callback_status','Was a callback / alternate number check required and completed?'],
   ['call_discrepancy','Record any mismatch, refusal or call-related issue.']
  ],
  'Reference Verification':[
   ['reference_identity_confirmed','How was the reference person identity confirmed?'],
   ['reference_relationship_confirmed','Did the reference confirm their relationship with the applicant?'],
   ['reference_acquaintance_duration','How long has the reference known the applicant?'],
   ['reference_details_confirmed','Which applicant details did the reference independently confirm?'],
   ['reference_reputation','What factual feedback did the reference provide?'],
   ['reference_contact_method','Was the reference met in person or contacted by phone?'],
   ['reference_discrepancy','Record any inconsistency or concern without assumptions.']
  ],
  'Guarantor Verification':[
   ['guarantor_identity_match','Does the guarantor match the submitted identity proof?'],
   ['guarantor_relationship_confirmed','Was the relationship with the applicant confirmed?'],
   ['guarantor_address_confirmed','Does the guarantor reside at the stated address?'],
   ['guarantor_occupation_confirmed','Was the guarantor occupation / business confirmed?'],
   ['guarantor_income_confirmed','Was the declared income supported by evidence?'],
   ['guarantor_consent','Did the guarantor understand and consent to the guarantee?'],
   ['guarantor_document_checked','Which relevant guarantor documents were checked?']
  ],
  'Property Verification':[
   ['property_location_match','Does the property location match the supplied address and description?'],
   ['property_exists','Was the property physically located and identified?'],
   ['property_occupancy','Who occupies or uses the property?'],
   ['property_boundary_area','Describe visible boundaries, area and access.'],
   ['property_owner_confirmed','Was ownership / possession supported by documents or authorized confirmation?'],
   ['property_neighbour_feedback','What did neighbours / local sources confirm about the property?'],
   ['property_condition','Describe the visible condition and construction status.'],
   ['property_dispute_observation','Were any visible disputes, encroachments or adverse observations reported?'],
   ['property_photos_taken','Were permitted property photographs captured?']
  ],
  'Vehicle Verification':[
   ['vehicle_registration_match','Does the registration plate match the submitted registration details?'],
   ['vehicle_make_model_match','Do the make, model and colour match the case details?'],
   ['vehicle_chassis_match','Were the permitted chassis details checked and found matching?'],
   ['vehicle_engine_match','Were the permitted engine details checked and found matching?'],
   ['vehicle_physical_condition','Describe the visible vehicle condition.'],
   ['vehicle_location_confirmed','Where was the vehicle physically inspected?'],
   ['vehicle_rc_seen','Was the original / authorized RC record seen?'],
   ['vehicle_owner_confirmed','Was the registered owner identity confirmed?'],
   ['vehicle_discrepancy','Describe any mismatch or issue observed.']
  ],
  'Loan / Asset Verification':[
   ['asset_physically_seen','Was the financed asset physically seen?'],
   ['asset_location_confirmed','Where was the asset located at the time of visit?'],
   ['asset_identity_match','Do make, model, serial / registration details match the invoice or application?'],
   ['asset_supplier_confirmed','Was the seller / supplier independently contacted or met?'],
   ['asset_invoice_checked','Was the original invoice / quotation checked?'],
   ['asset_delivery_status','Was the asset delivered, installed or in use?'],
   ['asset_end_use_confirmed','Does the observed end-use match the stated loan purpose?'],
   ['asset_photos_taken','Were permitted asset photographs captured?'],
   ['asset_discrepancy','Describe any mismatch or adverse observation.']
  ]
 };
 if(type==='Document Verification')return [];
 return [...common,...(fields[type]||[['observations','Describe the observations specific to this verification.']])];
}
async function saveGeneratedPdf(pdf,fileName){
 if(Capacitor.isNativePlatform()){
  const dataUri=pdf.output('datauristring');
  const base64=dataUri.split(',')[1];
  if(!base64)throw new Error('Could not prepare the PDF file.');
  const saved=await Filesystem.writeFile({path:fileName,data:base64,directory:Directory.Cache,recursive:true});
  await Share.share({title:fileName,text:'PAL VERIFY PDF document',files:[saved.uri],dialogTitle:'Save or share PDF'});
  return;
 }
 // Generate a real PDF Blob, then use Android/iOS share sheet when supported.
 const blob=pdf.output('blob');
 if(!(blob instanceof Blob)||blob.size===0)throw new Error('The PDF was generated empty. Please try again.');
 const file=new File([blob],fileName,{type:'application/pdf'});
 if(navigator.canShare?.({files:[file]})&&navigator.share){
  try{await navigator.share({files:[file],title:fileName,text:'PAL VERIFY PDF report'});return}
  catch(shareError){if(shareError?.name==='AbortError')return;console.warn('Native file share unavailable; trying browser download.',shareError)}
 }
 const objectUrl=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=objectUrl;
 link.download=fileName;
 link.setAttribute('download',fileName);
 link.rel='noopener';
 link.style.position='fixed';
 link.style.left='-9999px';
 document.body.appendChild(link);
 try{
  link.click();
  // Keep the Blob URL alive long enough for Android download managers.
  window.setTimeout(()=>URL.revokeObjectURL(objectUrl),120000);
 }finally{link.remove()}
}
function getFindingEntries(value){
 if(typeof value==='string'){try{value=JSON.parse(value)}catch{return [['Details',value]]}}
 return value&&typeof value==='object'&&!Array.isArray(value)?Object.entries(value):[];
}
class AppErrorBoundary extends React.Component{
 constructor(props){super(props);this.state={hasError:false,error:null}}
 static getDerivedStateFromError(error){return {hasError:true,error}}
 componentDidCatch(error,info){console.error('PAL VERIFY render error:',error,info)}
 render(){if(this.state.hasError)return <main className="auth"><section className="auth-card"><div className="brand"><img className="logo-img" src={import.meta.env.BASE_URL+"pal-verify-user-logo.jpg?v=20261228-2"} alt="PAL VERIFY Eagle Logo"/> PAL VERIFY</div><h1>Something went wrong</h1><p className="error">The dashboard could not be displayed. Your account data has not been deleted.</p><p className="muted" style={{overflowWrap:'anywhere',fontSize:12}}>{this.state.error?.message||'Unexpected display error'}</p><button className="primary wide" onClick={()=>window.location.reload()}>Reload PAL VERIFY</button></section></main>;return this.props.children}
}
async function addGpsWatermark(file){
 if(!navigator.geolocation)throw new Error('GPS location is not supported on this device.');
 const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,()=>reject(new Error('GPS permission/location unavailable. Please enable Location and try again.')),{enableHighAccuracy:true,timeout:20000,maximumAge:0}));
 const objectUrl=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Could not read the selected photo.'));image.src=objectUrl;});
  // Resize large phone-camera images before watermarking to avoid Android
  // WebView memory pressure/reload when returning from the native camera.
  const sourceWidth=img.naturalWidth||img.width,sourceHeight=img.naturalHeight||img.height;
  if(!sourceWidth||!sourceHeight)throw new Error('Captured photo has invalid dimensions. Please take the photo again.');
  const maxDimension=1800,resize=Math.min(1,maxDimension/Math.max(sourceWidth,sourceHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(sourceWidth*resize));
  canvas.height=Math.max(1,Math.round(sourceHeight*resize));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('Could not prepare the GPS photo on this device.');
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const scale=Math.max(1,canvas.width/1100),pad=24*scale,line=36*scale;
  const lat=position.coords.latitude.toFixed(6),lon=position.coords.longitude.toFixed(6);
  const accuracy=Math.round(position.coords.accuracy||0),stamp=new Date().toLocaleString();
  const lines=['PAL VERIFY · GPS VERIFIED PHOTO','Lat: '+lat+'  |  Long: '+lon,'Accuracy: ±'+accuracy+' m','Date & Time: '+stamp];
  const height=pad*2+line*lines.length;
  ctx.fillStyle='rgba(0,0,0,0.68)';ctx.fillRect(0,canvas.height-height,canvas.width,height);
  ctx.fillStyle='#fff';ctx.font='700 '+(23*scale)+'px Arial';ctx.textBaseline='top';
  lines.forEach((text,index)=>ctx.fillText(text,pad,canvas.height-height+pad+line*index,canvas.width-pad*2));
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92));
  if(!blob)throw new Error('Could not prepare GPS photo.');
  const base=file.name.replace(/\\.[^.]+$/,'')||'gps-photo';
  return new File([blob],base+'-gps.jpg',{type:'image/jpeg',lastModified:Date.now()});
 }finally{URL.revokeObjectURL(objectUrl);}
}
function App(){
 useEffect(()=>{document.documentElement.dataset.theme='light';try{localStorage.removeItem('pal-verify-theme')}catch{}},[]);
 const [authReady,setAuthReady]=useState(false);
 const [session,setSession]=useState(null),[profile,setProfile]=useState(null),[page,setPage]=useState('Dashboard'),[notifications,setNotifications]=useState([]),[showNotifications,setShowNotifications]=useState(false),[selectedCompanyId,setSelectedCompanyId]=useState(null),[cases,setCases]=useState([]),[users,setUsers]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[fieldReportMessage,setFieldReportMessage]=useState(''),[authMode,setAuthMode]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[newPassword,setNewPassword]=useState(''),[recovery,setRecovery]=useState(false),[pendingConfirmation,setPendingConfirmation]=useState(false),[role,setRole]=useState('company'),[passcode,setPasscode]=useState(''),[query,setQuery]=useState(''),[dashboardStatusFilter,setDashboardStatusFilter]=useState('All'),[reportSearch,setReportSearch]=useState(''),[showForm,setShowForm]=useState(false),[assignTarget,setAssignTarget]=useState(null),[assignSupervisorTarget,setAssignSupervisorTarget]=useState(null),[selectedSupervisorId,setSelectedSupervisorId]=useState(''),[selectedVerifierId,setSelectedVerifierId]=useState(''),[showUserForm,setShowUserForm]=useState(false),[selectedReportCase,setSelectedReportCase]=useState(null),[selectedCaseDetails,setSelectedCaseDetails]=useState(null),[selectedCasePhotoUrls,setSelectedCasePhotoUrls]=useState([]),[reportFields,setReportFields]=useState({}),[reportRemarks,setReportRemarks]=useState(''),[reportPhotos,setReportPhotos]=useState([]),[fieldReports,setFieldReports]=useState([]),[caseReturnReasons,setCaseReturnReasons]=useState({}),[selectedViewReport,setSelectedViewReport]=useState(null),[finalStatus,setFinalStatus]=useState(''),[supervisorRemarks,setSupervisorRemarks]=useState(''),[supervisorReviewDrafts,setSupervisorReviewDrafts]=useState({}),[userForm,setUserForm]=useState({full_name:'',email:'',password:'',role:'verifier',company_code:''}),[mobile,setMobile]=useState(false),[returningCase,setReturningCase]=useState(null),[returningVerificationType,setReturningVerificationType]=useState(''),[returnReasonDraft,setReturnReasonDraft]=useState(''),[returnTarget,setReturnTarget]=useState('supervisor'),[showProfileForm,setShowProfileForm]=useState(false),[profileForm,setProfileForm]=useState({full_name:'',company_name:'',company_email:'',company_phone:''}),[employeeIdDraft,setEmployeeIdDraft]=useState({}),[editingEmployeeId,setEditingEmployeeId]=useState(null),[editingProfileUser,setEditingProfileUser]=useState(null),[adminProfileForm,setAdminProfileForm]=useState({full_name:'',company_name:'',designation:'',employee_id:'',user_id:'',address:'',phone:''}),[adminEmployeePhoto,setAdminEmployeePhoto]=useState(null),[adminEmployeePhotoPreview,setAdminEmployeePhotoPreview]=useState('');
 const [profilePhotoUrl,setProfilePhotoUrl]=useState('');
 const [showIdCardPreview,setShowIdCardPreview]=useState(false);
 const [savedReportSections,setSavedReportSections]=useState({});
 const [reportSectionPhotos,setReportSectionPhotos]=useState({});
 const [reportSectionRemarks,setReportSectionRemarks]=useState({});
 const [savedReportSectionData,setSavedReportSectionData]=useState({});
 const [selectedTypeVerifierIds,setSelectedTypeVerifierIds]=useState({});
  const reportDraftRestoredRef=useRef(false);
 const previousCasesRef=useRef(null);
 const previousReturnsRef=useRef(null);
 const previousReportsRef=useRef(null);
 const notificationWrapRef=useRef(null);
 const pageHistoryRef=useRef([]);
 const previousPageRef=useRef(page);
 const backStateRef=useRef({});
 backStateRef.current={session,page,mobile,showNotifications,showForm,assignTarget,assignSupervisorTarget,showUserForm,selectedReportCase,selectedCaseDetails,selectedViewReport,returningCase,showProfileForm,showIdCardPreview};
 useEffect(()=>{
  if(!session?.user?.id){pageHistoryRef.current=[];previousPageRef.current=page;return}
  if(previousPageRef.current!==page){
   if(previousPageRef.current&&previousPageRef.current!==page)pageHistoryRef.current.push(previousPageRef.current);
   previousPageRef.current=page;
  }
 },[page,session?.user?.id]);
 useEffect(()=>{
  if(!session?.user?.id)return;
  const pushBackGuard=()=>{try{window.history.pushState({palVerifyBackGuard:true},'','')}catch{}};
  pushBackGuard();
  const handlePhoneBack=()=>{
   const s=backStateRef.current;
   if(!s.session?.user?.id)return;
   if(s.mobile){setMobile(false)}
   else if(s.showNotifications){setShowNotifications(false)}
   else if(s.showIdCardPreview){setShowIdCardPreview(false)}
   else if(s.showProfileForm){setShowProfileForm(false)}
   else if(s.returningCase){setReturningCase(null);setReturningVerificationType('');setReturnReasonDraft('')}
   else if(s.selectedViewReport){setSelectedViewReport(null);setSupervisorReviewDrafts({})}
   else if(s.selectedReportCase){setSelectedReportCase(null);setReportFields({});setReportRemarks('');setReportPhotos([]);setSavedReportSections({});setReportSectionPhotos({});setReportSectionRemarks({});setSavedReportSectionData({})}
   else if(s.selectedCaseDetails){setSelectedCaseDetails(null);setSelectedCasePhotoUrls([])}
   else if(s.assignTarget){setAssignTarget(null);setSelectedTypeVerifierIds({});setSelectedVerifierId('')}
   else if(s.assignSupervisorTarget){setAssignSupervisorTarget(null);setSelectedSupervisorId('')}
   else if(s.showUserForm){setShowUserForm(false)}
   else if(s.showForm){setShowForm(false)}
   else if(pageHistoryRef.current.length){const previous=pageHistoryRef.current.pop();previousPageRef.current=previous;setPage(previous)}
   else if(s.page!=='Dashboard'){previousPageRef.current='Dashboard';setPage('Dashboard')}
   else{db?.auth.signOut().catch(err=>console.warn('Logout on dashboard back failed:',err))}
   pushBackGuard();
  };
  window.addEventListener('popstate',handlePhoneBack);
  let appBackListener=null;
  if(Capacitor.isNativePlatform())CapacitorApp.addListener('backButton',()=>handlePhoneBack()).then(listener=>{appBackListener=listener}).catch(err=>console.warn('Native back listener setup failed:',err));
  return()=>{window.removeEventListener('popstate',handlePhoneBack);if(appBackListener)appBackListener.remove()};
 },[session?.user?.id]);
 useEffect(()=>{if(!showNotifications)return;const closeOutside=e=>{if(notificationWrapRef.current&&!notificationWrapRef.current.contains(e.target))setShowNotifications(false)};const closeEscape=e=>{if(e.key==='Escape')setShowNotifications(false)};document.addEventListener('pointerdown',closeOutside);document.addEventListener('keydown',closeEscape);return()=>{document.removeEventListener('pointerdown',closeOutside);document.removeEventListener('keydown',closeEscape)}},[showNotifications]);
 const pullRefreshStartRef=useRef(null);
 const [pullRefreshing,setPullRefreshing]=useState(false);
 const caseNumberReservationRef=useRef(false);
 const pendingCaseNumberRef=useRef('');
 const [form,setForm]=useState({case_number:'',product_name:'',product_code:'',customer_name:'',phone:'',organization_name:'',employee_name:'',father_name:'',type:'',verification_types:[],address:'',notes:'',triage:'',case_photo_paths:[],status:'Pending',supervisor_id:'',verifier_id:''}),[casePhotos,setCasePhotos]=useState([]),[casePhotoUrls,setCasePhotoUrls]=useState([]),[employeePhotoFile,setEmployeePhotoFile]=useState(null),[employeePhotoUrl,setEmployeePhotoUrl]=useState(''),[verificationPhotoFiles,setVerificationPhotoFiles]=useState({});
 useEffect(()=>{if(!db){setAuthReady(true);return}let active=true;const{data:{subscription}}=db.auth.onAuthStateChange((event,s)=>{if(!active)return;if(event==='PASSWORD_RECOVERY')setRecovery(true);setSession(s);setAuthReady(true)});db.auth.getSession().then(({data,error})=>{if(!active)return;if(error){console.error('PAL VERIFY session restore error:',error);setError('Could not restore your login session. Please reload and sign in again.')}setSession(data?.session||null)}).catch(err=>{if(active){console.error('PAL VERIFY session restore failed:',err);setError('Could not restore your login session. Please reload and sign in again.')}}).finally(()=>{if(active)setAuthReady(true)});return()=>{active=false;subscription.unsubscribe()}},[]);
 useEffect(()=>{setMobile(false)},[session?.user?.id]);
  useEffect(()=>{reportDraftRestoredRef.current=false},[session?.user?.id]);
  useEffect(()=>{
   if(!session?.user?.id||!profile?.id||loading||reportDraftRestoredRef.current)return;
   reportDraftRestoredRef.current=true;
   try{
    const raw=localStorage.getItem('pal-verify-field-draft:'+session.user.id);
    if(!raw)return;
    const draft=JSON.parse(raw);
    if(!draft?.case_id)return;
    const found=cases.find(row=>row.id===draft.case_id);
    if(!found)return;
    const allowedTypes=(found.assigned_verification_types?.length?found.assigned_verification_types:(found.verification_types?.length?found.verification_types:[found.type])).filter(Boolean);
    setSelectedReportCase({...found,verification_types:allowedTypes,assigned_verification_types:allowedTypes});
    setReportFields(draft.reportFields||{});
    setReportRemarks(draft.reportRemarks||'');
    setSavedReportSections(draft.savedReportSections||{});
    setReportSectionRemarks(draft.reportSectionRemarks||{});
    setSavedReportSectionData(draft.savedReportSectionData||{});
    setFieldReportMessage('Your unfinished verification form has been restored. Please check the photo selection and continue.');
   }catch(err){console.warn('Could not restore local field report draft:',err)}
  },[session?.user?.id,profile?.id,cases,loading]);
  useEffect(()=>{
   if(!session?.user?.id||!reportDraftRestoredRef.current)return;
   const key='pal-verify-field-draft:'+session.user.id;
   if(!selectedReportCase){try{localStorage.removeItem(key)}catch{};return}
   try{
    localStorage.setItem(key,JSON.stringify({case_id:selectedReportCase.id,reportFields,reportRemarks,savedReportSections,reportSectionRemarks,savedReportSectionData,updated_at:Date.now()}));
   }catch(err){console.warn('Field report draft could not be stored on this device:',err)}
  },[session?.user?.id,selectedReportCase,reportFields,reportRemarks,savedReportSections,reportSectionRemarks,savedReportSectionData]);
 useEffect(()=>{
  if(!session?.user?.id||String(profile?.role||'').toLowerCase()!=='verifier'||!db)return;
  let active=true,busy=false;
  const track=async()=>{
   if(busy||!active)return;busy=true;
   try{
    const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()).toISOString();
    const{data,error}=await db.from('attendance').select('action').eq('user_id',session.user.id).gte('marked_at',start).order('marked_at',{ascending:false}).limit(1).maybeSingle();
    if(error)throw error;
    if(data?.action!=='Check In'){if(data?.action==='Check Out')await db.from('verifier_locations').update({is_tracking:false,updated_at:new Date().toISOString()}).eq('user_id',session.user.id);return}
    if(!navigator.geolocation)return;
    const coords=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve(p.coords),reject,{enableHighAccuracy:true,timeout:15000,maximumAge:5000}));
    if(!active)return;
    const{error:saveError}=await db.from('verifier_locations').upsert({user_id:session.user.id,latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy,updated_at:new Date().toISOString(),is_tracking:true},{onConflict:'user_id'});
    if(saveError)console.warn('Live location save failed:',saveError.message);
   }catch(e){console.warn('Live location update unavailable:',e?.message||e)}
   finally{busy=false}
  };
  track();const timer=setInterval(track,15000);
  return()=>{active=false;clearInterval(timer)};
 },[session?.user?.id,profile?.role]);
 useEffect(()=>{
  if(!session?.user?.id||!db||!Capacitor.isNativePlatform())return;
  let active=true;
  const setupPush=async()=>{try{
   let permission=await PushNotifications.checkPermissions();
   if(permission.receive!=='granted')permission=await PushNotifications.requestPermissions();
   if(permission.receive!=='granted')return;
   await PushNotifications.addListener('registration',async token=>{
    if(!active||!token?.value)return;
    const{error}=await db.from('device_push_tokens').upsert({user_id:session.user.id,device_token:token.value,platform:'android',updated_at:new Date().toISOString()},{onConflict:'user_id,device_token'});
    if(error)console.warn('Could not save push token:',error.message);
   });
   await PushNotifications.addListener('registrationError',error=>console.warn('Push registration failed:',error));
   await PushNotifications.addListener('pushNotificationActionPerformed',()=>setPage('Dashboard'));
   await PushNotifications.register();
  }catch(error){console.warn('PAL VERIFY push setup unavailable:',error?.message||error)}};
  setupPush();
  return()=>{active=false;PushNotifications.removeAllListeners().catch(()=>{})};
 },[session?.user?.id]);
 useEffect(()=>{let active=true;setProfilePhotoUrl('');const path=profile?.id_card_photo_path;if(path&&db){db.storage.from('case-photos').createSignedUrl(path,3600).then(({data,error})=>{if(active&&!error&&data?.signedUrl)setProfilePhotoUrl(data.signedUrl)}).catch(err=>console.warn('Could not load profile photo:',err))}return()=>{active=false}},[profile?.id_card_photo_path]);
 useEffect(()=>{if(session&&!recovery)loadData();else if(!session){setProfile(null);setCases([]);previousCasesRef.current=null;setNotifications([])}},[session,recovery]);
 useEffect(()=>{if(session&&!recovery&&['admin','company'].includes(String(profile?.role||'').toLowerCase())&&page==='Field Reports')loadFieldReports()},[session,recovery,profile?.role,page]);
 useEffect(()=>{if(!session||recovery)return;let refreshTimer;const queueRefresh=()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{loadData()},350)};const channel=db.channel('pal-verify-live-'+session.user.id).on('postgres_changes',{event:'*',schema:'public',table:'cases'},queueRefresh).on('postgres_changes',{event:'*',schema:'public',table:'case_verification_assignments'},queueRefresh).on('postgres_changes',{event:'*',schema:'public',table:'case_returns'},queueRefresh).on('postgres_changes',{event:'*',schema:'public',table:'field_reports'},queueRefresh).on('postgres_changes',{event:'*',schema:'public',table:'user_notifications',filter:'user_id=eq.'+session.user.id},queueRefresh).subscribe();const refresh=setInterval(async()=>{const{data,error}=await db.from('cases').select('*').order('created_at',{ascending:false});if(error)return;const rawNext=data||[],roleNow=String(profile?.role||'').toLowerCase();let next=rawNext,rows=[];if(roleNow==='verifier'||roleNow==='supervisor'){const ar=await db.from('case_verification_assignments').select('*');if(!ar.error){rows=ar.data||[];next=rawNext.map(row=>{const own=rows.filter(a=>a.case_id===row.id&&a.status!=='Returned');const ownAll=own.filter(a=>a.verifier_id===session.user.id);const pending=ownAll.filter(a=>!['Submitted','Returned'].includes(a.status));const types=[...new Set(ownAll.map(a=>a.verification_type).filter(Boolean))];const verifierStatus=row.status==='Completed'?'Completed':ownAll.length&&ownAll.every(a=>a.status==='Submitted')?'In Progress':ownAll.some(a=>a.status==='Submitted')?'In Progress':row.status;return {...row,...(roleNow==='verifier'?{status:verifierStatus}:{}),verification_assignments:own,own_verification_assignments:ownAll,assigned_verification_types:types,assignment_ids:Object.fromEntries(pending.map(a=>[a.verification_type,a.id])),...(roleNow==='verifier'?{verification_types:types,type:types[0]||row.type,verification_details:Object.fromEntries(types.map(t=>[t,(row.verification_details||{})[t]||{}]))}:{})}});if(roleNow==='verifier')next=next.filter(row=>row.assigned_verification_types.length>0);}}if(roleNow==='supervisor'){const{data:returns,error:returnError}=await db.from('case_returns').select('id,case_id,reason,verifier_id,created_at').eq('supervisor_id',session.user.id).order('created_at',{ascending:false});if(!returnError){const activeReturns=(returns||[]).filter(ret=>{const reason=String(ret.reason||'');const typeMatch=reason.match(/^Verification Type:\s*(.*?)\s*[—-]/i);const submitted=rows.some(a=>a.case_id===ret.case_id&&a.status==='Submitted'&&(!typeMatch||String(a.verification_type||'').toLowerCase()===String(typeMatch[1]||'').trim().toLowerCase()));const reassigned=rows.some(a=>a.case_id===ret.case_id&&a.created_at&&ret.created_at&&new Date(a.created_at)>new Date(ret.created_at));return !submitted&&!reassigned;});const prevIds=new Set(previousReturnsRef.current||[]);const fresh=activeReturns.filter(x=>!prevIds.has(x.id));previousReturnsRef.current=activeReturns.map(x=>x.id);setCaseReturnReasons(Object.fromEntries([...activeReturns].reverse().map(x=>[x.case_id,{reason:x.reason,verifier_id:x.verifier_id,created_at:x.created_at}])));}}else if(['admin','company'].includes(roleNow)){const{data:returns,error:returnError}=await db.from('case_returns').select('id,case_id,reason,returned_by,supervisor_id,created_at,target_role').eq('target_role','admin_company').order('created_at',{ascending:false});if(!returnError)setCaseReturnReasons(Object.fromEntries([...(returns||[])].reverse().map(x=>[x.case_id,{reason:x.reason,returned_by:x.returned_by,supervisor_id:x.supervisor_id,created_at:x.created_at}])));}const{data:noticeRows,error:noticeError}=await db.from('user_notifications').select('id,title,message,kind,case_id,report_id,created_at,read_at').eq('user_id',session.user.id).order('created_at',{ascending:false}).limit(100);if(!noticeError){const mapped=(noticeRows||[]).map(n=>{const c=next.find(x=>x.id===n.case_id)||{};return{id:n.id,case_id:n.case_id,report_id:n.report_id,case_number:c.case_number,customer_name:c.customer_name,role:roleNow,kind:n.kind==='field_report_submitted'||n.kind==='field_report_reviewed'?'report':n.kind,title:n.title,message:String(n.message||'').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/ig,c.case_number||'').trim(),at:n.created_at,read_at:n.read_at}});setNotifications(mapped);}previousCasesRef.current=next;setCases(next)},8000);return()=>{clearInterval(refresh);clearTimeout(refreshTimer);db.removeChannel(channel)}},[session,recovery,profile?.role]);
 async function clearNotifications(){if(!session?.user?.id)return;const{error}=await db.from('user_notifications').delete().eq('user_id',session.user.id);if(error){setError('Notifications could not be cleared: '+error.message);return;}setNotifications([]);}
 async function handlePullRefresh(){if(pullRefreshing)return;setPullRefreshing(true);try{await loadData();if(profile?.role==='admin'&&page==='Field Reports')await loadFieldReports()}finally{setPullRefreshing(false)}}
 async function loadData(){setLoading(true);setError('');const uid=session.user.id;setProfile({id:uid,email:session.user.email,role:'company',full_name:session.user.email});try{const p=await db.from('profiles').select('*').eq('id',uid).maybeSingle();if(p.error)throw p.error;const currentProfile=p.data||{id:uid,email:session.user.email,role:'company',full_name:session.user.email};setProfile(currentProfile);const c=await db.from('cases').select('*').order('created_at',{ascending:false});if(c.error)throw c.error;
 const assignmentResult=await db.from('case_verification_assignments').select('*');
 if(assignmentResult.error)throw assignmentResult.error;
 const allAssignments=assignmentResult.data||[];
 const enriched=(c.data||[]).map(row=>{const rows=allAssignments.filter(a=>a.case_id===row.id&&a.status!=='Returned');const ownAllRows=rows.filter(a=>a.verifier_id===uid);const ownRows=ownAllRows.filter(a=>!['Submitted','Returned'].includes(a.status));const allowedTypes=[...new Set(ownAllRows.map(a=>a.verification_type).filter(Boolean))];const allDetails=row.verification_details||{};const verifierStatus=row.status==='Completed'?'Completed':ownAllRows.length&&ownAllRows.every(a=>a.status==='Submitted')?'In Progress':ownAllRows.some(a=>a.status==='Submitted')?'In Progress':row.status;return {...row,...(String(currentProfile.role||'').toLowerCase()==='verifier'?{status:verifierStatus}:{}),verification_assignments:rows,own_verification_assignments:ownAllRows,assigned_verification_types:allowedTypes,assignment_ids:Object.fromEntries(ownRows.map(a=>[a.verification_type,a.id])),...(String(currentProfile.role||'').toLowerCase()==='verifier'?{verification_types:allowedTypes,type:allowedTypes[0]||row.type,verification_details:Object.fromEntries(allowedTypes.map(t=>[t,allDetails[t]||{}]))}:{})}});
 const visibleCases=String(currentProfile.role||'').toLowerCase()==='verifier'?enriched.filter(row=>row.assigned_verification_types.length>0):enriched;
 setCases(visibleCases);previousCasesRef.current=visibleCases;const initialNotices=await db.from('user_notifications').select('id,title,message,kind,case_id,report_id,created_at,read_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(100);if(initialNotices.error)console.warn('Notification load failed:',initialNotices.error.message);else{const rows=initialNotices.data||[];const caseIds=[...new Set(rows.map(n=>n.case_id).filter(Boolean))];const caseRows=caseIds.length?await db.from('cases').select('id,case_number,customer_name').in('id',caseIds):{data:[]};setNotifications(rows.map(n=>{const c=(caseRows.data||[]).find(x=>x.id===n.case_id)||{};return{id:n.id,case_id:n.case_id,report_id:n.report_id,case_number:c.case_number,customer_name:c.customer_name,role:currentProfile.role,kind:n.kind==='field_report_submitted'||n.kind==='field_report_reviewed'?'report':n.kind,title:n.title,message:n.message,at:n.created_at,read_at:n.read_at}}));}if(currentProfile.role==='supervisor'){const rr=await db.from('case_returns').select('id,case_id,reason,verifier_id,created_at').eq('supervisor_id',uid).order('created_at',{ascending:false});if(rr.error)throw rr.error;const activeReturns=(rr.data||[]).filter(ret=>{const reason=String(ret.reason||'');const typeMatch=reason.match(/^Verification Type:\s*(.*?)\s*[—-]/i);const submitted=allAssignments.some(a=>a.case_id===ret.case_id&&a.status==='Submitted'&&(!typeMatch||String(a.verification_type||'').toLowerCase()===String(typeMatch[1]||'').trim().toLowerCase()));const reassigned=allAssignments.some(a=>a.case_id===ret.case_id&&a.created_at&&ret.created_at&&new Date(a.created_at)>new Date(ret.created_at));return !submitted&&!reassigned;});previousReturnsRef.current=activeReturns.map(x=>x.id);setCaseReturnReasons(Object.fromEntries([...activeReturns].reverse().map(x=>[x.case_id,{reason:x.reason,verifier_id:x.verifier_id,created_at:x.created_at}])))}else if(['admin','company'].includes(String(currentProfile.role||'').toLowerCase())){const rr=await db.from('case_returns').select('id,case_id,reason,returned_by,supervisor_id,created_at,target_role').eq('target_role','admin_company').order('created_at',{ascending:false});if(rr.error)throw rr.error;setCaseReturnReasons(Object.fromEntries([...(rr.data||[])].reverse().map(x=>[x.case_id,{reason:x.reason,returned_by:x.returned_by,supervisor_id:x.supervisor_id,created_at:x.created_at}])));previousReturnsRef.current=null;}else{previousReturnsRef.current=null;setCaseReturnReasons({});}if(currentProfile.role==='admin'){const u=await db.from('profiles').select('*').order('created_at',{ascending:false});if(u.error)throw u.error;setUsers(u.data||[])}else if(currentProfile.role==='supervisor'){const u=await db.rpc('get_company_verifiers');if(u.error)throw u.error;setUsers(u.data||[])}else if(currentProfile.role==='company'){const u=await db.from('profiles').select('*').eq('role','supervisor').order('created_at',{ascending:false});if(u.error)throw u.error;setUsers(u.data||[])}else if(currentProfile.role==='verifier'){const u=await db.rpc('get_verifier_supervisors');if(u.error)throw u.error;setUsers(u.data||[])}}catch(err){console.error('PAL VERIFY load error:',err);const message=String(err?.message||'').toLowerCase();setError(message.includes('permission denied for table cases')||message.includes('not authorized')?'Your account could not access the case workspace. Please sign in again. If the issue continues, contact your Admin.':'We could not load your workspace right now. Please check your connection and try again.')}finally{setLoading(false)}}
 async function login(e){e.preventDefault();setError('');const{data,error}=await db.auth.signInWithPassword({email:email.trim(),password});if(error){const message=String(error.message||'').toLowerCase();setError(message.includes('invalid login credentials')||message.includes('invalid_credentials')?'Email address or password is incorrect. Please check your details and try again.':message.includes('email not confirmed')?'Please verify your email address before signing in.':'We could not sign you in right now. Please check your details and try again.');return}const p=await db.from('profiles').select('role').eq('id',data.user.id).maybeSingle();if(p.error||!p.data){await db.auth.signOut();setError('We could not verify the designation linked to this account. Please contact your Admin.');return}if(String(p.data.role||'').toLowerCase()!==String(role||'').toLowerCase()){await db.auth.signOut();const rawRole=String(p.data.role||'account');const actual=rawRole.charAt(0).toUpperCase()+rawRole.slice(1);setError('Wrong designation selected. This account is registered as '+actual+'. Please select '+actual+' and try again.');return}setPage('Dashboard');try{localStorage.setItem('pal-verify-current-page','Dashboard');sessionStorage.setItem('pal-verify-current-page','Dashboard')}catch{}}
 async function signup(e){e.preventDefault();setError('');if(role==='company'&&!passcode.trim()){setError('Company pass/code is required.');return}const{data,error}=await db.auth.signUp({email,password,options:{emailRedirectTo:appUrl,data:{full_name:email.split('@')[0],requested_role:role,company_code:passcode}}});if(error)setError(error.message);else{setError(data.session?'Account created.':'Check your email to confirm your account.');setPendingConfirmation(!data.session)}}
 async function resendConfirmation(){setError('');const{error}=await db.auth.resend({type:'signup',email,options:{emailRedirectTo:appUrl}});setError(error?error.message:'Confirmation email sent. Check your inbox and spam folder.')}
 async function sendReset(e){e.preventDefault();setError('');const{error}=await db.auth.resetPasswordForEmail(email,{redirectTo:appUrl});setError(error?error.message:'Password reset email sent. Check your inbox and spam folder.')}
 async function updatePassword(e){e.preventDefault();setError('');const{error}=await db.auth.updateUser({password:newPassword});if(error)setError(error.message);else{setRecovery(false);setNewPassword('');setError('Password updated. You can now use your new password.')}}
 function updateVerificationDetail(type,field,value){setForm(prev=>{const details={...(prev.verification_details||{})};const section={...(details[type]||{})};section[field]=value;if(type==='Document Verification'&&field==='document_types'){section.document_name=(Array.isArray(value)?value:[]).join(', ');}details[type]=section;return {...prev,verification_details:details};});}
 async function saveCase(e){
  e.preventDefault();if(form.id){setError('Saved cases cannot be edited. Only assignment is allowed.');return}setError('');setLoading(true);
  try{
   const selectedTypes=Array.from(new Set((form.verification_types||[form.type]).filter(Boolean)));
   if(!selectedTypes.length)throw new Error('Select at least one verification type.');if(!form.id&&!form.case_number)throw new Error('Verification ID is still generating. Please wait a moment and try again.');
   const verificationDetails=form.verification_details||{};const firstDetails=verificationDetails[selectedTypes[0]]||{};const payload={case_number:form.case_number,product_name:(profile?.role==='admin'?form.organization_name:profile?.company_name)||profile?.full_name||null,product_code:form.product_code||null,customer_name:firstDetails.customer_name||form.customer_name||form.employee_name||'',phone:firstDetails.phone_number||form.phone||'',organization_name:(profile?.role==='admin'?form.organization_name:profile?.company_name)?.trim()||null,employee_name:selectedTypes.includes('Employee Verification')?(firstDetails.customer_name||form.employee_name||form.customer_name||null):null,father_name:firstDetails.father_name||form.father_name||null,type:selectedTypes[0],verification_types:selectedTypes,verification_details:verificationDetails,address:firstDetails.address||'',notes:form.notes,triage:firstDetails.triage||form.triage||null,document_name:firstDetails.document_name||(Array.isArray(firstDetails.document_types)?firstDetails.document_types.join(', '):null)||form.document_name||null,document_trigger:firstDetails.trigger||form.document_trigger||null};if(profile?.role==='supervisor')payload.status=form.status||'Pending';
   if(profile?.role==='admin'||profile?.role==='company')payload.supervisor_id=null;
   if(profile?.role==='supervisor')payload.verifier_id=form.verifier_id||null;
   const folderId=form.id||('new-'+crypto.randomUUID());
   const photoPaths=[...(form.case_photo_paths||[])];
   for(let i=0;i<casePhotos.length;i++){
    const file=casePhotos[i];if(!file.type.startsWith('image/'))throw new Error('Please select image files only.');
    if(file.size>10*1024*1024)throw new Error('Each case image must be 10 MB or smaller.');
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const path=session.user.id+'/'+folderId+'/'+Date.now()+'-'+i+'-'+safeName;
    const{error:uploadError}=await db.storage.from('case-photos').upload(path,file,{cacheControl:'3600',upsert:false});
    if(uploadError)throw uploadError;photoPaths.push(path);
   }
   payload.case_photo_paths=photoPaths;
   const updatedDetails={...(form.verification_details||{}),...verificationDetails};
   for(const type of selectedTypes){
    const files=verificationPhotoFiles[type]||[];
    const existing=[...(updatedDetails[type]?.photo_paths||[])];
    for(let i=0;i<files.length;i++){
     const file=files[i];if(!file.type.startsWith('image/'))throw new Error('Please select image files only for '+type+'.');
     if(file.size>10*1024*1024)throw new Error('Each '+type+' photo must be 10 MB or smaller.');
     const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
     const path=session.user.id+'/'+folderId+'/'+type.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Date.now()+'-'+i+'-'+safeName;
     const{error:uploadError}=await db.storage.from('case-photos').upload(path,file,{cacheControl:'3600',upsert:false});
     if(uploadError)throw uploadError;existing.push(path);
    }
    updatedDetails[type]={...(updatedDetails[type]||{}),photo_paths:existing};
   }
   payload.verification_details=updatedDetails;
   if(employeePhotoFile){
    if(!employeePhotoFile.type.startsWith('image/'))throw new Error('Please select an employee image file.');
    if(employeePhotoFile.size>10*1024*1024)throw new Error('Employee photo must be 10 MB or smaller.');
    const safeName=employeePhotoFile.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const employeePath=session.user.id+'/'+folderId+'/employee-'+Date.now()+'-'+safeName;
    const{error:employeeUploadError}=await db.storage.from('case-photos').upload(employeePath,employeePhotoFile,{cacheControl:'3600',upsert:false});
    if(employeeUploadError)throw employeeUploadError;
    payload.employee_photo_path=employeePath;
   }else if(form.employee_photo_path)payload.employee_photo_path=form.employee_photo_path;
   if(form.id){
    const{error}=await db.from('cases').update(payload).eq('id',form.id);
    if(error)throw error;
   }else{
    payload.created_by=session.user.id;
    const{error}=await db.from('cases').insert(payload);
    if(error)throw error;
   }
   setShowForm(false);setCasePhotos([]);setCasePhotoUrls([]);setEmployeePhotoFile(null);setEmployeePhotoUrl('');setVerificationPhotoFiles({});
   setForm({case_number:'',product_name:'',product_code:'',customer_name:'',phone:'',organization_name:'',employee_name:'',father_name:'',type:'',verification_types:[],_verification_types_confirmed:false,verification_details:{},address:'',notes:'',triage:'',case_photo_paths:[],status:'Pending',supervisor_id:'',verifier_id:''});
   pendingCaseNumberRef.current='';
   await loadData();
  }catch(err){setError('Could not save case: '+(err?.message||String(err)))}
  finally{setLoading(false)}
 }
 async function openCaseForm(c=null){
  if(c){setError('Saved cases cannot be edited. Only assignment is allowed.');return}
  let next=c?{...c,product_name:c.product_name||profile?.company_name||'',product_code:c.product_code||'',verification_types:c.verification_types?.length?c.verification_types:[c.type].filter(Boolean),verification_details:c.verification_details||{},triage:c.triage||'',case_photo_paths:c.case_photo_paths||[]} :{case_number:pendingCaseNumberRef.current||'',product_name:profile?.company_name||profile?.full_name||'',organization_name:profile?.role==='admin'?'':(profile?.company_name||''),product_code:'',customer_name:'',phone:'',type:'',verification_types:[],verification_details:{},address:'',notes:'',triage:'',case_photo_paths:[],status:'Pending',supervisor_id:'',verifier_id:''};
  caseNumberReservationRef.current=false;
  setForm(next);setCasePhotos([]);setCasePhotoUrls([]);setEmployeePhotoFile(null);setEmployeePhotoUrl('');
  if(c?.employee_photo_path){const{data,error}=await db.storage.from('case-photos').createSignedUrl(c.employee_photo_path,3600);if(!error)setEmployeePhotoUrl(data?.signedUrl||'')}
  if(c?.case_photo_paths?.length){const{data,error}=await db.storage.from('case-photos').createSignedUrls(c.case_photo_paths,3600);if(!error)setCasePhotoUrls((data||[]).map(x=>x.signedUrl).filter(Boolean))}
  setShowForm(true);
 }
 async function sendAndroidPush(event,caseId){try{const{data,error}=await db.functions.invoke('send-push-notification',{body:{event,case_id:caseId}});if(error)console.warn('PAL VERIFY push notification could not be sent:',error.message);else if(data?.error)console.warn('PAL VERIFY push notification:',data.error)}catch(err){console.warn('PAL VERIFY push notification failed:',err)}}
 function openSupervisorAssignment(c){if(c?.supervisor_id){setError('This Case is already assigned. Reassignment is available only after it is returned to Admin / Company.');return}setError('');setAssignSupervisorTarget(c);setSelectedSupervisorId('')}
 async function saveSupervisorAssignment(){if(!assignSupervisorTarget)return;if(assignSupervisorTarget.supervisor_id){setError('This Case is already assigned. It must be returned before reassignment.');return}if(!selectedSupervisorId){setError('Please select a Supervisor.');return}setLoading(true);setError('');try{const supervisor=users.find(u=>u.id===selectedSupervisorId&&u.role==='supervisor');if(!supervisor)throw new Error('Please select a valid Supervisor. Refresh and try again.');const{data,error}=await db.from('cases').update({supervisor_id:selectedSupervisorId,verifier_id:null,status:assignSupervisorTarget.status==='Returned to Admin/Company'?'Pending':assignSupervisorTarget.status}).eq('id',assignSupervisorTarget.id).select('id,supervisor_id').single();if(error)throw error;if(!data)throw new Error('Supervisor assignment was not confirmed.');await sendAndroidPush('case_assigned_supervisor',assignSupervisorTarget.id);setAssignSupervisorTarget(null);setSelectedSupervisorId('');await loadData()}catch(err){setError('Could not assign Supervisor: '+(err?.message||String(err)))}finally{setLoading(false)}}
 function openVerifierAssignment(c){
  if(!getAssignableVerificationTypes(c).length){setError('This Case has no unassigned or returned Verification Type. Reassignment is available only after the assigned Verifier returns it.');return}
  setError('');setAssignTarget(c);
  const types=(c.verification_types?.length?c.verification_types:[c.type]).filter(Boolean);
  const selected={};types.forEach(type=>{const existing=(c.verification_assignments||[]).find(a=>a.verification_type===type);selected[type]=existing?'':(c.verifier_id||'')});
  setSelectedTypeVerifierIds(selected);
  setSelectedVerifierId(c.verifier_id||'');
 }
 async function saveVerifierAssignment(){
  if(!assignTarget)return;
  const types=(assignTarget.verification_types?.length?assignTarget.verification_types:[assignTarget.type]).filter(Boolean);
  const existingAssignments=assignTarget.verification_assignments||[];
  const availableTypes=types.filter(type=>!existingAssignments.some(a=>a.verification_type===type));
  if(!availableTypes.length){setError('All verification types are already assigned. They can be assigned again only after the Verifier returns them to the Supervisor.');return}
  const missing=availableTypes.filter(type=>!selectedTypeVerifierIds[type]);
  if(missing.length){setError('Please select a Verifier for: '+missing.join(', '));return}
  setLoading(true);setError('');
  try{
   const rows=availableTypes.map(type=>{
    const verifierId=selectedTypeVerifierIds[type];
    if(!users.some(u=>u.id===verifierId&&u.role==='verifier'))throw new Error('A selected Verifier is not in your Company list.');
    const detail=(assignTarget.verification_details||{})[type]||{};
    const groupPeople=Array.isArray(detail.group_people)?detail.group_people:[];
    const address=groupPeople.map(p=>p.address).filter(Boolean).join(' • ')||detail.address||assignTarget.address||'';
    return {case_id:assignTarget.id,verification_type:type,verification_address:address,verifier_id:verifierId,assigned_by:session.user.id,status:'Assigned',submitted_at:null,report_id:null};
   });
   const {error:assignmentError}=await db.from('case_verification_assignments').insert(rows);
   if(assignmentError)throw assignmentError;
   const uniqueVerifiers=[...new Set(rows.map(x=>x.verifier_id))];
   const legacyVerifierId=uniqueVerifiers.length===1?uniqueVerifiers[0]:null;
   const {error:caseError}=await db.from('cases').update({verifier_id:legacyVerifierId}).eq('id',assignTarget.id).eq('supervisor_id',session.user.id);
   if(caseError)throw caseError;
   await sendAndroidPush('case_assigned_verifier',assignTarget.id);
   setAssignTarget(null);setSelectedTypeVerifierIds({});await loadData();
  }catch(err){setError('Could not assign Verifier: '+(err?.message||String(err)))}
  finally{setLoading(false)}
 }
 async function removeCase(id){
  if(String(profile?.role||'').toLowerCase()!=='admin'){setError('Only Admin can delete a case.');return}
  if(!confirm('Delete this case, its Field Reports, review details and all related photos? This cannot be undone.'))return;
  setLoading(true);setError('');
  try{
   const{data:caseRow,error:caseReadError}=await db.from('cases').select('id,case_photo_paths,employee_photo_path').eq('id',id).single();
   if(caseReadError)throw caseReadError;
   const{data:reports,error:reportReadError}=await db.from('field_reports').select('*').eq('case_id',id);
   if(reportReadError)throw reportReadError;
   const casePaths=[...(caseRow.case_photo_paths||[]),...(caseRow.employee_photo_path?[caseRow.employee_photo_path]:[])];
   const reportPaths=(reports||[]).flatMap(r=>Array.isArray(r.photo_paths)?r.photo_paths:[]);
   if(casePaths.length){const{error}=await db.storage.from('case-photos').remove([...new Set(casePaths)]);if(error)throw new Error('Case photo deletion failed: '+error.message)}
   if(reportPaths.length){const{error}=await db.storage.from('field-report-photos').remove([...new Set(reportPaths)]);if(error)throw new Error('Report photo deletion failed: '+error.message)}
   const{error:deleteError}=await db.from('cases').delete().eq('id',id);
   if(deleteError)throw deleteError;
   await loadData();
   setError('Case, linked reports and related photos deleted successfully.');
  }catch(err){setError('Case delete failed: '+(err?.message||String(err)))}
  finally{setLoading(false)}
 }
 async function changeStatus(c,status){const{error}=await db.from('cases').update({status}).eq('id',c.id);if(error)setError(error.message);else loadData()}
 function returnCaseToSupervisor(c){const ownTypes=(c.assigned_verification_types?.length?c.assigned_verification_types:(c.verification_types?.length?c.verification_types:[c.type])).filter(Boolean);setReturningCase(c);setReturningVerificationType(ownTypes[0]||'');setReturnReasonDraft('');setReturnTarget('supervisor');setError('')}
 function returnCaseToAdminCompany(c){setReturningCase(c);setReturningVerificationType('');setReturnReasonDraft('');setReturnTarget('admin_company');setError('')}
 async function submitCaseReturn(e){
  e.preventDefault();
  if(!returningCase)return;
  if(!returnReasonDraft.trim()){setError('Please enter a reason before returning the case.');return}
  setLoading(true);setError('');
  try{
   if(returnTarget==='admin_company'){const{data,error}=await db.rpc('supervisor_return_case_to_admin_company',{p_case_id:returningCase.id,p_reason:returnReasonDraft.trim()});if(error)throw error;if(data?.success===false)throw new Error(data.message||'Could not return the case to Admin/Company.');setReturningCase(null);setReturnReasonDraft('');setReturnTarget('supervisor');await loadData();setError('Case returned to Admin and Company successfully.');return;}
   const assignedTypes=(returningCase.assigned_verification_types?.length?returningCase.assigned_verification_types:(returningCase.verification_types?.length?returningCase.verification_types:[returningCase.type])).filter(Boolean);
   const typesToReturn=returningVerificationType==='__ALL__'?assignedTypes:[returningVerificationType||assignedTypes[0]].filter(Boolean);
   if(!typesToReturn.length)throw new Error('No assigned verification type was found.');
   for(const verificationType of typesToReturn){
    const{data,error}=await db.rpc('return_case_to_supervisor_type',{p_case_id:returningCase.id,p_reason:returnReasonDraft.trim(),p_verification_type:verificationType});
    if(error)throw error;
    if(data?.success===false)throw new Error(data.message||('Could not return '+verificationType+'.'));
   }
   await sendAndroidPush('case_returned',returningCase.id);
   setReturningCase(null);setReturnReasonDraft('');setReturningVerificationType('');setReturnTarget('supervisor');
   await loadData();
   setError(typesToReturn.length>1?'All assigned verification types returned to Supervisor successfully.':'Verification type returned to Supervisor successfully.');
  }catch(err){setError('Could not return case: '+(err?.message||String(err)))}
  finally{setLoading(false)}
 }
 async function openCaseDetails(c){
  setSelectedCaseDetails(c);
 }
 async function openFieldReport(c){
  const currentStatus=String(c.status||'Pending').toLowerCase();
  if(currentStatus==='completed'||currentStatus==='examin complete'){
   setError(currentStatus==='completed'?'This case is already Complete.':'Field report is already submitted. Waiting for Supervisor review.');
   return;
  }
  setError('');
  const {data:startStatus,error:startError}=await db.rpc('start_assigned_case',{p_case_id:c.id});
  if(startError){setError('Could not start examination: '+startError.message);return}
  setCases(prev=>prev.map(row=>row.id===c.id?{...row,status:startStatus||'In Progress'}:row));
  const allowedTypes=(c.assigned_verification_types?.length?c.assigned_verification_types:(c.verification_types?.length?c.verification_types:[c.type])).filter(Boolean);
  const activeCase={...c,status:startStatus||'In Progress',verification_types:allowedTypes,assigned_verification_types:allowedTypes};
  setFieldReportMessage('');setSelectedReportCase(activeCase);setSelectedCasePhotoUrls([]);setEmployeePhotoUrl('');setReportFields({});setReportRemarks('');setReportPhotos([]);setSavedReportSections({});setReportSectionPhotos({});setReportSectionRemarks({});setSavedReportSectionData({});
  const draftResult=await db.from('field_report_drafts').select('section_key,findings').eq('case_id',c.id).eq('verifier_id',session.user.id);
  if(draftResult.error){setError('Could not load saved verification sections: '+draftResult.error.message);return;}
  const restoredFields={};const restoredSections={};const restoredSectionData={};(draftResult.data||[]).forEach(d=>{const findings=d.findings||{};Object.assign(restoredFields,Object.fromEntries(Object.entries(findings).filter(([key])=>!key.startsWith('_'))));restoredSections[d.section_key]=true;restoredSectionData[d.section_key]={photoPaths:Array.isArray(findings._visit_photo_paths)?findings._visit_photo_paths:[],remarks:findings._remarks||''};});
  setReportFields(restoredFields);setSavedReportSections(restoredSections);setSavedReportSectionData(restoredSectionData);setReportSectionRemarks(Object.fromEntries(Object.entries(restoredSectionData).map(([key,value])=>[key,value.remarks])));
  if(c.employee_photo_path){const{data,error}=await db.storage.from('case-photos').createSignedUrl(c.employee_photo_path,3600);if(!error)setEmployeePhotoUrl(data?.signedUrl||'')}
  const paths=c.case_photo_paths||[];
  if(paths.length){const{data,error}=await db.storage.from('case-photos').createSignedUrls(paths,3600);if(!error)setSelectedCasePhotoUrls((data||[]).map(x=>x.signedUrl).filter(Boolean));else console.error('Case photo load error:',error)}
}
 async function loadFieldReports(){
  if(!db||!session?.user?.id)return;
  setLoading(true);setError('');
  try{
   const{data,error}=await db.from('field_reports').select('*').order('submitted_at',{ascending:false});
   if(error)throw error;
   const reports=await Promise.all((data||[]).map(async report=>{
    const paths=Array.isArray(report.photo_paths)?report.photo_paths:[];
    let photoUrls=[];
    if(paths.length){
     const signed=await db.storage.from('field-report-photos').createSignedUrls(paths,3600);
     if(signed.error)console.warn('Field report photo URL error:',signed.error);
     photoUrls=(signed.data||[]).map(x=>x.signedUrl).filter(Boolean);
    }
    return {...report,id:report.id||report.report_id,photo_urls:photoUrls};
   }));
   setFieldReports(reports);
   
  }catch(err){
   console.error('PAL VERIFY Field Reports load failed:',err);
   setFieldReports([]);
   setError('Field Reports could not be loaded: '+(err?.message||String(err)));
  }finally{setLoading(false)}
 }
 async function saveReportSection(type){
  if(!selectedReportCase||loading)return;
  const sectionKey=type.toLowerCase().replace(/[^a-z0-9]+/g,'_');
  const prefix=sectionKey+'_';
  const sectionFields=Object.fromEntries(Object.entries(reportFields).filter(([key])=>key.startsWith(prefix)));
  const conditionalGroupDetails={group_correct_address:'group_address_correct',group_id_proof_details:'group_id_proof_checked',group_blood_relation_details:'group_blood_relation',group_negative_details:'group_negative_observation'};
  const documentNames=type==='Document Verification'?(selectedReportCase.verification_details?.[type]?.document_types?.length?selectedReportCase.verification_details[type].document_types:String(selectedReportCase.verification_details?.[type]?.document_name||selectedReportCase.document_name||'').split(',').map(name=>name.trim()).filter(Boolean)):[];
  const expected=type==='Document Verification'?documentNames.flatMap((name,index)=>{const p=prefix+'document_'+index+'_';const required=['visit_address','meet_person','designation','cooperation','result'];if(reportFields[p+'cooperation']==='Yes')required.push('original_seen','system_check','information_match','customer_name_match','address_match','genuineness');return required.map(field=>p+field);}):getVerificationFields(type).filter(([key])=>{if(['cooperation','visit_address','person_met'].includes(key))return true;if(['person_designation','person_relationship'].includes(key))return reportFields[prefix+'cooperation']==='Yes';if(key==='visit_date_time'||key==='verification_evidence')return false;const conditionalFields={adverse_details:'adverse_observation',group_absent_reason:'group_absent_count',group_correct_address:'group_address_correct',group_id_proof_details:'group_id_proof_checked',group_blood_relation_details:'group_blood_relation',group_negative_details:'group_negative_observation',group_meeting_details:'group_meeting_regular',group_savings_details:'group_savings_activity',address_correct_details:'address_correct',office_hr_details:'office_hr_confirmation',salary_details:'salary_confirmed'};if(type==='Tele Verification'){if(conditionalFields[key])return key==='group_absent_reason'?Number(reportFields[prefix+conditionalFields[key]])>0:reportFields[prefix+conditionalFields[key]]==='Yes';return key!=='phone_number';}if(reportFields[prefix+'cooperation']!=='Yes')return false;if(conditionalGroupDetails[key])return key==='group_correct_address'?reportFields[prefix+conditionalGroupDetails[key]]==='No':reportFields[prefix+conditionalGroupDetails[key]]==='Yes';if(conditionalFields[key])return key==='group_absent_reason'?Number(reportFields[prefix+conditionalFields[key]])>0:(key==='group_correct_address'||key==='address_correct_details')?reportFields[prefix+conditionalFields[key]]==='No':reportFields[prefix+conditionalFields[key]]==='Yes';return key!=='phone_number';}).map(([key])=>prefix+key);
  const missing=expected.filter(key=>!String(sectionFields[key]||'').trim());
  if(type==='Document Verification'){const missingDocuments=documentNames.filter((name,index)=>!String(sectionFields[sectionKey+'_document_'+index+'_result']||'').trim());if(missingDocuments.length){setFieldReportMessage('Please select a verification result for every document: '+missingDocuments.join(', '));return;}}
  if(missing.length){setFieldReportMessage('Please complete all required fields in '+type+' before saving.');return;}
  setLoading(true);setFieldReportMessage('Saving '+type+'...');
  try{
   const photoPaths=[];
   const files=reportSectionPhotos[sectionKey]||[];
   for(let i=0;i<files.length;i++){
    const file=files[i];if(!file.type.startsWith('image/'))throw new Error('Please select image files only.');
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const path=session.user.id+'/'+selectedReportCase.id+'/'+sectionKey+'/'+Date.now()+'-'+i+'-'+safeName;
    const uploaded=await db.storage.from('field-report-photos').upload(path,file,{cacheControl:'3600',upsert:false});
    if(uploaded.error)throw uploaded.error;photoPaths.push(path);
   }
   const previous=savedReportSectionData[sectionKey]||{};
   const narrativeValues=Object.fromEntries(Object.entries(sectionFields).map(([key,value])=>[key.startsWith(prefix)?key.slice(prefix.length):key,value])); if(type==='Document Verification'){const details=selectedReportCase.verification_details?.[type]||{};narrativeValues._document_names=details.document_types?.length?details.document_types:String(details.document_name||selectedReportCase.document_name||'').split(',').map(name=>name.trim()).filter(Boolean);}
    const autoNarrative=generateFieldVisitNarrative(type,{...narrativeValues,_remarks:reportSectionRemarks[sectionKey]||''});
    const findings={...sectionFields,_auto_narrative:autoNarrative,_visit_photo_paths:[...(previous.photoPaths||[]),...photoPaths],_remarks:reportSectionRemarks[sectionKey]||''};
   const{error}=await db.from('field_report_drafts').upsert({case_id:selectedReportCase.id,verifier_id:session.user.id,section_key:sectionKey,findings,updated_at:new Date().toISOString()},{onConflict:'case_id,verifier_id,section_key'});
   if(error)throw error;
   setSavedReportSectionData(prev=>({...prev,[sectionKey]:{photoPaths:findings._visit_photo_paths,remarks:findings._remarks}}));
   setReportSectionPhotos(prev=>({...prev,[sectionKey]:[]}));
   setSavedReportSections(prev=>({...prev,[sectionKey]:true}));
   setFieldReportMessage(type+' saved successfully.');
  }catch(err){setFieldReportMessage('Could not save '+type+': '+(err?.message||String(err)));}
  finally{setLoading(false)}
 }
 async function submitFieldReport(e){
  e.preventDefault();
  if(!selectedReportCase){window.alert('Please open an assigned case first.');return}
  const requiredTypes=(selectedReportCase.assigned_verification_types?.length?selectedReportCase.assigned_verification_types:(selectedReportCase.verification_types?.length?selectedReportCase.verification_types:[selectedReportCase.type])).filter(Boolean);
  const unsavedTypes=requiredTypes.filter(type=>!savedReportSections[type.toLowerCase().replace(/[^a-z0-9]+/g,'_')]);
  if(unsavedTypes.length){const message='Please Save each verification section before Final Submit: '+unsavedTypes.join(', ');setFieldReportMessage(message);window.alert(message);return}
  if(loading)return;
  setLoading(true);setFieldReportMessage('Submitting field report...');
  const waitOrTimeout=(promise,stage)=>Promise.race([
   promise,
   new Promise((_,reject)=>setTimeout(()=>reject(new Error(stage+' timed out. Please check your internet connection and try again.')),25000))
  ]);
  try{
   const photoPaths=[];
   const sectionRemarks=[];
   const findingsWithSectionPhotos={...reportFields};
   for(const type of requiredTypes){
    const key=type.toLowerCase().replace(/[^a-z0-9]+/g,'_');
    const data=savedReportSectionData[key]||{};
    const sectionPhotoPaths=data.photoPaths||[];
    photoPaths.push(...sectionPhotoPaths);
    findingsWithSectionPhotos[key+'_visit_photo_paths']=sectionPhotoPaths;
    if(data.remarks?.trim()){
     sectionRemarks.push(type+': '+data.remarks.trim());
     findingsWithSectionPhotos[key+'_section_remarks']=data.remarks.trim();
    }
   }
   for(let i=0;i<reportPhotos.length;i++){
    const file=reportPhotos[i];
    if(!file.type.startsWith('image/'))throw new Error('Please select image files only.');
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const path=session.user.id+'/'+selectedReportCase.id+'/'+Date.now()+'-'+i+'-'+safeName;
    const uploaded=await waitOrTimeout(db.storage.from('field-report-photos').upload(path,file,{cacheControl:'3600',upsert:false}),'Photo upload');
    if(uploaded.error)throw uploaded.error;
    photoPaths.push(path);
   }
   setFieldReportMessage('Saving report to database...');
   const savedRows=[];
   for(const type of requiredTypes){
    const key=type.toLowerCase().replace(/[^a-z0-9]+/g,'_');
    const prefix=key+'_';
    const typeFindings=Object.fromEntries(Object.entries(findingsWithSectionPhotos).filter(([field])=>field.startsWith(prefix)||field===key+'_auto_narrative'||field===key+'_visit_photo_paths'||field===key+'_section_remarks'));
    const typePhotos=[...(savedReportSectionData[key]?.photoPaths||[]),...(type===requiredTypes[0]?photoPaths.filter(path=>!Object.values(savedReportSectionData).some(v=>(v.photoPaths||[]).includes(path))):[])];
    const assignmentId=selectedReportCase.assignment_ids?.[type];
    if(!assignmentId)throw new Error('No saved assignment found for '+type+'. Please ask Supervisor to assign this type again.');
    const saved=await waitOrTimeout(db.from('field_reports').insert({
     case_id:selectedReportCase.id,verifier_id:session.user.id,verification_type:type,assignment_id:assignmentId,submitted_at:new Date().toISOString(),
     findings:typeFindings,remarks:[savedReportSectionData[key]?.remarks||'',type===requiredTypes[0]?reportRemarks.trim():''].filter(Boolean).join('\n\n'),
     photo_paths:[...new Set(typePhotos)]
    }).select('*').single(),'Saving '+type+' report');
    if(saved.error)throw saved.error;
    if(!(saved.data?.id||saved.data?.report_id))throw new Error('Database did not confirm the '+type+' report was saved.');
    savedRows.push(saved.data);
   }
   setFieldReportMessage('All assigned reports saved. Updating assignment status...');
   const updated=await waitOrTimeout(db.rpc('complete_assigned_case',{p_case_id:selectedReportCase.id}),'Updating assignment status');
   if(updated.error)throw new Error('Reports saved, but assignment status could not be updated: '+updated.error.message);
   const confirmed=await waitOrTimeout(db.from('cases').select('id,status').eq('id',selectedReportCase.id).maybeSingle(),'Verifying case status');
   if(confirmed.error)throw new Error('Reports saved, but case status could not be verified: '+confirmed.error.message);
   if(!confirmed.data?.id||confirmed.data.status!=='In Progress')throw new Error('Reports saved, but the case status is '+(confirmed.data?.status||'not accessible')+'.');
   const{error:draftDeleteError}=await db.from('field_report_drafts').delete().eq('case_id',selectedReportCase.id).eq('verifier_id',session.user.id);
   if(draftDeleteError)console.warn('Submitted report but draft cleanup failed:',draftDeleteError.message);
   await sendAndroidPush('report_submitted',selectedReportCase.id);
    setSelectedReportCase(null);setReportFields({});setReportRemarks('');setReportPhotos([]);setSavedReportSections({});setReportSectionPhotos({});setReportSectionRemarks({});setSavedReportSectionData({});
   setFieldReportMessage('');
   setError('Your assigned verification reports were submitted successfully. Other Verifiers may still have pending types; Supervisor review will follow after all submissions.');
   await loadData();
  }catch(err){
   const message='Could not complete submission: '+(err?.message||String(err));
   console.error('PAL VERIFY field report submission failed:',err);
   setFieldReportMessage(message);
   window.alert(message);
  }finally{setLoading(false)}
 }
  async function submitSupervisorReview(type){
  if(!selectedViewReport||!type)return;
  const key=String(type).toLowerCase().replace(/[^a-z0-9]+/g,'_');
  const draft=supervisorReviewDrafts[key]||{};
  if(!String(draft.decision||'').trim()){setError('Please select Positive or Negative for '+type+'.');return}
  if(!String(draft.remark||'').trim()){setError('Please enter Supervisor Remark for '+type+'.');return}
  const reviewCase=cases.find(c=>c.id===selectedViewReport.case_id);
  if(profile?.role==='supervisor'&&reviewCase?.supervisor_id!==session?.user?.id){setError('Only the Supervisor who assigned this case can review it.');return}
  setLoading(true);setError('');
  try{
   const types=selectedViewReport.verification_type?[selectedViewReport.verification_type]:(Array.isArray(reviewCase?.verification_types)&&reviewCase.verification_types.length?reviewCase.verification_types:[reviewCase?.type||'Verification']).filter(Boolean);
   const findings={...(selectedViewReport.findings&&typeof selectedViewReport.findings==='object'?selectedViewReport.findings:{})};
   const reviews={...(findings._supervisor_reviews||{})};
   reviews[key]={type,remark:String(draft.remark).trim(),decision:String(draft.decision).trim(),reviewed_by:session.user.id,reviewed_at:new Date().toISOString()};
   findings._supervisor_reviews=reviews;
   const allReviewed=types.every(t=>{const k=String(t).toLowerCase().replace(/[^a-z0-9]+/g,'_');return Boolean(reviews[k]?.decision&&reviews[k]?.remark)});
   const update={findings};
   if(allReviewed){
    update.final_status='Reviewed';
    update.supervisor_remarks=types.map(t=>{const k=String(t).toLowerCase().replace(/[^a-z0-9]+/g,'_');return t+': '+reviews[k].decision+' — '+reviews[k].remark}).join('\n\n');
    update.reviewed_by=session.user.id;
    update.reviewed_at=new Date().toISOString();
   }
   let updateQuery=db.from('field_reports').update(update);
   if(selectedViewReport.report_id||selectedViewReport.id)updateQuery=updateQuery.eq(selectedViewReport.report_id?'report_id':'id',selectedViewReport.report_id||selectedViewReport.id);
   else updateQuery=updateQuery.eq('case_id',selectedViewReport.case_id).eq('verifier_id',selectedViewReport.verifier_id).eq('submitted_at',selectedViewReport.submitted_at);
   const{error}=await updateQuery;
   if(error)throw error;
   if(allReviewed){
    const{data:completedStatus,error:caseStatusError}=await db.rpc('complete_supervisor_reviewed_case',{p_case_id:selectedViewReport.case_id});
    if(caseStatusError)throw new Error('Supervisor review saved, but Case Status could not be updated: '+caseStatusError.message);
    if(completedStatus==='Completed'){
     await sendAndroidPush('final_status',selectedViewReport.case_id);
     setError('All assigned verification reports reviewed. Case Status is now Completed.');
    }else setError(type+' review saved. Other assigned verification reports are still awaiting Supervisor review.');
   }else setError(type+' review saved. Please complete this type review.');
   setSelectedViewReport(null);setSupervisorReviewDrafts({});
   await loadFieldReports();await loadData();
  }catch(err){setError('Could not save Supervisor review: '+(err?.message||String(err)))}
  finally{setLoading(false)}
 }
 async function saveEmployeeId(u){const value=String(employeeIdDraft[u.id]??u.employee_id??'').trim();if(!value){setError('Please enter an Employee ID.');return}setLoading(true);setError('');const{data,error}=await db.from('profiles').update({employee_id:value}).eq('id',u.id).select('*').single();if(error){setError('Employee ID update failed: '+error.message)}else{setUsers(prev=>prev.map(x=>x.id===u.id?data:x));if(profile?.id===u.id)setProfile(data);setEditingEmployeeId(null);setEmployeeIdDraft(prev=>({...prev,[u.id]:data.employee_id}));setError('Employee ID saved successfully.')}setLoading(false)}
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
 const visibleFieldReports=profile?.role==='supervisor'?fieldReports.filter(r=>cases.some(c=>c.id===r.case_id&&c.supervisor_id===session?.user?.id)):profile?.role==='company'?fieldReports.filter(r=>cases.some(c=>c.id===r.case_id&&String(c.organization_name||'').trim().toLowerCase()===String(profile?.company_name||'').trim().toLowerCase()&&String(profile?.company_name||'').trim()!=='')):fieldReports;
 const supervisorDisplayReports=Array.from([...visibleFieldReports].reduce((map,report)=>{const identity=String(report.case_id||'')+'::'+String(report.verification_type||'').trim().toLowerCase()+'::'+String(report.verifier_id||'');const existing=map.get(identity);if(!existing||new Date(report.submitted_at||0)>new Date(existing.submitted_at||0))map.set(identity,report);return map;},new Map()).values()).sort((a,b)=>new Date(b.reviewed_at||b.submitted_at||0)-new Date(a.reviewed_at||a.submitted_at||0));
 const getCaseTypeReviewCounts=(report,caseRow)=>{const type=report?.verification_type;const key=String(type||'').toLowerCase().replace(/[^a-z0-9]+/g,'_');if(type){const review=report?.findings?._supervisor_reviews?.[key];const reviewed=Boolean((review?.reviewed_at&&review?.decision&&review?.remark)||(review?.decision&&review?.remark)||((report?.reviewed_at||String(report?.final_status||'').trim())&&String(report?.verification_type||'').toLowerCase()===String(type).toLowerCase()));return {total:1,reviewed:reviewed?1:0,pending:reviewed?0:1}}const types=(caseRow?.verification_types?.length?caseRow.verification_types:[caseRow?.type||'Verification']).filter(Boolean);const reviewed=types.filter(t=>{const k=String(t).toLowerCase().replace(/[^a-z0-9]+/g,'_');const v=report?.findings?._supervisor_reviews?.[k];return Boolean(v?.reviewed_at||(v?.decision&&v?.remark))}).length;return {total:types.length,reviewed,pending:Math.max(0,types.length-reviewed)}};
 const allReportReviewCounts=supervisorDisplayReports.reduce((sum,r)=>{const c=cases.find(x=>x.id===r.case_id);const n=getCaseTypeReviewCounts(r,c);sum.total+=n.total;sum.reviewed+=n.reviewed;sum.pending+=n.pending;return sum},{total:0,reviewed:0,pending:0});
 const formatReportCaseNumber=(value)=>{const digits=String(value||'').replace(/\D/g,'');return digits?'PV-'+String(Number(digits)):'Not available'};
 const visible=useMemo(()=>cases.filter(c=>[c.case_number,c.customer_name,c.phone,c.type,c.status].join(' ').toLowerCase().includes(query.toLowerCase())&&(profile?.role==='admin'||(profile?.role==='company'&&(c.created_by===session?.user?.id||String(c.organization_name||'').trim().toLowerCase()===String(profile?.company_name||'').trim().toLowerCase()))||(profile?.role==='supervisor'&&c.supervisor_id===session?.user?.id)||(profile?.role==='verifier'&&((c.own_verification_assignments||[]).length>0||(c.assigned_verification_types||[]).length>0||c.verifier_id===session?.user?.id)))),[cases,query,profile,session]);
 const returnedSupervisorCases=useMemo(()=>profile?.role==='supervisor'?visible.filter(c=>caseReturnReasons[c.id]).sort((a,b)=>new Date(caseReturnReasons[b.id]?.created_at||b.created_at||0)-new Date(caseReturnReasons[a.id]?.created_at||a.created_at||0)):[],[visible,caseReturnReasons,profile]);
 const stats=[['Total Cases',visible.length,ClipboardList,'All'],['Pending',visible.filter(c=>c.status==='Pending').length,Clock,'Pending'],['In Progress',visible.filter(c=>c.status==='In Progress').length,RefreshCw,'In Progress'],['Completed',visible.filter(c=>c.status==='Completed').length,CheckCircle,'Completed']];
 const companyStats=profile?.role==='admin'?users.filter(u=>u.role==='company').map(u=>{const rows=cases.filter(c=>c.created_by===u.id||(String(c.organization_name||'').trim()&&String(c.organization_name).trim().toLowerCase()===String(u.company_name||'').trim().toLowerCase()));return {user:u,rows,total:rows.length,pending:rows.filter(c=>c.status==='Pending').length,inProgress:rows.filter(c=>c.status==='In Progress').length,examinComplete:rows.filter(c=>c.status==='Examin Complete').length,completed:rows.filter(c=>c.status==='Completed').length}}).sort((a,b)=>(a.user.company_name||a.user.full_name||a.user.email||'').localeCompare(b.user.company_name||b.user.full_name||b.user.email||'')):[];
 const selectedCompany=companyStats.find(x=>x.user.id===selectedCompanyId)||null;
 async function saveAdminUserProfile(e){e.preventDefault();if(profile?.role!=='admin'||!editingProfileUser)return;setLoading(true);setError('');try{const payload={full_name:adminProfileForm.full_name.trim(),company_name:adminProfileForm.company_name.trim()||null,designation:adminProfileForm.designation.trim()||null,employee_id:adminProfileForm.employee_id.trim()||null,user_id:adminProfileForm.user_id.trim()||null,address:adminProfileForm.address.trim()||null,phone:adminProfileForm.phone.trim()||null};if(adminEmployeePhoto){if(!adminEmployeePhoto.type.startsWith('image/'))throw new Error('Please select an image file.');if(adminEmployeePhoto.size>5*1024*1024)throw new Error('Photo must be 5 MB or smaller.');const ext=(adminEmployeePhoto.name.split('.').pop()||'jpg').replace(/[^a-zA-Z0-9]/g,'');const path=editingProfileUser.id+'/id-card-'+Date.now()+'.'+ext;const{error:uploadError}=await db.storage.from('case-photos').upload(path,adminEmployeePhoto,{cacheControl:'3600',upsert:false});if(uploadError)throw uploadError;payload.id_card_photo_path=path;}const{data,error}=await db.from('profiles').update(payload).eq('id',editingProfileUser.id).select('*').single();if(error)throw error;setUsers(prev=>prev.map(u=>u.id===data.id?data:u));if(profile?.id===data.id)setProfile(data);setEditingProfileUser(null);setAdminEmployeePhoto(null);setAdminEmployeePhotoPreview('');setError('User profile and ID-card photo saved successfully.')}catch(err){setError('User profile update failed: '+(err?.message||String(err)))}finally{setLoading(false)}}
 async function saveProfile(e){e.preventDefault();if(profile?.role!=='admin'){setShowProfileForm(false);setError('Only Admin can change profile details.');return}setLoading(true);setError('');const payload={full_name:profileForm.full_name.trim(),...(profile?.role==='admin'?{company_name:profileForm.company_name.trim()||null,company_email:profileForm.company_email.trim()||null,company_phone:profileForm.company_phone.trim()||null}:{})};const{data,error}=await db.from('profiles').update(payload).eq('id',session.user.id).select('*').single();if(error){setError('Profile update failed: '+error.message)}else{setProfile(data);setShowProfileForm(false);setError('Profile updated successfully.')}setLoading(false)}
 async function downloadMyIdCard(){
  if(!profile||!session?.user)return;
  setLoading(true);setError('');
  try{
   // Standard landscape CR80 employee ID card.
   const pdf=new jsPDF({orientation:'landscape',unit:'mm',format:[85.6,54]});
   const navy=[28,48,68],ink=[45,58,72],muted=[105,117,130],pale=[245,247,249],white=[255,255,255];
   pdf.setFillColor(...white);pdf.rect(0,0,85.6,54,'F');
   pdf.setDrawColor(...navy);pdf.setLineWidth(.45);pdf.line(4,15,81.6,15);
   let logoData=null;
   try{const response=await fetch(import.meta.env.BASE_URL+'pal-verify-user-logo.jpg');if(response.ok){const blob=await response.blob();logoData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})}}catch(err){console.warn('PAL VERIFY logo unavailable:',err)}
   if(logoData){try{pdf.addImage(logoData,'JPEG',4,3,10,10,undefined,'FAST')}catch(err){console.warn(err)}}
   pdf.setTextColor(...navy);pdf.setFont('helvetica','bold');pdf.setFontSize(10);pdf.text('PAL VERIFY',17,7.5);
   pdf.setTextColor(...muted);pdf.setFont('helvetica','normal');pdf.setFontSize(4.2);pdf.text('EMPLOYEE IDENTITY CARD',17,11);
   let photo=null;
   if(profile.id_card_photo_path){try{const{data,error}=await db.storage.from('case-photos').createSignedUrl(profile.id_card_photo_path,300);if(!error&&data?.signedUrl){const response=await fetch(data.signedUrl);if(response.ok){const blob=await response.blob();photo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})}}}catch(err){console.warn('Employee photo unavailable:',err)}}
   pdf.setFillColor(...pale);pdf.rect(4,19,20,25,'F');
   if(photo){try{const fmt=String(photo).startsWith('data:image/png')?'PNG':String(photo).startsWith('data:image/webp')?'WEBP':'JPEG';pdf.addImage(photo,fmt,4.5,19.5,19,24,undefined,'FAST')}catch(err){console.warn(err)}}
   else{pdf.setTextColor(...muted);pdf.setFontSize(5.5);pdf.text('PHOTO',14,32,{align:'center'})}
   const name=String(profile.full_name||'Employee Name');
   pdf.setTextColor(...navy);pdf.setFont('helvetica','bold');pdf.setFontSize(name.length>25?8:10);pdf.text(pdf.splitTextToSize(name,54).slice(0,2),28,22);
   pdf.setTextColor(...muted);pdf.setFont('helvetica','normal');pdf.setFontSize(5.2);pdf.text(String(profile.role==='admin'?'ADMIN':(profile.designation||profile.role||'TEAM MEMBER')).toUpperCase(),28,27.5);
   pdf.setDrawColor(215,222,229);pdf.setLineWidth(.25);pdf.line(28,30,81.5,30);
   pdf.setTextColor(...muted);pdf.setFont('helvetica','bold');pdf.setFontSize(3.8);pdf.text('EMPLOYEE ID',28,34);
   pdf.setTextColor(...ink);pdf.setFontSize(6.8);pdf.text(String(profile.employee_id||'NOT ASSIGNED').slice(0,32),28,38);
   const details=[['COMPANY',profile.company_name||'PAL VERIFY'],['PHONE',profile.phone||'—'],['ADDRESS',profile.address||'—']];
   let y=42;details.forEach(([label,value])=>{pdf.setTextColor(...muted);pdf.setFont('helvetica','bold');pdf.setFontSize(3.2);pdf.text(label,28,y);pdf.setTextColor(...ink);pdf.setFont('helvetica','normal');pdf.setFontSize(3.8);pdf.text(pdf.splitTextToSize(String(value),42).slice(0,1),81,y,{align:'right'});y+=3.5});
   await saveGeneratedPdf(pdf,'PAL-VERIFY-Employee-ID-Card.pdf');
  }catch(err){console.error('PAL VERIFY ID-card download failed:',err);setError('ID Card download failed: '+(err?.message||String(err)))}
  finally{setLoading(false)}
 }
 async function exportPDF(){
  const pdf=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
  const W=297,left=14,right=14,tableW=W-left-right;
  const rows=visible.map(c=>[c.case_number||'—',[c.product_name||c.organization_name,c.product_code].filter(Boolean).join(' - ')||'—',getGroupName(c)||c.customer_name||c.employee_name||'—',getCaseAddress(c)||'—',(c.verification_types?.length?c.verification_types:[c.type]).filter(Boolean).join(', ')||'—',users.find(u=>u.id===c.supervisor_id)?.full_name||users.find(u=>u.id===c.supervisor_id)?.email||'—',users.find(u=>u.id===c.verifier_id)?.full_name||users.find(u=>u.id===c.verifier_id)?.email||(normalizedRole==='verifier'?(profile?.full_name||profile?.email):'—'),c.status||'Pending',c.verifier_completed_at||c.updated_at||c.created_at?new Date(c.verifier_completed_at||c.updated_at||c.created_at).toLocaleDateString():'—']);
  const headers=['Case Number','Company / Product','Customer Name','Full Address','Verification Type','Supervisor Name','Verifier Name','Status','Date'];
  const widths=[23,34,34,53,32,31,31,17,14];
  const drawHeader=()=>{
   pdf.setFillColor(16,46,40);pdf.rect(0,0,W,30,'F');
   pdf.setFillColor(23,107,85);pdf.rect(0,27,W,2.5,'F');
   pdf.setFillColor(184,138,66);pdf.rect(W-54,0,54,2,'F');
   pdf.setTextColor(255,255,255);pdf.setFont('helvetica','bold');pdf.setFontSize(17);pdf.text('PAL VERIFY',left,13);
   pdf.setFontSize(11);pdf.text('MIS REPORT',left,22);
   pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(225,239,230);pdf.text('FIELD VERIFICATION MANAGEMENT',W-right,12,{align:'right'});
   pdf.text('Generated: '+new Date().toLocaleString()+'   |   Total Cases: '+rows.length,W-right,21,{align:'right'});
  };
  const drawTableHead=(y)=>{
   pdf.setFillColor(20,89,67);pdf.rect(left,y,tableW,9,'F');
   pdf.setFont('helvetica','bold');pdf.setFontSize(6.5);pdf.setTextColor(255,255,255);
   let x=left;headers.forEach((h,i)=>{pdf.text(h,x+1,y+5.8);x+=widths[i]});
  };
  drawHeader();let y=39;drawTableHead(y);y+=13;
  rows.forEach((row,index)=>{
   const cells=row.map((v,i)=>pdf.splitTextToSize(String(v),widths[i]-2));
   const height=Math.max(8,...cells.map(a=>a.length*3.2+2));
   if(y+height>190){pdf.addPage();drawHeader();y=39;drawTableHead(y);y+=13}
   if(index%2===0){pdf.setFillColor(240,247,241);pdf.rect(left,y-5,tableW,height,'F')}
   let x=left;cells.forEach((parts,i)=>{pdf.setTextColor(32,59,49);pdf.setFont('helvetica','normal');pdf.setFontSize(6.2);pdf.text(parts,x+1,y);x+=widths[i]});
   pdf.setDrawColor(216,231,218);pdf.setLineWidth(.25);pdf.line(left,y+height-3,W-right,y+height-3);y+=height;
  });
  const pages=pdf.getNumberOfPages();
  for(let p=1;p<=pages;p++){pdf.setPage(p);pdf.setDrawColor(220,232,223);pdf.line(left,199,W-right,199);pdf.setFont('helvetica','normal');pdf.setFontSize(7);pdf.setTextColor(104,123,115);pdf.text('PAL VERIFY  |  System Generated MIS',left,204);pdf.text('Page '+p+' of '+pages,W-right,204,{align:'right'});}
  await saveGeneratedPdf(pdf,'pal-verify-mis-report.pdf');
 }
 async function downloadCustomerReportsPDF(customerName,caseId=null){
  const targetCaseId=caseId||visibleFieldReports.find(r=>(cases.find(c=>c.id===r.case_id)?.customer_name||'Unknown Customer')===customerName)?.case_id;
  const reports=visibleFieldReports.filter(r=>r.case_id===targetCaseId);
  if(!reports.length){setError('No field reports found for this customer.');return}
  const caseRow=cases.find(c=>c.id===targetCaseId)||{};
  const expectedTypes=(Array.isArray(caseRow.verification_types)?caseRow.verification_types:(caseRow.type?[caseRow.type]:[])).filter(Boolean);
  const normalizeType=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
  const reviewKey=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,'_');
  const reportHasTypeReview=(report,type)=>{
   const savedReview=report?.findings?._supervisor_reviews?.[reviewKey(type)];
   return Boolean((savedReview?.reviewed_at&&savedReview?.decision)||
    (normalizeType(report?.verification_type)===normalizeType(type)&&report?.reviewed_at&&String(report?.final_status||'').trim()));
  };
  const pendingTypes=expectedTypes.filter(type=>{
   const typeReport=reports.find(report=>normalizeType(report.verification_type)===normalizeType(type));
   const nestedReviewReport=reports.find(report=>reportHasTypeReview(report,type));
   return !reportHasTypeReview(typeReport,type)&&!nestedReviewReport;
  });
  const pendingLabels=[...pendingTypes,...reports.filter(report=>{
   const reportType=report.verification_type||'Verification';
   return !expectedTypes.some(type=>normalizeType(type)===normalizeType(reportType))&&
    !report.reviewed_at&&!String(report.final_status||'').trim();
  }).map(report=>report.verification_type||'Verification')];
  if(pendingLabels.length){
   const uniquePending=[...new Set(pendingLabels)];
   setError(uniquePending.map(type=>type+' is pending').join(' • ')+'.');
   return;
  }
  setLoading(true);setError('');
  try{
   // Company accounts cannot read verifier profiles directly; use a company-scoped RPC.
   let reportStaff=[...users];
   if(profile?.role==='company'){
    const{data:staffRows,error:staffError}=await db.rpc('get_company_report_verifiers');
    if(staffError)throw new Error('Verifier names could not be loaded: '+staffError.message);
    reportStaff=[...reportStaff,...(staffRows||[])];
   }
   const pdf=new jsPDF({unit:'mm',format:'a4'});
   const pageW=210,pageH=297,left=12,right=12,contentW=pageW-left-right,gap=5,colW=(contentW-gap)/2;
   let y=12;
   const navy=[12,31,58],teal=[0,128,128],gold=[212,166,76],ink=[30,45,64],muted=[99,116,137],pale=[242,247,250],line=[211,224,232];
   const textValue=(value)=>{
    if(value===null||value===undefined||value==='')return '—';
    if(typeof value==='object')return Array.isArray(value)?value.join(', '):JSON.stringify(value);
    return String(value);
   };
   const caseRow=cases.find(x=>x.id===targetCaseId)||{};
   const supervisor=users.find(u=>u.id===caseRow.supervisor_id)||{};
   const verifier=users.find(u=>u.id===caseRow.verifier_id)||{};
   // Report issuer is the verification agency, never the client company on the case.
   const companyName=String(supervisor.company_name||supervisor.company||verifier.company_name||verifier.company||'PAL VERIFICATION PRIVATE LIMITED').trim()||'PAL VERIFICATION PRIVATE LIMITED';
   const pageHeader=()=>{
    pdf.setFillColor(255,255,255);pdf.rect(0,0,pageW,pageH,'F');
    pdf.setFillColor(16,46,40);pdf.rect(0,0,pageW,31,'F');
    pdf.setFillColor(...teal);pdf.rect(0,28,pageW,2.2,'F');
    pdf.setFillColor(...gold);pdf.rect(pageW-36,0,36,1.6,'F');
    pdf.setTextColor(255,255,255);pdf.setFont('helvetica','bold');pdf.setFontSize(10);
    const companyLines=pdf.splitTextToSize(companyName,contentW-8).slice(0,1);pdf.text(companyLines,pageW/2,8,{align:'center'});
    pdf.setFontSize(15);pdf.text('PAL VERIFY',pageW/2,18,{align:'center'});
    pdf.setFont('helvetica','normal');pdf.setFontSize(7.5);pdf.setTextColor(215,237,226);pdf.text('FIELD VERIFICATION REPORT',pageW/2,25,{align:'center'});
    pdf.setDrawColor(211,224,216);pdf.setLineWidth(.35);pdf.rect(left,35,contentW,pageH-53,'S');y=39;
   };
   const ensureSpace=(height)=>{
    if(y+height>pageH-22){pdf.addPage();pageHeader()}
   };
   const section=(title)=>{
    ensureSpace(13);
    pdf.setFillColor(...navy);pdf.setDrawColor(...line);pdf.setLineWidth(.25);
    pdf.rect(left,y,contentW,9,'FD');pdf.setFillColor(...teal);pdf.rect(left,y,2.2,9,'F');
    pdf.setTextColor(255,255,255);pdf.setFont('helvetica','bold');pdf.setFontSize(8.2);
    pdf.text(title.toUpperCase(),left+5,y+6);y+=9;
   };
   const drawGrid=(items)=>{
    for(let i=0;i<items.length;i+=2){
     const row=items.slice(i,i+2);
     const cells=row.map(([label,value])=>{
      const cellW=row.length===1?contentW:contentW/2-3;
      pdf.setFont('helvetica','bold');pdf.setFontSize(7);const labelLines=pdf.splitTextToSize(String(label).replace(/_/g,' ').toUpperCase(),cellW-8);
      pdf.setFont('helvetica','normal');pdf.setFontSize(9);const valueLines=pdf.splitTextToSize(textValue(value),cellW-8);
      return {labelLines,valueLines,height:Math.max(14,4+labelLines.length*3.1+valueLines.length*4)};
     });
     const rowH=Math.max(...cells.map(c=>c.height));
     ensureSpace(rowH);
     pdf.setDrawColor(...line);pdf.setLineWidth(.3);pdf.rect(left,y,contentW,rowH,'S');
     if(row.length===2)pdf.line(left+contentW/2,y,left+contentW/2,y+rowH);
     row.forEach(([label,value],index)=>{
      const cell=cells[index],x=left+(row.length===2?index*contentW/2:0);
      pdf.setTextColor(...muted);pdf.setFont('helvetica','bold');pdf.setFontSize(7);pdf.text(cell.labelLines,x+4,y+4);
      pdf.setTextColor(...ink);pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.text(cell.valueLines,x+4,y+4+cell.labelLines.length*3.1+1.2);
     });
     y+=rowH;
    }
   };
   const drawGroupMemberRow=(people)=>{
    if(!people.length)return;
    const count=people.length,cellW=contentW/count,pad=2.2;
    const cells=people.map((person,index)=>{
     const lines=[];
     const addLine=(label,value)=>{if(value!==undefined&&value!==null&&String(value).trim())lines.push(...pdf.splitTextToSize(label+': '+String(value),cellW-pad*2));};
     addLine('MEMBER '+(index+1),'');
     addLine('Name',person.customer_name||person.member_name);
     addLine('Father',person.father_name||person.father_spouse_name);
     addLine('Phone',person.mobile||person.phone_number||person.phone);
     addLine('Address',person.address||person.full_address);
     return lines.length?lines:['Member details not available'];
    });
    const rowH=Math.max(20,...cells.map(lines=>8+lines.length*3.5));
    ensureSpace(rowH);
    pdf.setDrawColor(...line);pdf.setLineWidth(.35);pdf.rect(left,y,contentW,rowH,'S');
    for(let index=1;index<count;index++)pdf.line(left+index*cellW,y,left+index*cellW,y+rowH);
    cells.forEach((lines,index)=>{
     const x=left+index*cellW+pad;
     pdf.setFont('helvetica','normal');pdf.setFontSize(6.2);pdf.setTextColor(...ink);
     pdf.text(lines,x,y+5,{maxWidth:cellW-pad*2});
    });
    y+=rowH;
   };
   const imageToDataUrl=async(path)=>{
    // Prefer the authenticated Storage download; fall back to a short-lived signed URL.
    let blob=null;
    const downloaded=await db.storage.from('field-report-photos').download(path);
    if(!downloaded.error)blob=downloaded.data;
    if(!blob){
     const signed=await db.storage.from('field-report-photos').createSignedUrl(path,300);
     if(signed.error||!signed.data?.signedUrl)throw new Error('Photo could not be accessed: '+(downloaded.error?.message||signed.error?.message||'No photo URL returned.'));
     const response=await fetch(signed.data.signedUrl);
     if(!response.ok)throw new Error('Photo download failed ('+response.status+').');
     blob=await response.blob();
    }
    if(!blob)throw new Error('Photo file was not returned by Storage.');
    const objectUrl=URL.createObjectURL(blob);
    try{
     const img=await new Promise((resolve,reject)=>{
      const element=new Image();
      element.onload=()=>resolve(element);
      element.onerror=()=>reject(new Error('Photo image could not be decoded.'));
      element.src=objectUrl;
     });
     const canvas=document.createElement('canvas');
     canvas.width=img.naturalWidth||img.width;canvas.height=img.naturalHeight||img.height;
     const context=canvas.getContext('2d');
     if(!context)throw new Error('Could not prepare photo for PDF.');
     context.drawImage(img,0,0);
     return canvas.toDataURL('image/jpeg',0.9);
    }finally{URL.revokeObjectURL(objectUrl)}
   };
   const typeReports=reports.map(report=>{
    const rawType=String(report.verification_type||'').trim();
    return {report,type:rawType||String((caseRow.verification_types||[])[0]||caseRow.type||'Verification')};
   });
   const typeDecisions=[];
   for(let index=0;index<typeReports.length;index++){
    const {report:r,type}=typeReports[index];
    // Use the Add Case details belonging to this verification type on its PDF page.
    const typeDetail=caseRow.verification_details?.[type]||{};
    const groupPeople=Array.isArray(typeDetail.group_people)?typeDetail.group_people:[];
    const groupNames=groupPeople.map(person=>person.customer_name).filter(Boolean).join(', ');
    const groupPhones=groupPeople.map(person=>person.mobile||person.phone_number).filter(Boolean).join(', ');
    const groupAddresses=groupPeople.map(person=>person.address).filter(Boolean).join(' | ');
    const isGroupType=normalizeType(type)==='sligroupverification';
    const customerRows=[
     ...(normalizeType(type)==='documentverification'?[['Document Name',typeDetail.document_name||(Array.isArray(typeDetail.document_types)?typeDetail.document_types.join(', '):'')||caseRow.document_name]]:[]),
     ['Customer Name',typeDetail.customer_name||typeDetail.applicant_name||typeDetail.employee_name||caseRow.customer_name||caseRow.employee_name||customerName],
     ['Father/Spouse Name',typeDetail.father_name||typeDetail.father_spouse_name],
     ['Phone Number',typeDetail.phone_number||typeDetail.mobile||caseRow.phone||caseRow.phone_number],
     ['Case Number',caseRow.case_number],
     ['Customer Address',typeDetail.address||typeDetail.full_address||typeDetail.customer_address||caseRow.full_address||caseRow.customer_full_address||caseRow.address||caseRow.customer_address]
    ].filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='');
    // Each verification type starts on its own report page, with its own details repeated.
    if(index>0)pdf.addPage();
    pageHeader();
    section(isGroupType?'Group Member Details':'Customer Details');
    if(isGroupType){
     drawGroupMemberRow(groupPeople);
     section('Verification Information');
     drawGrid([['Verification ID',caseRow.case_number||r.case_number],['Company Name',caseRow.company_name||caseRow.organization_name||'—'],['Product - Code',[caseRow.product_name,caseRow.product_code||caseRow.product_short_code].filter(Boolean).join(' - ')||caseRow.product_name||'—']].filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!==''));
    }else drawGrid(customerRows);
    const key=String(type).toLowerCase().replace(/[^a-z0-9]+/g,'_');
    const findings=r.findings&&typeof r.findings==='object'?r.findings:{};
    const review=findings._supervisor_reviews?.[key]||{};
    const supervisorText=String(review.remark||'').trim();
    const decision=String(review.decision||'').trim();
    typeDecisions.push({type,decision});
    section(type);
    const autoNarrative=String(findings[key+'_auto_narrative']||'').trim();
    if(autoNarrative){section('Automatically Generated Field Report');const narrativeLines=pdf.splitTextToSize(autoNarrative,contentW-8);const narrativeHeight=Math.max(14,narrativeLines.length*4.4+8);ensureSpace(narrativeHeight);pdf.setDrawColor(...line);pdf.setLineWidth(.3);pdf.rect(left,y,contentW,narrativeHeight,'S');pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.setTextColor(...ink);pdf.text(narrativeLines,left+4,y+6);y+=narrativeHeight;}
    const fieldPrefix=key+'_';
    const knownFields=getVerificationFields(type).map(([field,label])=>({key:fieldPrefix+field,label}));
    const usedFieldKeys=new Set();
    const detailRows=[];
    knownFields.forEach(item=>{
     usedFieldKeys.add(item.key);
     const value=findings[item.key];
     if(value!==undefined&&value!==null&&String(value).trim()!=='')detailRows.push([item.label,value]);
    });
    Object.entries(findings).forEach(([field,value])=>{
     if(field.startsWith(fieldPrefix)&&!field.endsWith('_visit_photo_paths')&&!field.endsWith('_section_remarks')&&!usedFieldKeys.has(field)&&value!==undefined&&value!==null&&String(value).trim()!==''){
      const label=field.slice(fieldPrefix.length).replace(/_/g,' ').replace(/\b\w/g,ch=>ch.toUpperCase());
      detailRows.push([label,value]);
     }
    });
    // Keep the report simple: supervisor's paragraph and its related photos only.
    // PDF photos must come only from this Verifier's submitted photos for this verification type.
    // Never fall back to aggregated report.photo_paths, which may contain unrelated uploads.
    const paths=Array.isArray(findings[key+'_visit_photo_paths'])?findings[key+'_visit_photo_paths']:[];
    const photoData=[];
    for(const photoPath of paths){try{photoData.push(await imageToDataUrl(photoPath))}catch(photoError){console.warn('Could not add report photo:',photoError)}}
    const remarkLines=supervisorText?pdf.splitTextToSize(supervisorText,contentW-8):[];
    if(supervisorText){section('Supervisor Remark');const remarkHeight=Math.max(12,remarkLines.length*4.2+7);ensureSpace(remarkHeight);pdf.setDrawColor(...line);pdf.setLineWidth(.3);pdf.rect(left,y,contentW,remarkHeight,'S');pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.setTextColor(...ink);pdf.text(remarkLines,left+4,y+6);y+=remarkHeight;}
    if(photoData.length){section('Verification Photos');const photosPerRow=2,gap=6,cellW=(contentW-gap)/photosPerRow,cellH=66,rowH=70;for(let photoIndex=0;photoIndex<photoData.length;photoIndex+=photosPerRow){const batch=photoData.slice(photoIndex,photoIndex+photosPerRow);ensureSpace(rowH);const rowY=y;for(let j=0;j<batch.length;j++){const px=left+j*(cellW+gap);try{const props=pdf.getImageProperties(batch[j]);const scale=Math.min(cellW/props.width,cellH/props.height);const w=props.width*scale,h=props.height*scale;pdf.addImage(batch[j],'JPEG',px+(cellW-w)/2,rowY+(cellH-h)/2,w,h);}catch(photoError){console.warn('Could not render report photo:',photoError);}}y+=rowH;}}
    if(['positive','negative'].includes(decision.toLowerCase())){section('Final Result');ensureSpace(10);pdf.setFont('helvetica','bold');pdf.setFontSize(10);const decisionColor=decision.toLowerCase()==='positive'?[0,128,80]:[190,45,45];pdf.setTextColor(...decisionColor);pdf.text(decision.toUpperCase(),left+contentW-4,y+5,{align:'right'});y+=10;}
   }

   const safeCustomerName=String(customerName||'Customer').trim().replace(/[^a-z0-9-_]+/gi,'-').replace(/^-+|-+$/g,'')||'Customer';
   const totalPages=pdf.getNumberOfPages();
   for(let page=1;page<=totalPages;page++){
    pdf.setPage(page);
    pdf.setDrawColor(205,210,215);pdf.setLineWidth(.25);pdf.line(left,pageH-13,pageW-right,pageH-13);
    pdf.setTextColor(105,110,115);pdf.setFont('helvetica','normal');pdf.setFontSize(7);
    pdf.text('System Generated Report  |  Signature Not Required',pageW/2,pageH-8,{align:'center'});
    pdf.text('PAL VERIFY  |  '+page+' / '+totalPages,pageW-right,pageH-8,{align:'right'});
   }
   const fileName='PAL-VERIFY-'+safeCustomerName+'-Final-Report.pdf';
   await saveGeneratedPdf(pdf,fileName);
  }catch(err){setError('Could not generate PDF: '+(err?.message||String(err)))}
  finally{setLoading(false)}
 }
 if(!authReady)return <main className="auth"><section className="auth-card"><div className="brand"><img className="logo-img" src={import.meta.env.BASE_URL+"pal-verify-user-logo.jpg?v=20261228-2"} alt="PAL VERIFY Eagle Logo"/> PAL VERIFY</div><p className="muted">Restoring your secure login session...</p></section></main>;
 if(!db)return <div className="setup"><div className="brand big"><img className="logo-img" src={import.meta.env.BASE_URL+"pal-verify-user-logo.jpg?v=20261228-2"} alt="PAL VERIFY Eagle Logo"/> PAL VERIFY</div><h1>Connect your Supabase project</h1><p>The app source is ready. Add your Supabase URL and anon/publishable key in GitHub repository secrets or deployment environment variables.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_ANON_KEY</code><p>Then run the SQL in <b>supabase/schema.sql</b> once in Supabase SQL Editor.</p></div>;
 if(recovery)return <main className="auth"><section className="auth-card"><div className="brand"><img className="logo-img" src={import.meta.env.BASE_URL+"pal-verify-user-logo.jpg?v=20261228-2"} alt="PAL VERIFY Eagle Logo"/> PAL VERIFY</div><h1>Set a new password</h1><form onSubmit={updatePassword}><label>New password</label><input type="password" minLength="6" required value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="At least 6 characters"/><button className="primary wide">Update password</button></form>{error&&<p className="error">{error}</p>}</section></main>;
 if(!session&&authMode==='forgot')return <main className="auth"><section className="auth-card"><div className="brand"><img className="logo-img" src={import.meta.env.BASE_URL+"pal-verify-user-logo.jpg?v=20261228-2"} alt="PAL VERIFY Eagle Logo"/> PAL VERIFY</div><h1>Reset password</h1><form onSubmit={sendReset}><label>Email address</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/><button className="primary wide">Send reset link</button></form>{error&&<p className="error">{error}</p>}<button className="link" onClick={()=>{setAuthMode('login');setError('')}}>Back to login</button></section></main>;
 if(!session)return <main className="auth"><section className="auth-card"><div className="brand"><img className="logo-img" src={import.meta.env.BASE_URL+"pal-verify-user-logo.jpg?v=20261228-2"} alt="PAL VERIFY Eagle Logo"/> PAL VERIFY</div><p className="muted">Field verification management system</p><h1>{authMode==='login'?'Welcome back':'Company registration'}</h1><form onSubmit={authMode==='login'?login:signup}><label>Select role</label><select value={role} onChange={e=>{setRole(e.target.value);setAuthMode('login');setError('')}}><option value="admin">Admin</option><option value="company">Company</option><option value="supervisor">Supervisor</option><option value="verifier">Verifier</option></select><label>Email address</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/><label>Password</label><input type="password" minLength="6" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/>{authMode==='signup'&&role==='company'&&<><label>Company pass/code</label><input value={passcode} onChange={e=>setPasscode(e.target.value)} required/></>}<button className="primary wide">{authMode==='login'?'Sign in':'Register company'}</button></form>{error&&<p className="error">{error}</p>}{pendingConfirmation&&<button className="link" onClick={resendConfirmation}>Resend confirmation email</button>}<button className="link" onClick={()=>{setAuthMode('forgot');setError('')}}>Forgot password?</button><button className="link" onClick={()=>{setAuthMode(authMode==='login'?'signup':'login');setError('')}}>{authMode==='login'?'New company? Create an account':'Already registered? Sign in'}</button><p className="tiny">{role==='admin'?'Admin accounts are created securely and cannot be self-registered.':role==='company'?'Only Company accounts can self-register using a valid Company pass/code.':'This role is created by Admin. Use the ID and password provided by Admin.'}</p></section></main>
 const normalizedRole=String(profile?.role||'').toLowerCase();
 const nav=[['Dashboard',LayoutDashboard],...(normalizedRole==='admin'?[['Company Summary',Building2]]:[]),['My Profile',UserRound],[normalizedRole==='supervisor'?'Assign Cases':normalizedRole==='verifier'?'Verification Case':'Add Case',ClipboardList,'Verification Cases'],...(['admin','company'].includes(normalizedRole)?[['Billing',FileDown]]:[]),...(['admin','supervisor','verifier'].includes(normalizedRole)?[['Salary',Wallet]]:[]),...(['admin','supervisor','company'].includes(normalizedRole)?[[normalizedRole==='supervisor'?'Submit Review':'Field Reports',ClipboardList,normalizedRole==='supervisor'?'Field Reports':undefined]]:[]),...(['admin','supervisor'].includes(normalizedRole)?[['Team & Users',Users]]:[]),...(['admin','supervisor','verifier'].includes(normalizedRole)?[['Attendance',Clock]]:[])];
 return <div className="app"><aside className={mobile?'sidebar open':'sidebar'}><div className="brand"><img className="logo-img" src={import.meta.env.BASE_URL+"pal-verify-user-logo.jpg?v=20261228-2"} alt="PAL VERIFY Logo"/> PAL VERIFY</div><div className="role-chip">{profile?.role||'user'} workspace</div><nav>{nav.map(([n,I,target])=><button className={page===(target||n)?'active':''} onClick={()=>{if(n==='Create Case'){openCaseForm()}else{setPage(target||n);if((target||n)==='Field Reports')loadFieldReports()}setMobile(false)}}><I size={18}/>{n}</button>)}</nav><div className="side-bottom"><div className="user"><div className="avatar">{(profile?.full_name||'P')[0].toUpperCase()}</div><div><b>{profile?.full_name||profile?.email}</b><small>{profile?.email}</small></div></div><button className="logout" onClick={()=>db.auth.signOut()}><LogOut size={17}/> Sign out</button></div></aside>{mobile&&<button type="button" className="mobile-sidebar-backdrop" aria-label="Close menu" onClick={()=>setMobile(false)}/>}<main className={'main page-'+page.toLowerCase().replace(/[^a-z0-9]+/g,'-')} onTouchStart={e=>{const target=e.target;if(target.closest?.("input,textarea,select,button,a,[contenteditable=true]")){pullRefreshStartRef.current=null;return}pullRefreshStartRef.current=(window.scrollY<=2&&e.touches?.[0]?.clientY>0)?e.touches[0].clientY:null}} onTouchEnd={e=>{const start=pullRefreshStartRef.current;pullRefreshStartRef.current=null;if(start===null||window.scrollY>2)return;const end=e.changedTouches?.[0]?.clientY;if(typeof end==="number"&&end-start>90)handlePullRefresh()}}>{pullRefreshing&&<div className="pull-refresh-indicator"><span className="pull-refresh-spinner"/><span>Refreshing...</span></div>}<header><button className="mobile-menu" onClick={()=>setMobile(!mobile)}><Menu/></button><div className="page-title"><div><h1>{page==='Verification Cases'?(normalizedRole==='supervisor'?'Assign Cases':normalizedRole==='verifier'?'Verification Case':'Add Case'):page}</h1><p className="muted">Good day, {profile?.full_name||'User'}</p></div></div><span className="role-chip desktop">{profile?.role}</span>{profile&&<div className="notification-wrap" ref={notificationWrapRef}><button type="button" className="secondary notification-button" onClick={()=>setShowNotifications(v=>!v)} aria-label="Notifications">🔔 {notifications.filter(n=>!n.read_at).length>0&&<b>{notifications.filter(n=>!n.read_at).length}</b>}</button>{showNotifications&&<div className="notification-menu"><strong>Case Notifications</strong>{notifications.length===0?<p className="muted">No notifications.</p>:notifications.map(n=><button key={n.id} className="notification-item" onClick={async()=>{if(n.id&&session?.user?.id){const stamp=new Date().toISOString();const{error:readError}=await db.from('user_notifications').update({read_at:stamp}).eq('id',n.id).eq('user_id',session.user.id);if(readError)setError('Could not mark notification as read: '+readError.message);else setNotifications(old=>old.map(item=>item.id===n.id?{...item,read_at:stamp}:item));}setPage(n.kind==='report'?'Field Reports':'Verification Cases');setShowNotifications(false)}}><b>{n.title||(n.kind==='report'?'Field Report Update':n.kind==='returned'?'Case returned by verifier':n.role==='supervisor'?'New case assigned to you':'New case assigned')}</b><span>{n.case_number||n.customer_name||n.id}</span><small>{n.message||n.customer_name||''}{n.kind==='returned'&&n.reason?' · '+n.reason:''}</small></button>)}{notifications.length>0&&<button className="link" onClick={clearNotifications}>Clear notifications</button>}</div>}</div>}</header>{error&&<div className="notice">{error}<button onClick={()=>setError('')}><X size={16}/></button></div>}
 {page==='My Profile'&&<section className="panel profile-panel"><div className="profile-hero"><div className="profile-avatar">{profilePhotoUrl?<img src={profilePhotoUrl} alt="Employee profile photo" style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:'inherit'}}/>:String(profile?.full_name||'P').trim().charAt(0).toUpperCase()}</div><div className="profile-heading"><h2>{profile?.full_name||'My Profile'}</h2><p>{profile?.role==='admin'?'ADMIN':(profile?.designation||profile?.role||'Team Member')}</p></div></div><div className="profile-toolbar">{profile?.role==='admin'&&<button className="secondary" onClick={()=>{setProfileForm({full_name:profile?.full_name||'',company_name:profile?.company_name||'',company_email:profile?.company_email||'',company_phone:profile?.company_phone||''});setShowProfileForm(true)}}>Edit Profile</button>}<button className="secondary" onClick={()=>setShowIdCardPreview(true)}><Eye size={16}/> View ID Card</button><button className="primary" onClick={downloadMyIdCard}><FileDown size={16}/> Download ID Card</button></div><div className="profile-section-title">Personal & Work Information</div><div className="profile-details">{profile?.role!=='company'&&<div className="profile-detail"><label>Employee ID</label><strong>{profile?.employee_id||'Not assigned'}</strong></div>}<div className="profile-detail"><label>Company Name</label><strong>{profile?.company_name||'—'}</strong></div>{profile?.role!=='company'&&<div className="profile-detail"><label>Employee Name</label><strong>{profile?.full_name||'—'}</strong></div>}<div className="profile-detail"><label>Designation</label><strong>{profile?.role==='admin'?'ADMIN':(profile?.designation||profile?.role||'—')}</strong></div><div className="profile-detail profile-detail-wide"><label>Address with PIN Code</label><strong>{profile?.address||'Address not updated'}</strong></div></div></section>}{showIdCardPreview&&<div className="overlay" onClick={()=>setShowIdCardPreview(false)}><section className="modal" role="dialog" aria-modal="true" aria-label="ID Card Preview" onClick={e=>e.stopPropagation()} style={{maxWidth:520,width:'min(96vw,520px)',padding:18}}><div className="panel-head"><div><h2 style={{margin:0}}>Employee ID Card</h2><p className="muted" style={{margin:'4px 0 0'}}>Landscape professional identity card</p></div><button type="button" className="icon-btn" aria-label="Close" onClick={()=>setShowIdCardPreview(false)}><X/></button></div><div style={{width:'100%',maxWidth:430,aspectRatio:'1.585',margin:'16px auto',overflow:'hidden',background:'#fff',color:'#2d3a48',border:'1px solid #d9e0e6',position:'relative',fontFamily:'Arial,sans-serif'}}><div style={{height:'27%',display:'flex',alignItems:'center',padding:'0 5%',gap:12,background:'#fff'}}><img src={import.meta.env.BASE_URL+'pal-verify-user-logo.jpg'} alt="PAL VERIFY logo" style={{width:'13%',height:'78%',objectFit:'contain'}}/><div style={{textAlign:'left'}}><div style={{fontWeight:800,fontSize:'clamp(15px,4vw,21px)',letterSpacing:.5,color:'#1c3044'}}>PAL VERIFY</div><div style={{fontSize:'clamp(6px,1.5vw,8px)',color:'#687582',marginTop:2}}>EMPLOYEE IDENTITY CARD</div></div></div><div style={{height:1,background:'#cbd3db',margin:'0 5%'}}/><div style={{display:'flex',height:'70%',padding:'4% 5%',gap:'5%',alignItems:'center'}}><div style={{width:'25%',height:'84%',flexShrink:0,overflow:'hidden',background:'#f3f5f7',display:'grid',placeItems:'center'}}>{profilePhotoUrl?<img src={profilePhotoUrl} alt="Employee" style={{width:'100%',height:'100%',objectFit:'cover'}}/>:<span style={{fontSize:10,color:'#718096'}}>PHOTO</span>}</div><div style={{minWidth:0,flex:1,textAlign:'left'}}><div style={{fontSize:'clamp(13px,3.7vw,19px)',fontWeight:750,color:'#1c3044',lineHeight:1.15,overflowWrap:'anywhere'}}>{profile?.full_name||'Employee Name'}</div><div style={{fontSize:'clamp(7px,1.8vw,10px)',fontWeight:600,color:'#687582',marginTop:4,textTransform:'uppercase'}}>{profile?.role==='admin'?'ADMIN':(profile?.designation||profile?.role||'Team Member')}</div><div style={{borderTop:'1px solid #d9e0e6',marginTop:8,paddingTop:6}}><div style={{fontSize:7,fontWeight:700,color:'#687582',letterSpacing:.5}}>EMPLOYEE ID</div><div style={{fontSize:'clamp(10px,2.8vw,14px)',fontWeight:750,color:'#1c3044',marginTop:2}}>{profile?.employee_id||'NOT ASSIGNED'}</div></div><div style={{display:'grid',gridTemplateColumns:'58px minmax(0,1fr)',gap:'4px 8px',fontSize:'clamp(7px,1.8vw,9px)',marginTop:7,color:'#34465b'}}><b style={{color:'#687582'}}>COMPANY</b><span>{profile?.company_name||'PAL VERIFY'}</span><b style={{color:'#687582'}}>PHONE</b><span>{profile?.phone||'—'}</span><b style={{color:'#687582'}}>ADDRESS</b><span style={{overflowWrap:'anywhere'}}>{profile?.address||'—'}</span></div></div></div></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowIdCardPreview(false)}>Close</button><button type="button" className="primary" onClick={downloadMyIdCard}><FileDown size={15}/> Download PDF</button></div></section></div>}
 {page==='Dashboard'&&<><div className="dashboard-status-tabs">{[...(normalizedRole==='supervisor'?[{label:'All Cases',status:'All',count:visible.length},{label:'New Case',status:'New',count:visible.filter(c=>c.status!=='Completed'&&!c.verifier_id&&!(c.verification_assignments||[]).some(a=>a.verifier_id&&a.status!=='Returned')&&!caseReturnReasons[c.id]).length}]:[{label:'All Cases',status:'All',count:visible.length}]),{label:'Pending',status:'Pending',count:visible.filter(c=>c.status==='Pending').length},{label:'In Progress',status:'In Progress',count:visible.filter(c=>c.status==='In Progress').length},{label:'Completed',status:'Completed',count:visible.filter(c=>c.status==='Completed').length},...(normalizedRole==='supervisor'?[{label:'Return',status:'Returned',count:returnedSupervisorCases.length}]:[])].map(item=><button key={item.status} className={'dashboard-status-tab '+(dashboardStatusFilter===item.status?'selected':'')+(item.status==='Returned'?' returned-status-tab':'')} onClick={()=>setDashboardStatusFilter(item.status)}><span>{item.label}</span><b>{item.count}</b></button>)}</div><section className="panel"><DashboardCaseActivity rows={[...(dashboardStatusFilter==='Returned'?returnedSupervisorCases:visible.filter(c=>dashboardStatusFilter==='New'?(c.status!=='Completed'&&!c.verifier_id&&!(c.verification_assignments||[]).some(a=>a.verifier_id&&a.status!=='Returned')&&!caseReturnReasons[c.id]):dashboardStatusFilter==='All'||c.status===dashboardStatusFilter))].sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,10)} role={normalizedRole} returnReasons={caseReturnReasons} users={users} onReassign={openVerifierAssignment} onAssignSupervisor={openSupervisorAssignment} onView={['admin','company','supervisor'].includes(profile?.role)?openCaseDetails:openFieldReport} onStatusClick={status=>{setDashboardStatusFilter(status);setQuery('');setPage('Verification Cases')}}/></section></>}
 {page==='Returned Cases'&&normalizedRole==='supervisor'&&<section className="panel returned-cases-page"><div className="panel-head"><div><h2>Returned Cases</h2><p className="muted">Cases sent back by Verifiers with their return reason.</p></div><button className="secondary" onClick={()=>setPage('Dashboard')}>Back to Dashboard</button></div>{returnedSupervisorCases.length===0?<div className="returned-cases-empty">No cases have been returned by your Verifiers.</div>:<div className="returned-cases-grid">{returnedSupervisorCases.map(c=>{const info=caseReturnReasons[c.id]||{};const returnedBy=users.find(u=>u.id===(info.supervisor_id||info.returned_by));return <details className="returned-case-card" key={c.id}><summary><div className="returned-case-summary-main"><div className="returned-case-summary-line"><b>{c.case_number||'Case'}</b><strong>{getGroupName(c)||c.customer_name||c.employee_name||'Customer'}</strong><span>RETURNED</span></div><div className="returned-case-summary-reason">Reason: {info.reason||'No reason provided'}</div></div><span className="returned-case-chevron">⌄</span></summary><div className="returned-case-details"><div className="returned-case-meta">{c.phone||'No phone number'} · {(c.verification_types?.length?c.verification_types:[c.type]).filter(Boolean).join(', ')||'Verification'}</div><div className="returned-case-reason"><b>Return Reason</b><p>{info.reason||'No reason provided'}</p></div><div className="returned-case-footer"><span>Returned by: <b>{returnedBy?.full_name||returnedBy?.email||'Supervisor'}</b><small>{info.created_at?new Date(info.created_at).toLocaleString():'Return date unavailable'}</small></span><button type="button" className="primary" onClick={()=>openVerifierAssignment(c)}>Reassign Verifier</button></div></div></details>})}</div>}</section>}
 {page==='Company Summary'&&normalizedRole==='admin'&&<section className="panel"><div className="panel-head"><div><h2>Company-wise Case Summary</h2><p className="muted">View each company’s cases and open its complete case list.</p></div><button className="secondary" onClick={loadData}><RefreshCw size={16}/> Refresh</button></div><div className="company-summary-grid">{companyStats.map(x=><article className="company-summary-card" key={x.user.id}><div className="company-summary-title"><div><b>{x.user.company_name||x.user.full_name||x.user.email}</b><small>{x.user.email}</small></div><span>{x.total} Cases</span></div><div className="company-summary-counts"><div><small>Pending</small><b>{x.pending}</b></div><div><small>In Progress</small><b>{x.inProgress}</b></div><div><small>Completed</small><b>{x.completed}</b></div></div><button className="primary" onClick={()=>setSelectedCompanyId(x.user.id)}>View All Cases</button></article>)}{!companyStats.length&&<div className="empty">No company accounts found.</div>}</div>{selectedCompany&&<div style={{marginTop:18}}><div className="panel-head"><div><h3>{selectedCompany.user.company_name||selectedCompany.user.full_name||selectedCompany.user.email} — All Cases</h3><p className="muted">{selectedCompany.total} total · {selectedCompany.pending} pending · {selectedCompany.completed} completed</p></div><button className="secondary" onClick={()=>setSelectedCompanyId(null)}>Close</button></div><CompanyCaseCards rows={selectedCompany.rows} users={users} onView={openCaseDetails} onAssignSupervisor={openSupervisorAssignment} onDelete={removeCase}/></div>}</section>}
 {page==='Verification Cases'&&<section className="panel"><div className="panel-head"><div><h2>{normalizedRole==='supervisor'?'Assign Cases':normalizedRole==='verifier'?'Verification Case':'Add Case'}</h2><p className="muted">{normalizedRole==='supervisor'?'View and manage cases assigned to you':'Create, assign and track field verification work'}</p></div><div className="actions"><button className="secondary" onClick={loadData}><RefreshCw size={16}/> Refresh</button>{['verifier','supervisor'].includes(normalizedRole)?<button className="primary" onClick={exportPDF}><FileDown size={16}/> MIS Report (PDF)</button>:<button className="secondary" onClick={exportPDF}><FileDown size={16}/> MIS Report (PDF)</button>}{['admin','company'].includes(profile?.role)&&<button className="primary" onClick={()=>{openCaseForm()}}><Plus size={17}/> {'Add New'}</button>}</div></div><div className="search"><Search size={17}/><input placeholder="Search case, customer, phone..." value={query} onChange={e=>setQuery(e.target.value)}/></div><VerificationCaseCards rows={visible} role={normalizedRole} users={users} onView={['admin','company','supervisor'].includes(profile?.role)?openCaseDetails:openFieldReport} onAssign={openVerifierAssignment} onAssignSupervisor={openSupervisorAssignment} onDelete={removeCase} onReturn={returnCaseToSupervisor} onReturnToAdminCompany={returnCaseToAdminCompany} returnReasons={caseReturnReasons}/></section>}
 {page==='Field Reports'&&<div className="field-reports-page">{error&&<div className="error" role="alert" style={{margin:"12px 0",padding:"12px 14px",borderRadius:10,whiteSpace:"pre-wrap"}}>{error}</div>}<div className="field-report-kpis"><article><span>{profile?.role==='company'?'Submitted Cases':'Total Reports'}</span><strong>{profile?.role==='company'?new Set(visibleFieldReports.map(r=>r.case_id).filter(Boolean)).size:supervisorDisplayReports.length}</strong><small>{profile?.role==='company'?'Cases with submitted field reports':'Submitted field reports'}</small></article><><article><span>Awaiting Review</span><strong>{allReportReviewCounts.pending}</strong><small>Verification types pending review</small></article><article><span>Reviewed</span><strong>{allReportReviewCounts.reviewed}</strong><small>Verification type reviews completed</small></article><article><span>Generated Reports</span><strong>{profile?.role==='company'?visibleFieldReports.length:supervisorDisplayReports.length}</strong><small>Total generated field reports</small></article></></div>{profile?.role!=='supervisor'&&<section className="panel field-report-section"><div className="panel-head"><div><h2>Customer-wise PDF Downloads</h2><p className="muted">Download all submitted field reports for each customer in one PDF.</p></div><button className="secondary" onClick={loadFieldReports}><RefreshCw size={16}/> Refresh</button></div><div className="search" style={{margin:"12px 0 16px"}}><Search size={17}/><input aria-label="Search customer field reports" placeholder="Search customer name, Case Number, phone..." value={reportSearch} onChange={e=>setReportSearch(e.target.value)}/></div>{visibleFieldReports.length===0?<div className="empty"><strong>No Field Reports Available</strong><p className="muted">Field verification reports will appear here once a Verifier successfully submits a report. Please check back later.</p></div>:<div className="customer-pdf-cards">{Array.from(new Set(supervisorDisplayReports.map(r=>r.case_id).filter(Boolean))).map(caseId=>({caseId,caseRow:cases.find(c=>c.id===caseId)})).filter(item=>item.caseRow).sort((a,b)=>(getGroupName(a.caseRow)||a.caseRow.customer_name||a.caseRow.employee_name||'Customer').localeCompare(getGroupName(b.caseRow)||b.caseRow.customer_name||b.caseRow.employee_name||'Customer')).filter(({caseRow})=>[getGroupName(caseRow),caseRow.customer_name,caseRow.employee_name,caseRow.case_number,caseRow.phone,caseRow.organization_name].filter(Boolean).join(' ').toLowerCase().includes(reportSearch.trim().toLowerCase())).map(({caseId,caseRow})=>{const displayName=getGroupName(caseRow)||caseRow.customer_name||caseRow.employee_name||'Customer';const caseReports=supervisorDisplayReports.filter(r=>r.case_id===caseId);return <article className="customer-pdf-card" key={caseId}><div className="customer-pdf-card-icon"><FileText size={19}/></div><div className="customer-pdf-card-copy"><strong>{displayName}</strong><small>{caseReports.length} submitted report(s) · {caseRow.case_number||'Case'}</small></div><button type="button" className="primary" disabled={loading} aria-live="polite" onClick={()=>downloadCustomerReportsPDF(displayName,caseId)}><FileDown size={16}/> {loading?'Generating PDF...':'Download PDF'}</button></article>})}</div>}</section>}{profile?.role!=='company'&&<section className="panel field-report-section"><div className="panel-head"><div><h2>Submitted Field Reports</h2><p className="muted">Search by Case Number and download each submitted report.</p></div></div><div className="search"><Search size={17}/><input placeholder="Search Case Number (e.g. PV-75)" value={reportSearch} onChange={e=>setReportSearch(e.target.value)}/></div>{supervisorDisplayReports.filter(r=>{const c=cases.find(x=>x.id===r.case_id);return !reportSearch.trim()||String(c?.case_number||'').toLowerCase().includes(reportSearch.trim().toLowerCase())}).length===0?<div className="empty"><strong>No Submitted Reports</strong><p className="muted">Submitted field reports will be displayed here when they become available.</p></div>:<div className="submitted-report-cards">{supervisorDisplayReports.filter(r=>{const c=cases.find(x=>x.id===r.case_id);return !reportSearch.trim()||String(c?.case_number||'').toLowerCase().includes(reportSearch.trim().toLowerCase())}).map(r=>{const c=cases.find(x=>x.id===r.case_id),v=users.find(x=>x.id===r.verifier_id);return <details className="submitted-report-card" key={r.id}><summary className="submitted-report-card-head"><div><b>{formatReportCaseNumber(c?.case_number)}</b><strong>{getGroupName(c)||c?.customer_name||c?.employee_name||'Customer'}</strong><small>{(c?.verification_types?.length?c.verification_types:[c?.type||r.verification_type||'Verification']).filter(Boolean).join(' + ')} · All types in one case · Tap to view</small></div>{(()=>{const counts=getCaseTypeReviewCounts(r,c);return <span className={'status '+(counts.pending===0?'completed':'pending')}>{counts.reviewed>0?'Reviewed '+counts.reviewed+'/'+counts.total:'Awaiting Review 0/'+counts.total}</span>})()}</summary><div className="submitted-report-card-meta"><span><b>Verifier:</b> {v?.full_name||v?.email||'Not available'}</span><span><b>Submitted:</b> {r.submitted_at?new Date(r.submitted_at).toLocaleString():'—'}</span><span><b>Remarks:</b> {r.remarks||'—'}</span></div><div className="submitted-report-card-actions">{!(String(profile?.role||'').toLowerCase()==='supervisor'&&(r.reviewed_at||r.final_status))&&<button className="secondary" onClick={()=>{setSelectedViewReport({...r,case_number:c?.case_number||''});setFinalStatus(r.final_status||'');setSupervisorRemarks(r.supervisor_remarks||'');setSupervisorReviewDrafts(Object.fromEntries((c?.verification_types?.length?c.verification_types:[c?.type||'Verification']).filter(Boolean).map(t=>{const k=String(t).toLowerCase().replace(/[^a-z0-9]+/g,'_');const v=r.findings?._supervisor_reviews?.[k]||{};return [k,{remark:v.remark||'',decision:v.decision||''}]})))}}>{String(profile?.role||'').toLowerCase()==='supervisor'?'Review / Add Remark':'View Report'}</button>}{['admin','company'].includes(String(profile?.role||'').toLowerCase())&&<button className="primary" disabled={loading} onClick={()=>downloadCustomerReportsPDF(getGroupName(c)||c?.customer_name||c?.employee_name||'Unknown Customer',r.case_id)}><FileDown size={16}/> Download Final PDF</button>}</div></details>})}</div>}</section>}</div>}
 {page==='Team & Users'&&<section className="panel team-users-panel" style={{padding:12}}><div className="panel-head" style={{alignItems:'center',gap:8,flexWrap:'wrap',marginBottom:12}}><div><h2 style={{margin:'0 0 3px',fontSize:18}}>Team & Users</h2><p className="muted" style={{margin:0,fontSize:11}}>Team member profiles</p><small className="team-users-count">{users.length} {users.length===1?'Member':'Members'}</small></div>{profile?.role==='admin'&&<button className="primary" style={{fontSize:11,padding:'7px 10px'}} onClick={()=>setShowUserForm(true)}><Plus size={14}/> Create Account</button>}</div>{users.length===0?<div className="empty-state" style={{textAlign:'center',padding:24}}>No team members found.</div>:<div className="team-users-grid team-users-profile-grid">{users.map(u=><article key={u.id} className="team-user-card team-user-profile-card"><div className="team-user-profile-head"><span className="team-user-profile-avatar">{(u.full_name||u.email||'U')[0].toUpperCase()}</span><div className="team-user-profile-identity"><b>{u.full_name||'User'}</b><small>{u.email||'—'}</small></div><span className={'team-user-role role-'+String(u.role||'user').toLowerCase()}>{String(u.role||'user').replace(/^./,x=>x.toUpperCase())}</span></div><div className="team-user-profile-details">{u.employee_id&&<div><small>Employee ID</small><b>{u.employee_id}</b></div>}{u.company_name&&<div><small>Company</small><b>{u.company_name}</b></div>}{u.designation&&<div><small>Designation</small><b>{u.designation}</b></div>}{u.phone&&<div><small>Phone</small><b>{u.phone}</b></div>}</div>{profile?.role==='admin'&&<div className="team-user-profile-actions"><button className="secondary" disabled={loading} onClick={()=>{setEditingProfileUser(u);setAdminEmployeePhoto(null);setAdminEmployeePhotoPreview('');setAdminProfileForm({full_name:u.full_name||'',company_name:u.company_name||'',designation:u.designation||'',employee_id:u.employee_id||'',user_id:u.user_id||'',address:u.address||'',phone:u.phone||''})}}>Edit Profile</button><select aria-label={'Role for '+u.email} value={u.role} disabled={u.id===session.user.id} onChange={e=>changeUserRole(u,e.target.value)}>{roles.map(r=><option value={r}>{r[0].toUpperCase()+r.slice(1)}</option>)}</select>{(u.email||'').toLowerCase()!=='bijupalacc@gmail.com'&&u.id!==session.user.id&&<button className="danger" disabled={loading} onClick={()=>deleteUser(u)}>Delete</button>}</div>}</article>)}</div>}</section>}
 {page==='Billing'&&['admin','company'].includes(profile?.role)&&<Billing db={db} profile={profile}/>}
  {page==='Salary'&&<Salary db={db} profile={profile}/>}
 {page==='Attendance'&&<Attendance db={db} user={session.user} role={profile?.role} users={users}/>}
 </main>{returningCase&&<div className="overlay"><form className="modal" onSubmit={submitCaseReturn}><div className="panel-head"><div><h2>{returnTarget==='admin_company'?'Return Case to Admin / Company':'Return Case to Supervisor'}</h2><p className="muted">Case {returningCase.case_number||'—'} · {returningCase.customer_name||''}</p></div><button type="button" className="icon-btn" aria-label="Close" onClick={()=>setReturningCase(null)}><X/></button></div>{returnTarget==='supervisor'&&(returningCase.assigned_verification_types?.length>1)&&<><label htmlFor="case-return-type">Select Return Option</label><select id="case-return-type" required value={returningVerificationType} onChange={e=>setReturningVerificationType(e.target.value)}><option value="__ALL__">Return All Assigned Types Together</option>{returningCase.assigned_verification_types.map(type=><option key={type} value={type}>Only {type}</option>)}</select></>}{returnTarget==='supervisor'&&(returningCase.assigned_verification_types?.length===1)&&<p className="muted">Verification Type: <b>{returningCase.assigned_verification_types[0]}</b> (only one assigned type)</p>}<label htmlFor="case-return-reason">Reason for returning</label><textarea id="case-return-reason" required autoFocus rows={5} maxLength={1000} value={returnReasonDraft} onChange={e=>setReturnReasonDraft(e.target.value)} placeholder={returnTarget==='admin_company'?'Please explain why this case is being returned to Admin / Company...':'Please explain why this case is being returned to the Supervisor...'} style={{minHeight:130}}/><small className="muted">{returnTarget==='admin_company'?'Admin and Company will receive this case and your return reason.':'The Supervisor will be able to see this return reason.'}</small><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setReturningCase(null)}>Cancel</button><button className="primary" disabled={loading||!returnReasonDraft.trim()}>{loading?'Returning...':(returnTarget==='admin_company'?'Return to Admin / Company':'Confirm Return')}</button></div></form></div>}{showProfileForm&&<div className="overlay"><form className="modal" onSubmit={saveProfile}><div className="panel-head"><h2>Edit My Profile</h2><button type="button" className="icon-btn" onClick={()=>setShowProfileForm(false)}><X/></button></div><div className="form-grid"><div className="full"><label>Full Name</label><input required maxLength="100" value={profileForm.full_name} onChange={e=>setProfileForm({...profileForm,full_name:e.target.value})}/></div><div className="full"><label>Company Name</label><input maxLength="150" value={profileForm.company_name} readOnly={profile?.role!=='admin'} onChange={e=>setProfileForm({...profileForm,company_name:e.target.value})}/>{profile?.role!=='admin'&&<small className="muted">Company Name can only be changed by Admin.</small>}</div><div className="full"><label>Admin Login Email (cannot be changed here)</label><input value={profile?.email||session.user.email||''} readOnly/></div><div className="full"><label>Company Email ID (shown on I-Card)</label><input type="email" value={profileForm.company_email||''} onChange={e=>setProfileForm({...profileForm,company_email:e.target.value})} placeholder="Enter company email ID"/></div><div className="full"><label>Company Phone Number (shown on I-Card)</label><input type="tel" value={profileForm.company_phone||''} onChange={e=>setProfileForm({...profileForm,company_phone:e.target.value})} placeholder="Enter company phone number"/></div></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowProfileForm(false)}>Cancel</button><button className="primary" disabled={loading}>{loading?'Saving...':'Save Profile'}</button></div></form></div>}{editingProfileUser&&<div className="overlay"><form className="modal" onSubmit={saveAdminUserProfile}><div className="panel-head"><div><h2>Edit User Profile</h2><p className="muted">{editingProfileUser.email}</p></div><button type="button" className="icon-btn" onClick={()=>setEditingProfileUser(null)}><X/></button></div><div className="form-grid"><div className="full"><label>Employee Name</label><input required value={adminProfileForm.full_name} onChange={e=>setAdminProfileForm(v=>({...v,full_name:e.target.value}))}/></div><div className="full"><label>Company Name</label><input value={adminProfileForm.company_name} onChange={e=>setAdminProfileForm(v=>({...v,company_name:e.target.value}))}/></div><div className="full"><label>Designation</label><input value={adminProfileForm.designation} onChange={e=>setAdminProfileForm(v=>({...v,designation:e.target.value}))}/></div><div className="full"><label>Employee ID</label><input value={adminProfileForm.employee_id} onChange={e=>setAdminProfileForm(v=>({...v,employee_id:e.target.value}))}/></div><div className="full"><label>User ID</label><input value={adminProfileForm.user_id} onChange={e=>setAdminProfileForm(v=>({...v,user_id:e.target.value}))} placeholder="Enter User ID"/></div><div className="full"><label>Address with Pin Code</label><textarea value={adminProfileForm.address} onChange={e=>setAdminProfileForm(v=>({...v,address:e.target.value}))}/></div><div className="full"><label>Employee Phone Number (shown on front of ID Card)</label><input type="tel" value={adminProfileForm.phone} onChange={e=>setAdminProfileForm(v=>({...v,phone:e.target.value}))} placeholder="Enter employee phone number"/></div><div className="full"><label>Employee Photo (shown on front of ID Card)</label><input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0]||null;setAdminEmployeePhoto(f);setAdminEmployeePhotoPreview(f?URL.createObjectURL(f):'')}}/>{adminEmployeePhotoPreview&&<div style={{marginTop:10}}><img src={adminEmployeePhotoPreview} alt="Employee photo preview" style={{width:88,height:88,objectFit:'cover',borderRadius:12,border:'2px solid #0b998f'}}/></div>}<small className="muted">JPG, PNG or WebP · Maximum 5 MB</small></div></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setEditingProfileUser(null)}>Cancel</button><button className="primary" disabled={loading}>{loading?'Saving...':'Save Profile'}</button></div></form></div>}{showUserForm&&<div className="overlay"><form className="modal" onSubmit={createUser}><div className="panel-head"><h2>Create User Account</h2><button type="button" className="icon-btn" onClick={()=>setShowUserForm(false)}><X/></button></div><div className="form-grid"><div className="full"><label>Full name</label><input required value={userForm.full_name} onChange={e=>setUserForm({...userForm,full_name:e.target.value})}/></div><div className="full"><label>Email address</label><input type="email" required value={userForm.email} onChange={e=>setUserForm({...userForm,email:e.target.value})}/></div><div className="full"><label>Temporary password (minimum 6 characters)</label><input type="password" minLength="6" required value={userForm.password} onChange={e=>setUserForm({...userForm,password:e.target.value})}/></div><div className="full"><label>Account role</label><select value={userForm.role} onChange={e=>setUserForm({...userForm,role:e.target.value})}>{roles.map(r=><option value={r}>{r[0].toUpperCase()+r.slice(1)}</option>)}</select></div>{userForm.role==='company'&&<div className="full"><label>Company pass/code</label><input required value={userForm.company_code} onChange={e=>setUserForm({...userForm,company_code:e.target.value})}/></div>}</div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowUserForm(false)}>Cancel</button><button disabled={loading} className="primary">{loading?'Creating...':'Create Account'}</button></div></form></div>}{assignSupervisorTarget&&<div className="overlay"><div className="modal"><div className="panel-head"><div><h2>{assignSupervisorTarget.supervisor_id?'Change Supervisor':'Assign to Supervisor'}</h2><p className="muted">Case: {assignSupervisorTarget.case_number||'—'}</p></div><button type="button" className="icon-btn" onClick={()=>setAssignSupervisorTarget(null)}><X/></button></div><div className="form-grid"><div className="full"><label>Supervisor</label><select value={selectedSupervisorId} onChange={e=>setSelectedSupervisorId(e.target.value)}><option value="">Select Supervisor</option>{users.filter(u=>u.role==='supervisor').map(u=><option key={u.id} value={u.id}>{u.full_name||u.email}</option>)}</select>{users.filter(u=>u.role==='supervisor').length===0&&<small className="muted">No Supervisor accounts found. Create a Supervisor account first.</small>}</div></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setAssignSupervisorTarget(null)}>Cancel</button><button type="button" className="primary" disabled={loading||!selectedSupervisorId} onClick={saveSupervisorAssignment}>{loading?'Assigning...':'Save Assignment'}</button></div></div></div>}{assignTarget&&<div className="overlay"><div className="modal"><div className="panel-head"><div><h2>{caseReturnReasons[assignTarget.id] ? 'Reassign Verifier' : 'Assign Verifier'}</h2><p className="muted">Case: {assignTarget.case_number||'—'}</p><small className="muted">Choose a Verifier separately for each verification type. You may select the same Verifier for every type or split them between different Verifiers.</small></div><button type="button" className="icon-btn" onClick={()=>setAssignTarget(null)}><X/></button></div><div className="form-grid">{(assignTarget.verification_types?.length?assignTarget.verification_types:[assignTarget.type]).filter(Boolean).map(type=>{const detail=(assignTarget.verification_details||{})[type]||{};const groupPeople=Array.isArray(detail.group_people)?detail.group_people:[];const address=groupPeople.map(p=>p.address).filter(Boolean).join(' • ')||detail.address||assignTarget.address||'Address not entered';return <div className="full" key={type} style={{padding:'12px',border:'1px solid var(--border,#d8dee8)',borderRadius:10}}><label style={{fontWeight:750}}>{type}</label><small className="muted" style={{display:'block',margin:'4px 0 8px'}}>Address: {address}</small>{(()=>{const existing=(assignTarget.verification_assignments||[]).find(a=>a.verification_type===type);const assignedUser=existing&&users.find(u=>u.id===existing.verifier_id);return existing?<div className="assigned-chip" style={{display:'inline-flex',marginTop:4}}><span className="assigned-chip-dot"/>Assigned to {assignedUser?.full_name||assignedUser?.email||'Verifier'} · Locked until returned</div>:<select value={selectedTypeVerifierIds[type]||''} onChange={e=>setSelectedTypeVerifierIds(prev=>({...prev,[type]:e.target.value}))}><option value="">Select Verifier</option>{users.filter(u=>u.role==='verifier').map(u=><option key={u.id} value={u.id}>{u.full_name||u.email}</option>)}</select>})()}</div>})}{users.filter(u=>u.role==='verifier').length===0&&<small className="muted">No Verifiers found for your Company. Check that their Company Name matches your profile.</small>}</div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setAssignTarget(null)}>Cancel</button><button type="button" className="primary" disabled={loading||(assignTarget.verification_types?.length?assignTarget.verification_types:[assignTarget.type]).every(type=>(assignTarget.verification_assignments||[]).some(a=>a.verification_type===type))||(assignTarget.verification_types?.length?assignTarget.verification_types:[assignTarget.type]).some(type=>!(assignTarget.verification_assignments||[]).some(a=>a.verification_type===type)&&!selectedTypeVerifierIds[type])} onClick={saveVerifierAssignment}>{loading?'Assigning...':(assignTarget.verification_types?.length?assignTarget.verification_types:[assignTarget.type]).every(type=>(assignTarget.verification_assignments||[]).some(a=>a.verification_type===type))?'All Types Assigned':'Save Assignments'}</button></div></div></div>}{showForm&&<div className="overlay"><form className="modal add-case-modal" autoComplete="new-password" onSubmit={saveCase}><div className="panel-head"><h2>{form.id?'Edit case':'New verification case'}</h2></div><div className="form-grid">{(form.verification_types||[]).length>0&&form._verification_types_confirmed?<div className="full"><div className="verification-type-selector"><div className="verification-type-selector-head"><div><strong>Selected Verification Types</strong><small>Your selected forms are ready below.</small></div><button type="button" className="secondary" onClick={()=>setForm(prev=>({...prev,_verification_types_confirmed:false}))}>Change</button></div><div style={{display:'flex',flexWrap:'wrap',gap:8,padding:'10px 0'}}>{(form.verification_types||[]).map(type=><span key={type} style={{display:'inline-flex',alignItems:'center',padding:'7px 11px',border:'1px solid var(--border,#dce3ec)',borderRadius:8,background:'var(--soft,#f7f9fc)',fontSize:13,fontWeight:650}}>{type}</span>)}</div></div></div>:<><div className="full"><label style={{fontSize:12,fontWeight:750,letterSpacing:'.3px',textTransform:'uppercase',marginBottom:4}}>Verification Type</label><div className="verification-type-selector"><div className="verification-type-selector-head"><div><strong>Select Verification Type</strong><small>Choose one or more categories. Each selected type gets its own report form.</small></div><span className="verification-type-count">{(form.verification_types||[]).length} Selected</span></div><div className="verification-type-smart-list">{verificationTypeGroups.map(group=><section className={`verification-type-group ${group.tone}`} key={group.name}><div className="verification-type-group-heading"><span className="verification-type-group-icon">{group.icon}</span><div><strong>{group.name}</strong><small>{group.description}</small></div><span className="verification-type-group-total">{group.items.filter(t=>(form.verification_types||[]).includes(t)).length}/{group.items.length}</span></div><div className="verification-type-launch-grid">{group.items.map((t,index)=><label key={t} className={`verification-type-launch-tile ${(form.verification_types||[]).includes(t)?'selected':''}`}><input type="checkbox" checked={(form.verification_types||[]).includes(t)} onChange={e=>{const current=form.verification_types||[];const next=e.target.checked?[...current,t]:current.filter(x=>x!==t);setForm(prev=>({...prev,verification_types:next,type:next[0]||'',_verification_types_confirmed:false}));if(e.target.checked&&!pendingCaseNumberRef.current&&!caseNumberReservationRef.current){caseNumberReservationRef.current=true;db.rpc('reserve_case_number').then(({data,error})=>{if(error)throw error;pendingCaseNumberRef.current=data||'';setForm(prev=>({...prev,case_number:data||''}))}).catch(err=>setError('Could not generate Case Number: '+(err?.message||String(err)))).finally(()=>{caseNumberReservationRef.current=false})}}}/><span className="verification-type-launch-symbol">{verificationTypeTileIcons[t]||'✧'}</span><span className="verification-type-launch-title">{t}</span><span className="verification-type-launch-foot">{(form.verification_types||[]).includes(t)?'ADDED':'＋ ADD TYPE'}</span><span className="verification-type-launch-tick">✓</span></label>)}</div></section>)}</div></div><small className="muted" style={{display:'block',marginTop:6}}>Select one or more types. Tap Done to open the selected forms below.</small>{(form.verification_types||[]).length>0&&<button type="button" className="primary" style={{marginTop:10,width:'100%'}} onClick={()=>setForm(prev=>({...prev,_verification_types_confirmed:true}))}>Done — Continue to Form</button>}</div></>}{(form.verification_types||[]).length>0&&<><div><label>Verification ID</label><input value={form.case_number||''} readOnly placeholder="Generating Verification ID..."/></div><div><label>Product Name / Company</label>{profile?.role==='admin'?<><select required value={form.organization_name||''} onChange={e=>setForm({...form,organization_name:e.target.value})}><option value="">Select Company</option>{users.filter(u=>u.role==='company'&&String(u.company_name||'').trim()).map(u=><option key={u.id} value={u.company_name}>{u.company_name}</option>)}</select><small className="muted">Select the company for this case.</small></>:<input value={profile?.company_name||''} readOnly placeholder="Company Name"/>}</div><div><label>Product Code</label><input value={form.product_code||''} onChange={e=>setForm({...form,product_code:e.target.value.toUpperCase()})} placeholder="PL / BL" maxLength={10}/></div><div><label>Triage / Priority</label><select value={form.triage||'Normal'} onChange={e=>setForm(prev=>({...prev,triage:e.target.value}))}><option value="Normal">Normal</option><option value="Urgent">Urgent</option><option value="Critical">Critical</option></select></div>{(form.verification_types||[]).length>0&&<>{(form.verification_types||[]).map((t,index)=><details open className={`full verification-type-form verification-form-${t.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')} ${t==='Document Verification'?'document-verification-form':''}`} key={t} style={{marginTop:6}}><summary className="verification-type-summary" onClick={e=>{if(t==='Document Verification')e.preventDefault();}} style={{cursor:t==='Document Verification'?'default':'pointer',fontWeight:600,padding:'10px 12px'}}>{t}</summary><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10,padding:'8px 0'}}>{t==='SLI / Group Verification'&&<div className="full"><div style={{marginBottom:12}}><label>Group Name</label><input required value={form.verification_details?.[t]?.group_name||''} onChange={e=>updateVerificationDetail(t,'group_name',e.target.value)} placeholder="Enter group name"/></div><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,marginBottom:8}}><strong>Customer Details</strong><button type="button" className="secondary" onClick={()=>updateVerificationDetail(t,'group_people',[...(form.verification_details?.[t]?.group_people||[{customer_name:'',father_name:'',mobile:'',address:''}]),{customer_name:'',father_name:'',mobile:'',address:''}])}>＋ Add Customer</button></div>{(form.verification_details?.[t]?.group_people||[{customer_name:'',father_name:'',mobile:'',address:''}]).map((person,index)=><div key={index} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:9,padding:'12px',marginBottom:10,border:'1px solid var(--border,#dce3ec)',borderRadius:9}}><div><label>Customer Name</label><input required value={person.customer_name||''} onChange={e=>{const rows=[...(form.verification_details?.[t]?.group_people||[{customer_name:'',father_name:'',mobile:'',address:''}])];rows[index]={...rows[index],customer_name:e.target.value};updateVerificationDetail(t,'group_people',rows)}} placeholder="Enter customer name"/></div><div><label>Customer's Father Name</label><input value={person.father_name||''} onChange={e=>{const rows=[...(form.verification_details?.[t]?.group_people||[{customer_name:'',father_name:'',mobile:'',address:''}])];rows[index]={...rows[index],father_name:e.target.value};updateVerificationDetail(t,'group_people',rows)}} placeholder="Enter father's name"/></div><div><label>Customer's Phone Number</label><input type="tel" inputMode="numeric" maxLength={10} value={person.mobile||''} onChange={e=>{const rows=[...(form.verification_details?.[t]?.group_people||[{customer_name:'',father_name:'',mobile:'',address:''}])];rows[index]={...rows[index],mobile:e.target.value.replace(/\\D/g,'').slice(0,10)};updateVerificationDetail(t,'group_people',rows)}} placeholder="Enter phone number"/></div><div className="full"><label>Customer's Address</label><textarea required value={person.address||''} onChange={e=>{const rows=[...(form.verification_details?.[t]?.group_people||[{customer_name:'',father_name:'',mobile:'',address:''}])];rows[index]={...rows[index],address:e.target.value};updateVerificationDetail(t,'group_people',rows)}} placeholder="Enter customer address"/></div>{(form.verification_details?.[t]?.group_people||[]).length>1&&<button type="button" className="secondary" onClick={()=>updateVerificationDetail(t,'group_people',(form.verification_details?.[t]?.group_people||[]).filter((_,i)=>i!==index))}>Remove Customer</button>}</div>)}</div>}{t!=='SLI / Group Verification'&&<>{getCaseAddFields(t).map(([fieldKey,label,placeholder,inputType,required])=><div className={inputType==='textarea'?'full':''} key={t+'_'+fieldKey}><label>{label}</label>{inputType==='textarea'?<textarea required={required} value={form.verification_details?.[t]?.[fieldKey]||''} onChange={e=>updateVerificationDetail(t,fieldKey,e.target.value)} placeholder={placeholder}/>:<input type={inputType} required={required} inputMode={inputType==='tel'?'numeric':undefined} maxLength={inputType==='tel'?10:undefined} value={form.verification_details?.[t]?.[fieldKey]||''} onChange={e=>updateVerificationDetail(t,fieldKey,inputType==='tel'?e.target.value.replace(/\\D/g,'').slice(0,10):e.target.value)} placeholder={placeholder}/>}</div>)}</>}{t==='Document Verification'&&<><div><label>Document Name</label><input key={t+'_document_name'} id={'case_'+t.toLowerCase().replace(/[^a-z0-9]+/g,'_')+'_document_name'} name={'case_'+t.toLowerCase().replace(/[^a-z0-9]+/g,'_')+'_document_name'} value={form.verification_details?.[t]?.document_name||''} readOnly placeholder="Selected document names will appear here"/></div><div className="full"><details className="document-picker-details" style={{border:'1px solid var(--border,#d8dee8)',borderRadius:10,overflow:'hidden',background:'var(--card,#fff)'}}><summary style={{cursor:'pointer',padding:'11px 13px',fontWeight:700,listStyle:'none'}}>Select Document(s) <span className="muted" style={{fontWeight:500}}>· {(form.verification_details?.[t]?.document_types||[]).length} selected</span></summary><div style={{padding:12,borderTop:'1px solid var(--border,#e2e8f0)',background:'var(--soft,#f7f9fc)'}}><select multiple size={7} aria-label="Select documents" value={Array.isArray(form.verification_details?.[t]?.document_types)?form.verification_details[t].document_types:[]} onChange={e=>updateVerificationDetail(t,'document_types',Array.from(e.target.selectedOptions,option=>option.value))} style={{width:'100%',minHeight:150}}><option value="Aadhaar Card">Aadhaar Card</option><option value="PAN Card">PAN Card</option><option value="Voter ID Card">Voter ID Card</option><option value="Driving Licence">Driving Licence</option><option value="Passport">Passport</option><option value="Ration Card">Ration Card</option><option value="Bank Passbook / Statement">Bank Passbook / Statement</option><option value="Salary Slip">Salary Slip</option><option value="Electricity Bill">Electricity Bill</option><option value="Water Bill">Water Bill</option><option value="Gas Bill">Gas Bill</option><option value="Rent Agreement">Rent Agreement</option><option value="Property Tax Receipt">Property Tax Receipt</option><option value="Other">Other</option></select><small className="muted" style={{display:'block',marginTop:7}}>Select one or more documents. On a computer use Ctrl/Cmd to select multiple.</small><button type="button" className="primary" style={{marginTop:10,width:'100%'}} onClick={e=>{const selected=form.verification_details?.[t]?.document_types||[];updateVerificationDetail(t,'document_name',selected.join(', '));const picker=e.currentTarget.closest('details');if(picker)picker.open=false;}}>Done / OK</button></div></details></div></>}<div><label>Trigger</label><input key={t+'_trigger'} id={'case_'+t.toLowerCase().replace(/[^a-z0-9]+/g,'_')+'_trigger'} name={'case_'+t.toLowerCase().replace(/[^a-z0-9]+/g,'_')+'_trigger'} value={form.verification_details?.[t]?.trigger||''} onChange={e=>updateVerificationDetail(t,'trigger',e.target.value)} autoComplete="new-password" autoCorrect="off" spellCheck={false} placeholder="Enter trigger"/></div></div><div className="full"><label>Photo Upload</label><input type="file" accept="image/*" multiple onChange={e=>setVerificationPhotoFiles(prev=>({...prev,[t]:[...(prev[t]||[]),...Array.from(e.target.files||[])]}))}/><label className="gps-camera-button"><Camera size={16}/> GPS Camera<input type="file" accept="image/*" capture="environment" onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;try{const stamped=await addGpsWatermark(file);setVerificationPhotoFiles(prev=>({...prev,[t]:[...(prev[t]||[]),stamped]}));}catch(err){alert(err.message||"Unable to capture GPS photo.");}}}/></label><small className="muted">Choose photos from Gallery or use GPS Camera to stamp location, date and time.</small>{(verificationPhotoFiles[t]||[]).length>0&&<p className="muted">{verificationPhotoFiles[t].length} photo(s) selected: {verificationPhotoFiles[t].map(f=>f.name).join(', ')}</p>}</div></details>)}</>}</>}{profile?.role==='supervisor'&&<div className="full"><label>Assign to Verifier</label><select aria-label="Assign to Verifier" value={form.verifier_id||''} onChange={e=>setForm({...form,verifier_id:e.target.value})}><option value=''>Not assigned</option>{users.map(u=><option key={u.id} value={u.id}>{u.full_name||u.email}</option>)}</select></div>}{profile?.role==='supervisor'&&<div><label>Status</label><select value={form.status||'Pending'} onChange={e=>setForm({...form,status:e.target.value})}>{['Pending','In Progress','Completed','Rejected'].map(v=><option key={v}>{v}</option>)}</select></div>}{(form.verification_types||[]).length===0&&<div className="full"><p className="muted">Select at least one Verification Type above. A separate form will open for each selected type.</p></div>}</div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowForm(false)}>Cancel</button><button className="primary" disabled={loading||(form.verification_types||[]).length===0||(!form.id&&!form.case_number)}>{loading?'Saving...':(!form.id&&(form.verification_types||[]).length>0&&!form.case_number?'Generating Case Number...':'Save case')}</button></div></form></div>}{selectedCaseDetails&&<div className="overlay case-details-overlay"><section className="modal case-details-modal"><div className="panel-head case-details-heading"><div><h2>Verification Details</h2></div></div><div className="case-details-plain-list">
<div className="case-identity-card"><p><strong>Verification ID</strong> - {selectedCaseDetails.case_number||'—'}</p><p><strong>Company Name</strong> - {selectedCaseDetails.company_name||selectedCaseDetails.organization_name||selectedCaseDetails.product_name||'—'}</p><p><strong>Product - Code</strong> - {[selectedCaseDetails.product_name||selectedCaseDetails.company_name||selectedCaseDetails.organization_name,selectedCaseDetails.product_code].filter(Boolean).join(' - ')||'—'}</p></div>
{(selectedCaseDetails.verification_types?.length?selectedCaseDetails.verification_types:[selectedCaseDetails.type]).filter(Boolean).map((type,index)=>{
 const details=selectedCaseDetails.verification_details?.[type]||{};
 const applicant=details.applicant_name||details.customer_name||selectedCaseDetails.customer_name||selectedCaseDetails.employee_name||'—';
 const fatherName=details.father_name||selectedCaseDetails.father_name||'—';
 const phone=details.phone_number||details.phone||selectedCaseDetails.phone||'—';
 const address=details.full_address||details.customer_full_address||details.address||details.address_pin_code||details.address_pincode||getCaseAddress(selectedCaseDetails)||'—';
 const trigger=details.trigger||selectedCaseDetails.document_trigger||'—';
 const photos=Array.isArray(details.photo_paths)&&details.photo_paths.length?details.photo_paths:(selectedCaseDetails.case_photo_paths||[]);
 const excludedDetailKeys=new Set(['applicant_name','customer_name','employee_name','father_name','father_spouse_name','phone_number','phone','mobile','full_address','customer_full_address','customer_address','address','address_pin_code','address_pincode','trigger','document_name','document_types','group_name','group_people','photo_paths','case_photo_paths','triage']);
 const extraDetails=Object.entries(details).filter(([key,value])=>!excludedDetailKeys.has(String(key).toLowerCase())&&!/(^|_)(id|path|url|file)(_|$)/i.test(key)&&value!==null&&value!==undefined&&!(typeof value==='string'&&!value.trim())&&!(Array.isArray(value)&&!value.length)&&typeof value!=='object');
 return <section className="full case-type-detail-card" key={type}>
  <div className="case-type-detail-heading"><span className="case-type-detail-icon"><Building2 size={18}/></span><div><small>VERIFICATION {String(index+1).padStart(2,'0')}</small><h3>{type}</h3></div></div>
  <div className="form-grid case-requested-fields">
   {type!=='SLI / Group Verification'&&<><div><label>Applicant Name</label><p>{applicant}</p></div>
   <div><label>Father's/Spouse Name</label><p>{fatherName}</p></div>
   <div><label>Phone Number</label><p>{phone!=='—'?<a href={'tel:'+String(phone).replace(/[^+0-9]/g,'')}>{phone}</a>:'—'}</p></div>
   <div className="full"><label>Full Address</label><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{address}</p></div>
   {type==='Document Verification'&&<div className="full"><label>Documents to Verify</label>{(details.document_types?.length?details.document_types:String(details.document_name||selectedCaseDetails.document_name||'').split(',').map(name=>name.trim()).filter(Boolean)).length?(details.document_types?.length?details.document_types:String(details.document_name||selectedCaseDetails.document_name||'').split(',').map(name=>name.trim()).filter(Boolean)).map((documentName,documentIndex)=><div key={documentIndex} style={{border:'1px solid var(--border,#d8dee8)',borderRadius:9,padding:'10px 12px',marginTop:8}}><strong>Document {documentIndex+1}</strong><p style={{margin:'5px 0 0',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{documentName}</p></div>):<p>—</p>}</div>}
   <div className="full"><label>Trigger</label><p style={{whiteSpace:'pre-wrap'}}>{trigger}</p></div></>}
   {type==='SLI / Group Verification'&&<><div className="full"><div className="case-details-plain-list"><h3>All Group Members Details</h3><p><strong>Group Name</strong> - {details.group_name||'—'}</p>{(Array.isArray(details.group_people)?details.group_people:[]).length?(details.group_people||[]).map((person,memberIndex)=><div key={memberIndex} style={{padding:'12px 0',borderBottom:'1px solid var(--border,#dce3ec)'}}><p><strong>Member {memberIndex+1}</strong></p><p><strong>Member Name</strong> - {person.customer_name||'—'}</p><p><strong>Father Name</strong> - {person.father_name||'—'}</p><p><strong>Phone Number</strong> - {person.mobile||'—'}</p><p style={{whiteSpace:'pre-wrap'}}><strong>Address</strong> - {person.address||'—'}</p></div>):<p className="muted">No group member details were entered for this case.</p>}</div></div><div className="full"><label>Trigger</label><p style={{whiteSpace:'pre-wrap'}}>{trigger}</p></div></>}
   {extraDetails.length>0&&<div className="full case-extra-details"><div className="case-extra-details-heading">Additional Verification Information</div><div className="case-extra-details-grid">{extraDetails.map(([key,value])=><div className="case-extra-detail-item" key={key}><label>{String(key).replace(/([A-Z])/g,' $1').replace(/[_-]+/g,' ').replace(/\b\w/g,char=>char.toUpperCase())}</label><p>{Array.isArray(value)?value.map(item=>String(item)).join(', '):String(value)}</p></div>)}</div></div>}
   <div className="full case-type-photos"><label>Photo</label>{photos.length?<CasePhotoPreview db={db} paths={photos}/>:<p className="muted">No photo uploaded.</p>}</div>
  </div>
 </section>
})}
</div>
<div className="modal-actions case-view-bottom-actions"><button type="button" className="secondary" onClick={()=>setSelectedCaseDetails(null)}>← Back</button></div></section></div>}{selectedViewReport&&<div className="overlay"><section className="modal supervisor-review-modal supervisor-review-fullscreen"><div className="panel-head case-details-heading"><div><span className="case-details-eyebrow">PAL VERIFY · FIELD VERIFICATION</span><h2>Verification Details</h2><p className="muted">{formatReportCaseNumber(selectedViewReport.case_number||cases.find(c=>c.id===selectedViewReport.case_id)?.case_number)} · {cases.find(c=>c.id===selectedViewReport.case_id)?.customer_name||'Customer'}</p><p><strong>Verifier Name</strong> - {users.find(u=>u.id===selectedViewReport.verifier_id)?.full_name||users.find(u=>u.id===selectedViewReport.verifier_id)?.email||'Not available'}</p></div></div>{(()=>{const reportCase=cases.find(c=>c.id===selectedViewReport.case_id)||{};const reportTypes=selectedViewReport.verification_type?[selectedViewReport.verification_type]:(reportCase.verification_types?.length?reportCase.verification_types:[reportCase.type||'Verification']).filter(Boolean);const findings=selectedViewReport.findings||{};return <><div className="verification-report-sheet"><div className="case-details-plain-list"><h3>Complete Case Details</h3><div className="case-identity-card"><p><strong>Verification ID</strong> - {reportCase.case_number||selectedViewReport.case_number||'—'}</p><p><strong>Company Name</strong> - {reportCase.company_name||reportCase.organization_name||reportCase.product_name||'—'}</p><p><strong>Product - Code</strong> - {[reportCase.product_name||reportCase.company_name||reportCase.organization_name,reportCase.product_code].filter(Boolean).join(' - ')||'—'}</p></div>{!reportTypes.includes('SLI / Group Verification')&&<><p><strong>Applicant / Customer Name</strong> - {reportCase.customer_name||reportCase.employee_name||'—'}</p><p><strong>Phone Number</strong> - {reportCase.phone||reportCase.phone_number||'—'}</p><p><strong>Full Address</strong> - {getCaseAddress(reportCase)||'—'}</p><p><strong>Verification Types</strong> - {reportTypes.join(', ')}</p><p><strong>Case Instructions</strong> - {reportCase.notes||'—'}</p></>}</div><div className="supervisor-case-type-sections">{reportTypes.map((type,index)=>{const typeDetails=reportCase.verification_details?.[type]||{};const applicant=typeDetails.applicant_name||typeDetails.customer_name||reportCase.customer_name||reportCase.employee_name||'—';const fatherName=typeDetails.father_name||reportCase.father_name||'—';const phone=typeDetails.phone_number||typeDetails.phone||reportCase.phone||reportCase.phone_number||'—';const address=typeDetails.full_address||typeDetails.customer_full_address||typeDetails.address||typeDetails.address_pin_code||typeDetails.address_pincode||getCaseAddress(reportCase)||'—';const trigger=typeDetails.trigger||reportCase.document_trigger||'—';const paths=Array.isArray(typeDetails.photo_paths)&&typeDetails.photo_paths.length?typeDetails.photo_paths:(reportCase.case_photo_paths||[]);const excludedKeys=new Set(['applicant_name','customer_name','employee_name','father_name','father_spouse_name','phone_number','phone','mobile','full_address','customer_full_address','customer_address','address','address_pin_code','address_pincode','trigger','document_name','document_types','group_name','group_people','photo_paths','case_photo_paths','triage']);const extraEntries=Object.entries(typeDetails).filter(([key,value])=>!excludedKeys.has(String(key).toLowerCase())&&!/(^|_)(id|path|url|file)(_|$)/i.test(key)&&value!==null&&value!==undefined&&!(typeof value==='string'&&!value.trim())&&!(Array.isArray(value)&&!value.length)&&typeof value!=='object');return <section className="full case-type-detail-card" key={type}><div className="case-type-detail-heading"><span className="case-type-detail-icon"><Building2 size={18}/></span><div><small>CASE DETAILS · {String(index+1).padStart(2,'0')}</small><h3>{type}</h3></div></div><div className="form-grid case-requested-fields">{type==='SLI / Group Verification'&&<div className="full group-members-full-width"><div className="case-details-plain-list group-members-details"><h3>All Group Members Details</h3><p><strong>Group Name</strong> - {typeDetails.group_name||'—'}</p>{Array.isArray(typeDetails.group_people)&&typeDetails.group_people.length?typeDetails.group_people.map((person,memberIndex)=><div key={memberIndex} style={{padding:'12px 0',borderBottom:'1px solid var(--border,#dce3ec)'}}><p><strong>Member {memberIndex+1}</strong></p><p><strong>Member Name</strong> - {person.customer_name||'—'}</p><p><strong>Father Name</strong> - {person.father_name||'—'}</p><p><strong>Phone Number</strong> - {person.mobile||person.phone_number||'—'}</p><p style={{whiteSpace:'pre-wrap'}}><strong>Address</strong> - {person.address||'—'}</p></div>):<p className="muted">No group member details were entered for this case.</p>}</div></div>}{type!=='SLI / Group Verification'&&<><div><label>Applicant Name</label><p>{applicant}</p></div><div><label>Father's/Spouse Name</label><p>{fatherName}</p></div><div><label>Phone Number</label><p>{phone}</p></div><div className="full"><label>Full Address</label><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{address}</p></div></>}{type==='Document Verification'&&<div className="full"><label>Document Name</label><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{typeDetails.document_name||(Array.isArray(typeDetails.document_types)?typeDetails.document_types.join(', '):'')||reportCase.document_name||'—'}</p></div>}<div className="full"><label>Trigger</label><p>{trigger}</p></div>{extraEntries.length>0&&<div className="full case-extra-details"><div className="case-extra-details-heading">Additional Verification Information</div><div className="case-extra-details-grid">{extraEntries.map(([key,value])=><div className="case-extra-detail-item" key={key}><label>{String(key).replace(/([A-Z])/g,' $1').replace(/[_-]+/g,' ').replace(/\b\w/g,char=>char.toUpperCase())}</label><p>{Array.isArray(value)?value.map(item=>String(item)).join(', '):String(value)}</p></div>)}</div></div>}<div className="full"><label>Photo</label>{paths.length?<CasePhotoPreview db={db} paths={paths}/>:<p className="muted">No photo uploaded.</p>}</div></div></section>})}</div><section className="supervisor-verifier-review-area"><div className="case-details-plain-list"><h3>Verifier Review</h3></div>{reportTypes.map((type,index)=>{const typeKey=String(type).toLowerCase().replace(/[^a-z0-9]+/g,'_');const typeDetails=reportCase.verification_details?.[type]||{};const reportFindings=(()=>{const raw=selectedViewReport.findings||{};if(typeof raw==='string'){try{return JSON.parse(raw)}catch{return {}}}return raw&&typeof raw==='object'?raw:{}})();const documentNames=typeDetails.document_types?.length?typeDetails.document_types:String(typeDetails.document_name||reportCase.document_name||'').split(',').map(name=>name.trim()).filter(Boolean);const fieldLabels=new Map(getVerificationFields(type).map(([fieldKey,label])=>[fieldKey,label]));const documentFieldLabels={document_number:'Document Number',issuing_authority:'Issuing Authority',issue_date:'Issue Date',expiry_date:'Expiry Date',visit_address:'Address Visited',meet_person:'Person Met',designation:'Designation of Person Met',cooperation:'Person Cooperated',person_statement:'Statement by Person',original_seen:'Original Document Seen',system_check:'System/Database Check',information_match:'Information Match',customer_name_match:'Customer Name Match',address_match:'Address Match',genuineness:'Document Genuineness',authority_contacted:'Issuing Authority Contacted',authority_contact_details:'Authority Contact Details',discrepancies:'Discrepancies',person_remarks:'Person Remarks',result:'Document Verification Result',non_cooperation_reason:'Reason for Non-Cooperation'};const entries=Object.entries(reportFindings).filter(([key,value])=>key.startsWith(typeKey+'_')&&!key.endsWith('_auto_narrative')&&!key.endsWith('_visit_photo_paths')&&!key.endsWith('_section_remarks')&&value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>{const field=key.slice(typeKey.length+1);if(field.startsWith('document_status_')){const documentIndex=Number(field.slice('document_status_'.length));const documentName=documentNames[documentIndex]||('Document '+(documentIndex+1));return {label:documentName+' — Verification Status',value};}if(field.startsWith('document_')){const parts=field.split('_');const documentIndex=Number(parts[1]);if(Number.isInteger(documentIndex)&&documentIndex>=0){const questionKey=parts.slice(2).join('_');const documentName=documentNames[documentIndex]||('Document '+(documentIndex+1));return {label:documentName+' — '+(documentFieldLabels[questionKey]||questionKey.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())),value};}}return {label:fieldLabels.get(field)||field.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),value};});const visitPaths=findings[typeKey+'_visit_photo_paths']||[];const sectionRemark=findings[typeKey+'_section_remarks']||'';const saved=selectedViewReport.findings?._supervisor_reviews?.[typeKey]||{};const draft=supervisorReviewDrafts[typeKey]||{remark:saved.remark||'',decision:saved.decision||''};const canEdit=String(profile?.role||'').toLowerCase()==='supervisor'&&!saved.reviewed_at;return <section className="full supervisor-type-review" key={typeKey}><div className="case-type-detail-heading"><div><small>VERIFIER SUBMITTED · {String(index+1).padStart(2,'0')}</small><h3>{type}</h3></div></div>{findings[typeKey+'_auto_narrative']&&<div className="supervisor-review-field-list"><h4>Automatically Generated Paragraph Report</h4><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.7}}>{findings[typeKey+'_auto_narrative']}</p></div>}{entries.length?<div className="supervisor-review-field-list"><h4>Question-wise Responses</h4>{entries.map(item=><p key={item.label} style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>{item.label}:-</strong> {String(item.value)}</p>)}</div>:<p className="muted">No submitted form details found for this section.</p>}<div className="full"><label>Visit Photos</label>{visitPaths.length?<div className="supervisor-visit-photos">{visitPaths.map((path,i)=>{const photoIndex=(selectedViewReport.photo_paths||[]).indexOf(path);const url=photoIndex>=0?selectedViewReport.photo_urls?.[photoIndex]:null;return url?<a key={path+i} href={url} target="_blank" rel="noreferrer"><img src={url} alt={type+' visit photo '+(i+1)}/></a>:<span key={path+i}>Photo {i+1}</span>})}</div>:<p className="muted">No visit photos uploaded for this section.</p>}</div><div className="full"><label>Verifier Remarks</label><p style={{whiteSpace:'pre-wrap'}}>{sectionRemark||'—'}</p></div><div className="supervisor-review-controls"><div className="case-type-detail-heading"><div><small>SUPERVISOR REVIEW {String(index+1).padStart(2,'0')}</small><h3>{type}</h3></div></div>{canEdit?<><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><label>Supervisor Remarks</label><button type="button" className="verifier-section-save-button" disabled={loading} onClick={()=>{try{const raw=selectedViewReport.findings||{};const parsed=typeof raw==='string'?JSON.parse(raw):raw;const source=parsed&&typeof parsed==='object'?parsed:{};const fieldMap=new Map(getVerificationFields(type).map(([fieldKey,label])=>[typeKey+'_'+fieldKey,label]));const completeEntries=Object.entries(source).filter(([key,value])=>key.startsWith(typeKey+'_')&&!key.endsWith('_visit_photo_paths')&&!key.endsWith('_section_remarks')&&value!==null&&value!==undefined&&String(value).trim()!=='').map(([key,value])=>({label:fieldMap.get(key)||key.slice(typeKey.length+1).replace(/_/g,' '),value}));const usableEntries=completeEntries.length?completeEntries:entries;const generated=generateSupervisorReviewNarrative(type,usableEntries,typeDetails);if(!generated){setSupervisorReviewDrafts(prev=>({...prev,[typeKey]:{...prev[typeKey],remark:'No submitted verifier answers were found for this verification type. Please check the submitted report details.'}}));setError('No submitted answers found. The message has been placed in Supervisor Remarks.');return;}setSupervisorReviewDrafts(prev=>({...prev,[typeKey]:{...prev[typeKey],remark:generated}}));setError('Supervisor Remark generated successfully. Please review it before saving.');}catch(err){console.error('Auto Generate Report failed:',err);setSupervisorReviewDrafts(prev=>({...prev,[typeKey]:{...prev[typeKey],remark:'Could not generate the paragraph because the submitted report data could not be read. Please reopen the report and try again.'}}));setError('Auto Generate Report encountered a data error. Details have been placed in Supervisor Remarks.');}}}>Auto Generate Report</button></div><textarea value={draft.remark||''} placeholder={'Press Auto Generate Report or enter '+type+' review remarks'} onChange={e=>setSupervisorReviewDrafts(prev=>({...prev,[typeKey]:{...prev[typeKey],remark:e.target.value}}))}/><label>Supervisor Decision</label><select value={draft.decision||''} onChange={e=>setSupervisorReviewDrafts(prev=>({...prev,[typeKey]:{...prev[typeKey],decision:e.target.value}}))}><option value="">Select decision</option><option value="Positive">Positive</option><option value="Negative">Negative</option></select><div className="modal-actions"><button className="primary" disabled={loading} onClick={()=>submitSupervisorReview(type)}>{loading?'Saving...':'Save '+type+' Review'}</button></div></>:<><p><strong>Supervisor Remarks</strong> - {saved.remark||'Not reviewed yet'}</p><p><strong>Supervisor Decision</strong> - {saved.decision||'Not reviewed yet'}</p></>}</div></section>})}</section></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setSelectedViewReport(null)}>← Back</button></div></>})()}</section></div>}{selectedReportCase&&<div className="overlay verifier-fill-overlay"><form className="modal verifier-fill-form pal-verifier-form-v2" onSubmit={submitFieldReport}><div className="panel-head case-details-heading verifier-fill-form-heading pal-verifier-header-v2"><div><span className="case-details-eyebrow">PAL VERIFY · CASE OVERVIEW</span><h2>{(selectedReportCase.verification_types?.length?selectedReportCase.verification_types:[selectedReportCase.type]).includes('SLI / Group Verification')?'SLI / Group Verification':'Verification Details'}</h2><p className="muted">{selectedReportCase.case_number||'—'} · {selectedReportCase.customer_name||'Customer'}</p></div></div><div className="case-details-plain-list"><div className="case-identity-card"><p><strong>Verification ID</strong> - {selectedReportCase.case_number||'—'}</p><p><strong>Company Name</strong> - {selectedReportCase.company_name||selectedReportCase.organization_name||selectedReportCase.product_name||'—'}</p><p><strong>Product - Code</strong> - {[selectedReportCase.product_name||selectedReportCase.company_name||selectedReportCase.organization_name,selectedReportCase.product_code].filter(Boolean).join(' - ')||'—'}</p></div></div>{(selectedReportCase.verification_types?.length?selectedReportCase.verification_types:[selectedReportCase.type]).filter(type=>type==='SLI / Group Verification').map(type=>{const groupDetails=selectedReportCase.verification_details?.[type]||{};const members=Array.isArray(groupDetails.group_people)?groupDetails.group_people:[];return <div className="case-details-plain-list full" key={type} style={{display:'block',width:'100%'}}><h3>All Group Members Details</h3><p><strong>Group Name</strong> - {groupDetails.group_name||'—'}</p>{members.length?members.map((person,memberIndex)=><div key={memberIndex} style={{display:'block',width:'100%',boxSizing:'border-box',padding:'12px 0',margin:'0 0 8px',borderBottom:'1px solid var(--border,#dce3ec)'}}><p style={{display:'block',margin:'0 0 8px'}}><strong>Member {memberIndex+1}</strong></p><p style={{display:'block',margin:'0 0 6px'}}><strong>Member Name</strong> - {person.customer_name||'—'}</p><p style={{display:'block',margin:'0 0 6px'}}><strong>Father Name</strong> - {person.father_name||'—'}</p><p style={{display:'block',margin:'0 0 6px'}}><strong>Phone Number</strong> - {person.mobile||person.phone_number||'—'}</p><p style={{display:'block',margin:'0',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>Address</strong> - {person.address||'—'}</p></div>):<p className="muted">No group member details were entered for this case.</p>}</div>})}<div className="form-grid">
{Array.from(new Set((selectedReportCase.verification_types?.length?selectedReportCase.verification_types:[selectedReportCase.type]).filter(Boolean))).map((type,index)=>{
 const sectionKey=type.toLowerCase().replace(/[^a-z0-9]+/g,'_');
 const prefix=sectionKey+'_';
 const saved=Boolean(savedReportSections[sectionKey]);
 const details=selectedReportCase.verification_details?.[type]||{};
 const applicant=details.applicant_name||details.customer_name||selectedReportCase.customer_name||selectedReportCase.employee_name||'—';
 const fatherName=details.father_name||selectedReportCase.father_name||'—';
 const phone=details.phone_number||details.phone||selectedReportCase.phone||'—';
 const address=details.full_address||details.customer_full_address||details.address||details.address_pin_code||details.address_pincode||getCaseAddress(selectedReportCase)||'—';
 const trigger=details.trigger||selectedReportCase.document_trigger||'—';
 const photos=Array.isArray(details.photo_paths)&&details.photo_paths.length?details.photo_paths:(selectedReportCase.case_photo_paths||[]);
 return <section className="full verifier-report-section case-type-detail-card" key={sectionKey}>
  <div className="form-grid case-requested-fields">
   {type!=='SLI / Group Verification'&&<>
    <div><label>Applicant Name</label><p>{applicant}</p></div>
    <div><label>Father's/Spouse Name</label><p>{fatherName}</p></div>
    <div><label>Phone Number</label><p>{phone!=='—'?<a href={'tel:'+String(phone).replace(/[^+0-9]/g,'')}>{phone}</a>:'—'}</p></div>
    <div className="full"><label>Full Address</label><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{address}</p></div>
   </>}
   <div className="full"><label>Trigger</label><p style={{whiteSpace:'pre-wrap'}}>{trigger}</p></div>
   <div className="full case-type-photos"><label>Photo</label>{photos.length?<CasePhotoPreview db={db} paths={photos}/>:<p className="muted">No photo uploaded.</p>}</div>
  </div>
  {type==='Document Verification'&&(details.document_types?.length?details.document_types:String(details.document_name||selectedReportCase.document_name||'').split(',').map(name=>name.trim()).filter(Boolean)).map((documentName,documentIndex)=>{
   const docPrefix=prefix+'document_'+documentIndex+'_';
   const statusKey=prefix+'document_status_'+documentIndex;
   const docValue=field=>reportFields[docPrefix+field]||'';
   const setDoc=(field,value)=>{setReportFields(prev=>({...prev,[docPrefix+field]:value}));setSavedReportSections(prev=>({...prev,[sectionKey]:false}));};
   const cooperation=docValue('cooperation');
   const field=(key,label,kind='text',options=[])=><div className="full" key={key}><label>{label}</label>{kind==='select'?<select value={docValue(key)} onChange={e=>setDoc(key,e.target.value)}><option value="">Select</option>{options.map(option=><option key={option} value={option}>{option}</option>)}</select>:kind==='textarea'?<textarea rows={2} value={docValue(key)} onChange={e=>setDoc(key,e.target.value)} placeholder={label}/>:<input type={kind} value={docValue(key)} onChange={e=>setDoc(key,e.target.value)} placeholder={label}/>}</div>;
   return <div className="full document-verification-card" key={statusKey} style={{border:'1px solid var(--border,#d8dee8)',borderRadius:12,padding:14,marginBottom:14}}>
    <h3 style={{margin:'0 0 12px'}}>Document {documentIndex+1}: {documentName}</h3>
    <div className="form-grid">
     <div><label>Document Name</label><p><strong>{documentName}</strong></p></div>
     {field('document_number','Document Number')}
     {field('issuing_authority','Issuing Authority')}
     {field('issue_date','Issue Date','date')}
     {field('expiry_date','Expiry Date (if applicable)','date')}
     {field('visit_address','Which address did you visit for this document?','textarea')}
     {field('meet_person','Whom did you meet? Enter the person’s name.')}
     {field('designation','What is that person’s designation?')}
     {field('cooperation','Did the person cooperate?','select',['Yes','No'])}
     {cooperation==='Yes'?<>
      {field('person_statement','What information did the person provide about this document?','textarea')}
      {field('original_seen','Did you see/check the original document?','select',['Yes','No'])}
      {field('system_check','Did you check this document in the relevant system/database?','select',['Yes','No','Unable to Check'])}
      {field('information_match','Did the document details match the available records?','select',['Yes','No','Unable to Verify'])}
      {field('customer_name_match','Does the customer/applicant name match?','select',['Yes','No','Unable to Verify'])}
      {field('address_match','Does the address on the document match?','select',['Yes','No','Not Applicable','Unable to Verify'])}
      {field('genuineness','Your assessment of the document','select',['Genuine','Suspected','Unable to Confirm'])}
      {field('authority_contacted','Did you contact the issuing authority/office?','select',['Yes','No'])}
      {field('authority_contact_details','If contacted, provide the contact/person and response.','textarea')}
      {field('discrepancies','Mention any mismatch, discrepancy or adverse observation.','textarea')}
      {field('person_remarks','Additional remarks about this document.','textarea')}
     </>:cooperation==='No'?<p className="full" style={{marginTop:8,padding:12,borderRadius:8,background:'var(--surface,#f3f4f6)'}}>Person did not cooperate. The remaining verification questions are closed for this document.</p>:null}
     <div className="full"><label>Document Verification Result</label><select required value={docValue('result')} onChange={e=>setDoc('result',e.target.value)}><option value="">Select Result</option><option value="Verified">Verified</option><option value="Non Verified">Non Verified</option><option value="Unable to Verify">Unable to Verify</option></select></div>
     {cooperation==='No'&&field('non_cooperation_reason','Reason / details for non-cooperation (if known).','textarea')}
    </div>
   </div>;
  })}
  {getVerificationFields(type).filter(([fieldKey])=>!(type==='Document Verification'&&fieldKey==='document_verification_mark')).map(([fieldKey,label])=>{const key=prefix+fieldKey;const groupConditional={group_correct_address:'group_address_correct',group_id_proof_details:'group_id_proof_checked',group_blood_relation_details:'group_blood_relation',group_negative_details:'group_negative_observation'};if(type!=='Tele Verification'&&fieldKey!=='cooperation'&&!['visit_address','person_met','verification_result'].includes(fieldKey)&&reportFields[prefix+'cooperation']!=='Yes')return null;if(fieldKey==='adverse_details'&&reportFields[prefix+'adverse_observation']!=='Yes')return null;if(type==='SLI / Group Verification'&&fieldKey==='group_absent_reason'&&!(Number(reportFields[prefix+'group_absent_count'])>0))return null;if(type==='SLI / Group Verification'&&groupConditional[fieldKey]&&(fieldKey==='group_correct_address'?reportFields[prefix+groupConditional[fieldKey]]!=='No':reportFields[prefix+groupConditional[fieldKey]]!=='Yes'))return null;if(fieldKey==='group_absent_reason'&&!(Number(reportFields[prefix+'group_absent_count'])>0))return null;if(fieldKey==='group_correct_address'&&reportFields[prefix+'group_address_correct']!=='No')return null;if(fieldKey==='group_id_proof_details'&&reportFields[prefix+'group_id_proof_checked']!=='Yes')return null;if(fieldKey==='group_blood_relation_details'&&reportFields[prefix+'group_blood_relation']!=='Yes')return null;if(fieldKey==='group_negative_details'&&reportFields[prefix+'group_negative_observation']!=='Yes')return null;if(fieldKey==='address_correct_details'&&reportFields[prefix+'address_correct']!=='No')return null;if(fieldKey==='office_hr_details'&&reportFields[prefix+'office_hr_confirmation']!=='Yes')return null;if(fieldKey==='salary_details'&&reportFields[prefix+'salary_confirmed']!=='Yes')return null;if(fieldKey==='group_meeting_details'&&reportFields[prefix+'group_meeting_regular']!=='Yes')return null;if(fieldKey==='group_savings_details'&&reportFields[prefix+'group_savings_activity']!=='Yes')return null;const onChange=e=>{setReportFields(prev=>({...prev,[key]:e.target.value}));setSavedReportSections(prev=>({...prev,[sectionKey]:false}));};return <div className="full" key={key}><label>{label}</label>{['cooperation','call_answered','verification_result','customer_met','information_confirmed','records_checked','adverse_observation','business_operational','sign_board','customer_presence','residence_address_confirmed','address_correct','office_operational','office_sign_board','office_hr_confirmation','employee_present','salary_confirmed','employee_id_checked','group_address_correct','group_id_proof_checked','group_blood_relation','group_meeting_regular','group_savings_activity','group_negative_observation','group_minutes_record','group_bank_account','group_internal_loan','business_license','office_salary_confirmation','address_person_confirmation'].includes(fieldKey)?<select required={['cooperation','call_answered','verification_result'].includes(fieldKey)} value={reportFields[key]||''} onChange={onChange}><option value="">Select</option>{(fieldKey==='verification_result'?['Verified','Non Verified','Unable to Verify']:['Yes','No']).map(option=><option key={option} value={option}>{option}</option>)}</select>:['adverse_details','group_present_names','group_absent_names','group_absent_reason','group_correct_address','group_id_proof_details','group_blood_relation_details','group_negative_details','group_meeting_details','group_savings_details','building_details','house_details','stock','neighbor_feedback','neighbour_feedback','address_neighbour_feedback','office_setup','office_building','office_hr_details','employee_work_details','employee_supervisor_details','employee_colleague_feedback','address_correct_details','business_address_pincode','address_pin_code','office_address_pin','employee_address'].includes(fieldKey)||type==='SLI / Group Verification'?<textarea required={!['adverse_details','group_absent_reason','group_correct_address','group_id_proof_details','group_blood_relation_details','group_negative_details','group_meeting_details','group_savings_details'].includes(fieldKey)} value={reportFields[key]||''} onChange={onChange} rows={fieldKey.endsWith('_count')?2:3} placeholder={label}/>:key.endsWith('_document_verification_mark')?<select required value={reportFields[key]||''} onChange={onChange}><option value="">Select report mark</option><option>Verified</option><option>Not Verified</option><option>Unable to Verify</option></select>:<input required={fieldKey!=='phone_number'} type={fieldKey==='phone_number'?'tel':'text'} inputMode={fieldKey==='phone_number'?'numeric':undefined} maxLength={fieldKey==='phone_number'?10:undefined} pattern={fieldKey==='phone_number'?'[6-9][0-9]{9}':undefined} value={reportFields[key]||''} onChange={e=>{setReportFields(prev=>({...prev,[key]:fieldKey==='phone_number'?e.target.value.replace(/\\D/g,'').slice(0,10):e.target.value}));setSavedReportSections(prev=>({...prev,[sectionKey]:false}));}} placeholder={label}/>}</div>})}
  <div className="full"><label>Visit Photo Upload</label><input type="file" accept="image/*" multiple onChange={e=>{setReportSectionPhotos(prev=>({...prev,[sectionKey]:[...(prev[sectionKey]||[]),...Array.from(e.target.files||[])]}));setSavedReportSections(prev=>({...prev,[sectionKey]:false}));}}/><label className="gps-camera-button"><Camera size={16}/> GPS Camera<input type="file" accept="image/*" capture="environment" onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;try{const stamped=await addGpsWatermark(file);setReportSectionPhotos(prev=>({...prev,[sectionKey]:[...(prev[sectionKey]||[]),stamped]}));setSavedReportSections(prev=>({...prev,[sectionKey]:false}));}catch(err){alert(err.message||"Unable to capture GPS photo.");}}}/></label><small className="muted">Gallery upload remains available. GPS Camera stamps location, date and time on the photo.</small>{(reportSectionPhotos[sectionKey]||[]).length>0&&<p className="muted">{reportSectionPhotos[sectionKey].length} photo(s) selected.</p>}{(savedReportSectionData[sectionKey]?.photoPaths||[]).length>0&&<p className="muted">{savedReportSectionData[sectionKey].photoPaths.length} photo(s) saved.</p>}</div>
  <div className="full"><label>Remarks / Field Findings</label><textarea value={reportSectionRemarks[sectionKey]||''} onChange={e=>{setReportSectionRemarks(prev=>({...prev,[sectionKey]:e.target.value}));setSavedReportSections(prev=>({...prev,[sectionKey]:false}));}} placeholder={'Write '+type+' visit remarks'}/></div>
  <div className="verifier-section-save-row"><button type="button" className="verifier-section-save-button" disabled={loading} onClick={()=>saveReportSection(type)}>{loading?'Saving...':'✓ Save'}</button></div>
 </section>;
})}
</div><div className="full">{fieldReportMessage&&<p className="error" role="alert" style={{whiteSpace:'pre-wrap',wordBreak:'break-word'}}>{fieldReportMessage}</p>}</div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setSelectedReportCase(null)}>Cancel</button><button className="primary" disabled={loading}>{loading?(fieldReportMessage.startsWith('Saving ')?'Saving...':'Submitting...'):'Submit Field Report'}</button></div></form></div>}</div>;
}
function CasePhotoPreview({db,paths=[]}){const [urls,setUrls]=useState([]),[loadError,setLoadError]=useState('');const pathKey=(paths||[]).join('|');useEffect(()=>{let active=true;async function load(){setLoadError('');if(!db||!pathKey){setUrls([]);return}const result=await db.storage.from('case-photos').createSignedUrls(pathKey.split('|'),3600);if(!active)return;if(result.error){setUrls([]);setLoadError(result.error.message||'Photo access denied');return}setUrls((result.data||[]).map(x=>x.signedUrl).filter(Boolean));if(!(result.data||[]).some(x=>x.signedUrl))setLoadError('No viewable photo URL returned. Check case-photos Storage access policies.')}load();return()=>{active=false}},[db,pathKey]);if(!pathKey)return null;return <div className="case-photo-preview"><div><h3 style={{margin:'0 0 10px',fontSize:16,lineHeight:1.35,fontWeight:900,letterSpacing:'normal',color:'#183d56'}}>Photos Uploaded by Admin / Company</h3>{loadError&&<p className="muted">{loadError}</p>}{urls.length>0&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(105px,1fr))',gap:10,alignItems:'start'}}>{urls.map((url,i)=><a key={i} href={url} target="_blank" rel="noreferrer" style={{display:'block',padding:0,margin:0,border:0,background:'transparent',boxShadow:'none',borderRadius:10,overflow:'hidden'}}><img src={url} alt={'Case photo '+(i+1)} style={{display:'block',width:'100%',height:118,objectFit:'cover',border:0,borderRadius:10,boxShadow:'none'}}/></a>)}</div>}</div></div>}

function CompanyCaseCards({rows,users=[],onView,onAssignSupervisor,onDelete}){
 return <div className="company-case-cards">{rows.map(c=>{const supervisor=users.find(u=>u.id===c.supervisor_id);return <article className="company-case-card" key={c.id}>
  <div className="company-case-card-head"><b>{c.case_number||'Case'}</b><span className={'status '+String(c.status||'Pending').toLowerCase().replace(' ','-')}>{c.status||'Pending'}</span></div>
  <strong className="company-case-customer">{c.customer_name||c.employee_name||'Customer'}</strong>
  <div className="company-case-card-meta">{c.phone?<a href={'tel:'+String(c.phone).replace(/[^+0-9]/g,'')} onClick={e=>e.stopPropagation()}>{c.phone}</a>:'No phone number'}</div>
  <div className="company-case-card-meta">{(c.verification_types?.length?c.verification_types:[c.type]).filter(Boolean).join(', ')||'Verification case'}</div>{getGroupName(c)&&<div className="company-case-card-meta"><b>Group Name:</b> {getGroupName(c)}</div>}
  <div className="company-case-card-meta"><b>Supervisor:</b> {supervisor?.full_name||supervisor?.email||'Not assigned'}</div>
  <div className="company-case-card-meta"><b>Created:</b> {c.created_at?new Date(c.created_at).toLocaleDateString():'—'}</div>
  <div className="company-case-card-actions"><button type="button" className="secondary" onClick={()=>onView(c)}>View Details</button><button type="button" onClick={()=>onAssignSupervisor(c)}>{c.supervisor_id?'Reassign':'Assign Supervisor'}</button><button type="button" className="danger" onClick={()=>onDelete(c.id)}>Delete</button></div>
 </article>})}{!rows.length&&<div className="empty">No cases found for this company.</div>}</div>;
}
function VerificationCaseCards({rows,role,users=[],onView,onAssign,onAssignSupervisor,onDelete,onReturn,onReturnToAdminCompany,returnReasons={}}){
 const r=String(role||'').toLowerCase();
 return <div className="verification-case-cards">{rows.map(c=>{
  const supervisor=users.find(u=>u.id===c.supervisor_id),legacyVerifier=users.find(u=>u.id===c.verifier_id);
  const assignedVerifierIds=[...new Set((c.verification_assignments||[]).map(a=>a.verifier_id).filter(Boolean))];
  const assignedVerifierNames=assignedVerifierIds.map(id=>{const u=users.find(item=>item.id===id);return u?.full_name||u?.email||''}).filter(Boolean);
  const verifierLabel=assignedVerifierNames.join(', ')||legacyVerifier?.full_name||legacyVerifier?.email||(assignedVerifierIds.length?'Assigned':'Not assigned');
  return <article className="verification-case-card" key={c.id}>
   <div className="verification-case-card-head"><b>{c.case_number||'Case'}</b><span className={'status '+String(c.status||'Pending').toLowerCase().replace(' ','-')}>{c.status||'Pending'}</span></div>
   <strong className="verification-case-card-customer">{getGroupName(c)||c.customer_name||c.employee_name||'Customer'}</strong>
   <div className="verification-case-card-meta">{c.phone?<a href={'tel:'+String(c.phone).replace(/[^+0-9]/g,'')} onClick={e=>e.stopPropagation()}>{c.phone}</a>:'No phone number'}</div>
   <div className="verification-case-card-meta"><b>Type:</b> {(c.verification_types?.length?c.verification_types:[c.type]).filter(Boolean).join(', ')||'—'}</div>
   <div className="verification-case-card-meta"><b>Company:</b> {c.organization_name||c.product_name||'—'}</div>
   {r==='supervisor'?<div className="verification-case-card-meta"><b>Verifier:</b> {verifierLabel}</div>:<div className="verification-case-card-meta"><b>Supervisor:</b> {supervisor?.full_name||supervisor?.email||'Not assigned'}</div>}
   <div className="verification-case-card-meta"><b>Created:</b> {c.created_at?new Date(c.created_at).toLocaleDateString():'—'}</div>
   {['admin','company'].includes(r)&&returnReasons[c.id]&&<div className="verification-case-card-meta"><b>Supervisor Return Reason:</b> {returnReasons[c.id].reason||'No reason provided'}</div>}
   <div className="verification-case-card-actions">
    {r==='verifier'&&<a className="case-location-link verifier-location-action" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(getCaseAddress(c)||[c.customer_name||c.employee_name,c.phone].filter(Boolean).join(' '))} target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()} title="Open customer location in Google Maps"><span className="case-location-pin"><MapPin size={17}/></span><span>Open Map</span></a>}
    <button type="button" className="secondary" onClick={()=>onView(c)}>{r==='verifier'?'Open Case':'View Details'}</button>
    {r==='admin'&&!c.supervisor_id&&<button type="button" onClick={()=>onAssignSupervisor?.(c)}>{returnReasons[c.id]?'Reassign Supervisor':'Assign Supervisor'}</button>}
    {r==='company'&&!c.supervisor_id&&<button type="button" onClick={()=>onAssignSupervisor?.(c)}>{returnReasons[c.id]?'Reassign Supervisor':'Assign Supervisor'}</button>}
    {r==='supervisor'&&!['Completed','Returned to Admin/Company'].includes(c.status)&&<>{((!assignedVerifierIds.length&&!c.verifier_id)||getAssignableVerificationTypes(c).length>0)&&<button type="button" onClick={()=>onAssign?.(c)}>{(c.verification_assignments||[]).length?'Assign Returned / Unassigned Type':'Assign Verifier'}</button>}<button type="button" className="secondary" onClick={()=>onReturnToAdminCompany?.(c)}>Return to Admin / Company</button></>}
    {r==='admin'&&<button type="button" className="danger" onClick={()=>onDelete?.(c.id)}>Delete</button>}
    {r==='verifier'&&!['Completed','Examin Complete'].includes(c.status)&&<button type="button" onClick={()=>onReturn?.(c)}>Back to Supervisor</button>}
   </div>
  </article>;
 })}{!rows.length&&<div className="empty">No verification cases found.</div>}</div>;
}
function DashboardCaseActivity({rows,onView,role,onStatusClick,returnReasons={},onReassign,onAssignSupervisor,users=[]}){
 return <div className="dashboard-case-activity">{rows.map(c=>{const isReturned=Boolean(returnReasons[c.id])&&(String(role||'').toLowerCase()==='supervisor'?!c.verifier_id:!c.supervisor_id);return <article className={'dashboard-case-row '+(isReturned?'dashboard-returned-row':'')} key={c.id} onClick={()=>onView(c)} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onView(c)}}}>
  <div className="dashboard-case-icon"><ClipboardList size={17}/></div>
  <div className="dashboard-case-copy"><b>{c.case_number||'Case'}</b><strong>{getGroupName(c)||c.customer_name||c.employee_name||'Customer'}</strong><small>{c.phone?<a href={'tel:'+String(c.phone).replace(/[^+0-9]/g,'')} onClick={e=>e.stopPropagation()}>{c.phone}</a>:'No phone number'}</small><small>{(c.verification_types?.length?c.verification_types:[c.type]).filter(Boolean).join(', ')||'Verification case'} · {c.created_at?new Date(c.created_at).toLocaleString():'—'}</small>{isReturned&&<><span className="dashboard-return-reason">Return Reason: {returnReasons[c.id]?.reason||'No reason provided'}</span><small className="dashboard-returned-by">Returned by: {users.find(u=>u.id===(returnReasons[c.id]?.supervisor_id||returnReasons[c.id]?.returned_by))?.full_name||users.find(u=>u.id===(returnReasons[c.id]?.supervisor_id||returnReasons[c.id]?.returned_by))?.email||'Supervisor'}</small></>}</div>
  <div className="dashboard-case-side">{String(role||'').toLowerCase()==='verifier'&&<a className="case-location-link verifier-dashboard-map" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(getCaseAddress(c)||[c.customer_name||c.employee_name,c.phone].filter(Boolean).join(' '))} target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()} title="Open customer location in Google Maps"><span className="case-location-pin"><MapPin size={17}/></span><span>Open Map</span></a>}{isReturned?<><span className="dashboard-return-label">RETURN</span><button type="button" className="primary dashboard-reassign-button" onClick={e=>{e.stopPropagation();if(String(role||'').toLowerCase()==='supervisor')onReassign?.(c);else onAssignSupervisor?.(c)}}>{String(role||'').toLowerCase()==='supervisor'?'Reassign Verifier':'Reassign Supervisor'}</button></>:<><button type="button" className={'status dashboard-status-link '+String(c.status||'Pending').toLowerCase().replace(' ','-')} onClick={e=>{e.stopPropagation();onStatusClick?.(c.status||'Pending')}} title={'Open '+(c.status||'Pending')+' cases'}>{c.status==='Completed'?'Completed':c.status||'Pending'}</button><small>{c.product_name||''}</small><button type="button" className="secondary" onClick={e=>{e.stopPropagation();onView(c)}}>{role==='verifier'?'Open case':'View details'}</button></>}</div>
 </article>})}{!rows.length&&<div className="empty">No verification cases found.</div>}</div>;
}
function CaseTable({rows,edit,remove,changeStatus,role,users,onView,onAssign,onAssignSupervisor,onReturn,returnReasons={},allowEdit=true}){const normalizedRole=String(role||'').toLowerCase();if(normalizedRole==='verifier')return <div className="verifier-case-list">{rows.map(c=><article className="verifier-case-card" key={c.id} role="button" tabIndex={0} onClick={()=>onView(c)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onView(c)}}}><div className="verifier-case-card-top"><b>{c.case_number||'Case'}</b><span className={'status '+(c.status||'Pending').toLowerCase().replace(' ','-')}>{c.status||'Pending'||'Pending'}</span></div><div className="verifier-case-customer">{getGroupName(c)||c.customer_name||c.employee_name||'Customer'}</div><div className="verifier-case-meta">{(c.verification_types?.length?c.verification_types:[c.type]).filter(Boolean).join(', ')}</div><div className="verifier-case-meta">{c.phone||'No phone number'} · {c.created_at?new Date(c.created_at).toLocaleDateString():'—'}</div><div className="verifier-case-card-actions" onClick={e=>e.stopPropagation()}><a className="case-location-link verifier-location-action" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(getCaseAddress(c)||[c.customer_name||c.employee_name,c.phone].filter(Boolean).join(' '))} target="_blank" rel="noopener noreferrer" title={getCaseAddress(c)?'Open customer address in Google Maps':'Search customer details in Google Maps'}><span className="case-location-pin"><MapPin size={17}/></span><span>Open Map</span></a>{!['completed','examin complete'].includes(String(c.status||'').toLowerCase())&&<><button onClick={()=>onView(c)}>Examine</button><button className="secondary" onClick={()=>onReturn(c)}>Back to Supervisor</button></>}</div><div className="verifier-case-open-hint">Tap card to open case details</div></article>)}{!rows.length&&<div className="empty">No verification cases found.</div>}</div>;return <div className="table-wrap"><table><thead><tr><th>Case No.</th><th>Company Name</th><th>Customer</th><th>Type</th><th>{normalizedRole==='supervisor'?'Assign to Verifier':'Assign to Supervisor'}</th>{normalizedRole==='supervisor'&&<th>Verifier Return Reason</th>}<th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>{rows.map(c=><tr><td>{normalizedRole==='verifier'?<button className="link" onClick={()=>onView(c)}><b>{c.case_number||'—'}</b></button>:<b>{c.case_number||'—'}</b>}</td><td><b>{c.product_name||'—'}</b>{c.product_code&&<small>{c.product_code}</small>}</td><td>{(c.verification_types?.length?c.verification_types:[c.type]).length===1&&(c.verification_types?.length?c.verification_types:[c.type])[0]==='Employee Verification'?(c.employee_name||c.customer_name):(getGroupName(c)||c.customer_name)}<small>{c.phone?<a href={'tel:'+String(c.phone).replace(/[^+0-9]/g,'')}>{c.phone}</a>:''}</small></td><td>{(c.verification_types?.length?c.verification_types:[c.type]).filter(Boolean).join(', ')}</td><td>{normalizedRole==='supervisor'?(getAssignableVerificationTypes(c).length>0?<button onClick={()=>onAssign?.(c)}>{c.verification_assignments?.length?'Assign Returned / Unassigned Type':'Assign to Verifier'}</button>:<span className="assigned-chip"><span className="assigned-chip-dot"/>Assigned · Return required</span>):(c.supervisor_id?<button type="button" className="assigned-chip" disabled><span className="assigned-chip-dot"/>{"Assigned to "+(users.find(u=>u.id===c.supervisor_id)?.full_name||users.find(u=>u.id===c.supervisor_id)?.email||"Supervisor")}</button>:<button onClick={()=>onAssignSupervisor?.(c)}>{returnReasons[c.id]?'Reassign Supervisor':'Assign to Supervisor'}</button>)}</td>{normalizedRole==='supervisor'&&<td>{returnReasons[c.id]?(<>{returnReasons[c.id]?.reason||returnReasons[c.id]}<small>Returned by: {users.find(u=>u.id===returnReasons[c.id]?.verifier_id)?.full_name||users.find(u=>u.id===returnReasons[c.id]?.verifier_id)?.email||'Verifier'}</small></>):null}</td>}<td><span className={'status '+(c.status||'Pending').toLowerCase().replace(' ','-')}>{c.status||'Pending'}</span></td><td>{c.created_at?new Date(c.created_at).toLocaleDateString():'—'}</td><td><div className="table-actions">{getCaseAddress(c)&&<a className="case-location-link" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(getCaseAddress(c))} target="_blank" rel="noopener noreferrer"><span className="case-location-pin"><MapPin size={17}/></span><span>Open Map</span><span className="case-location-arrow">↗</span></a>}{['admin','supervisor'].includes(normalizedRole)&&<button type="button" onClick={()=>onView?.(c)}>View Details</button>}{normalizedRole==='verifier'&&!['completed','examin complete'].includes(String(c.status||'').toLowerCase())&&<><button onClick={()=>onView(c)}>Examine</button><button className="secondary" onClick={()=>onReturn(c)}>Back to Supervisor</button></>}{normalizedRole==='admin'&&<button className="danger" onClick={()=>remove(c.id)}>Delete</button>}</div></td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No verification cases found.</div>}</div>}
function Attendance({db,user,role,users=[]}){
 const [rows,setRows]=useState([]),[attendanceUsers,setAttendanceUsers]=useState(users),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const [liveLocations,setLiveLocations]=useState([]);
 const [selectedLocationId,setSelectedLocationId]=useState('');
 async function loadLiveLocations(){
  if(role!=='admin')return;
  const{data,error}=await db.from('verifier_locations').select('user_id,latitude,longitude,accuracy,updated_at,is_tracking').eq('is_tracking',true).order('updated_at',{ascending:false});
  if(error){setErr('Live Map Tracking: '+error.message);return}
  const ids=(data||[]).map(x=>x.user_id);
  const p=ids.length?await db.from('profiles').select('id,full_name,email,employee_id').eq('role','verifier').in('id',ids):{data:[]};
  if(p.error){setErr('Verifier names could not be loaded: '+p.error.message);return}
  const mapped=(data||[]).map(x=>({...x,person:(p.data||[]).find(u=>u.id===x.user_id)})).filter(x=>x.person);
  setLiveLocations(mapped);
  setSelectedLocationId(current=>mapped.some(x=>x.user_id===current)?current:(mapped[0]?.user_id||''));
 }
 useEffect(()=>{if(role!=='admin')return;loadLiveLocations();const timer=setInterval(loadLiveLocations,15000);return()=>clearInterval(timer)},[role]);

 async function load(){
  const{data,error}=await db.from('attendance').select('*').order('created_at',{ascending:false}).limit(500);
  if(error)setErr(error.message);else {setRows(data||[]);if(role==='admin'){const ids=[...new Set((data||[]).map(r=>r.user_id).filter(Boolean))];if(ids.length){const p=await db.from('profiles').select('id,full_name,email').in('id',ids);if(p.error)setErr('Attendance loaded, but employee names could not be loaded: '+p.error.message);else setAttendanceUsers(p.data||[]);}}}
 }
 useEffect(()=>{load()},[]);
 async function getVerifierPosition(){
  if(!navigator.geolocation)throw new Error('GPS is not supported on this device.');
  return await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(
   p=>resolve({user_id:user.id,latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy,updated_at:new Date().toISOString(),is_tracking:true}),
   e=>reject(new Error(e.code===1?'Please allow location permission to check in.':e.code===2?'GPS location is unavailable. Please enable Location/GPS.':'GPS request timed out. Try again.')),
   {enableHighAccuracy:true,timeout:20000,maximumAge:0}
  ));
 }
 async function mark(action){
  if(action==='Check In'&&!canCheckIn){setErr('You have already checked in today.');return}
  if(action==='Check Out'&&!canCheckOut){setErr('Check Out is available only after Check In.');return}
  setBusy(true);setErr('');
  try{
   let position=null;
   if(role==='verifier'&&action==='Check In')position=await getVerifierPosition();
   const{error}=await db.from('attendance').insert({user_id:user.id,action,marked_at:new Date().toISOString()});
   if(error)throw error;
   if(role==='verifier'){
    if(action==='Check In'){
     const{error:locationError}=await db.from('verifier_locations').upsert(position,{onConflict:'user_id'});
     if(locationError)throw new Error('Check-in saved, but Live Tracking could not start: '+locationError.message);
    }else{
     const{error:stopError}=await db.from('verifier_locations').update({is_tracking:false,updated_at:new Date().toISOString()}).eq('user_id',user.id);
     if(stopError)throw new Error('Check-out saved, but tracking could not be stopped: '+stopError.message);
    }
   }
   await load();
  }catch(e){setErr(e?.message||String(e))}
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
 const todayKey=dateKey(new Date());
 const todayAttendance=rows.filter(r=>r.user_id===user.id&&dateKey(r.marked_at||r.created_at)===todayKey).sort((a,b)=>new Date(b.marked_at||b.created_at)-new Date(a.marked_at||a.created_at));
 const lastTodayAction=todayAttendance[0]?.action;
 const canCheckIn=!lastTodayAction;
 const canCheckOut=lastTodayAction==='Check In';

 const dayStates={};
 visibleRows.forEach(r=>{const key=dateKey(r.marked_at||r.created_at);const state=(r.approval_status||'Pending').toLowerCase();if(!dayStates[key]||state==='approved'||(state==='pending'&&dayStates[key]!=='approved'))dayStates[key]=state});
 const first=new Date(month.getFullYear(),month.getMonth(),1),offset=first.getDay(),days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const cells=[...Array(offset).fill(null),...Array.from({length:days},(_,i)=>i+1)];
 const approvedCount=visibleRows.filter(r=>(r.approval_status||'Pending').toLowerCase()==='approved').length;
 const pendingCount=visibleRows.filter(r=>(r.approval_status||'Pending').toLowerCase()==='pending').length;
 const rejectedCount=visibleRows.filter(r=>(r.approval_status||'Pending').toLowerCase()==='rejected').length;
 return <section className="panel attendance-dashboard">
  {err&&<p className="error">{err}</p>}
  {role!=='admin'&&<div className="attendance-actions attendance-action-card"><div><b>Today's Attendance</b><small>{canCheckIn?'You have not checked in yet.':canCheckOut?'Checked in successfully. Check out when your duty ends.':"Today's check-in and check-out are complete."}</small></div><div className="attendance-action-buttons">{canCheckIn&&<button disabled={busy} className="primary attendance-checkin" onClick={()=>mark('Check In')}>Check In</button>}{canCheckOut&&<button disabled={busy} className="secondary attendance-checkout" onClick={()=>mark('Check Out')}>Check Out</button>}</div></div>}
  {role==='admin'&&<section className="live-map-card"><div className="live-map-heading"><div><span className="attendance-eyebrow">LIVE FIELD TEAM</span><h3>Verifier Live Map</h3><p>{liveLocations.length} Verifier currently checked in</p></div><button className="secondary" onClick={loadLiveLocations}>Refresh Map</button></div>{liveLocations.length?(()=>{const selected=liveLocations.find(x=>x.user_id===selectedLocationId)||liveLocations[0];const lat=Number(selected.latitude),lng=Number(selected.longitude),delta=.015;const mapUrl='https://www.openstreetmap.org/export/embed.html?bbox='+(lng-delta)+'%2C'+(lat-delta)+'%2C'+(lng+delta)+'%2C'+(lat+delta)+'&layer=mapnik&marker='+lat+'%2C'+lng;return <><div className="live-map-layout"><div className="live-map-people">{liveLocations.map(x=><button key={x.user_id} className={'live-map-person '+(selected.user_id===x.user_id?'active':'')} onClick={()=>setSelectedLocationId(x.user_id)}><b>{x.person?.full_name||'Verifier'}</b><small>ID: {x.person?.employee_id||'Not assigned'}</small><small>Updated: {new Date(x.updated_at).toLocaleTimeString()}</small></button>)}</div><div className="live-map-view"><iframe title="Verifier live location map" src={mapUrl} loading="lazy"/><div className="live-map-meta"><b>{selected.person?.full_name||'Verifier'}</b><span>{selected.person?.employee_id||'Employee ID not assigned'} · GPS ±{Math.round(selected.accuracy||0)}m</span><a href={'https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lng+'#map=17/'+lat+'/'+lng} target="_blank" rel="noreferrer">Open full map</a></div></div></div></>;})():<div className="live-map-empty">No Verifier is currently checked in with GPS tracking enabled.</div>}</section>}
  <div className="attendance-stats">
   <article><span>Approved</span><strong>{approvedCount}</strong><small>Approved records</small></article>
   <article><span>Pending</span><strong>{pendingCount}</strong><small>Waiting for review</small></article>
   <article><span>Rejected</span><strong>{rejectedCount}</strong><small>Needs attention</small></article>
  </div>
  <div className="attendance-calendar-card">
   <div className="attendance-calendar-heading"><div><span className="attendance-eyebrow">MONTHLY OVERVIEW</span><h3>{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h3></div><div className="attendance-month-controls"><button className="secondary" aria-label="Previous month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}>‹</button><button className="secondary" aria-label="Next month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}>›</button></div></div>
   <div className="attendance-calendar-grid">
    {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><b className="attendance-weekday" key={d}>{d}</b>)}
    {cells.map((day,i)=>{if(!day)return <span className="attendance-calendar-empty" key={'blank'+i}/>;const key=dateKey(new Date(month.getFullYear(),month.getMonth(),day));const state=dayStates[key];return <div key={key} className={'attendance-day '+(state||'none')+(key===todayKey?' today':'')} title={state?state+' attendance':''}>{day}</div>})}
   </div>
   <div className="attendance-legend"><span><i className="approved"/>Approved</span><span><i className="pending"/>Pending</span><span><i className="rejected"/>Rejected</span></div>
  </div>
  <div className="attendance-list-heading"><div><span className="attendance-eyebrow">ACTIVITY LOG</span><h3>{role==='admin'?'Team attendance':'My recent attendance'}</h3></div><span>{visibleRows.length} records</span></div>
  <div className="attendance-record-list">{visibleRows.map(r=>{const status=(r.approval_status||'Pending').toLowerCase();const person=attendanceUsers.find(u=>u.id===r.user_id)||users.find(u=>u.id===r.user_id);return <div className="attendance-row" key={r.id}><div className="attendance-record-main"><span className={'attendance-record-icon '+(r.action==='Check In'?'in':'out')}><Clock size={17}/></span><div className="attendance-record-copy"><b>{r.action}</b>{role==='admin'&&<><small>{person?.full_name||'Name unavailable'}</small><small>{person?.email||'Email unavailable'}</small></>}<small>{new Date(r.marked_at||r.created_at).toLocaleString()}</small></div></div><div className="attendance-record-side"><span className={'attendance-status '+status}>{r.approval_status||'Pending'}</span>{role==='admin'&&status==='pending'&&<div className="table-actions"><button disabled={busy} onClick={()=>review(r.id,'Approved')}>Approve</button><button disabled={busy} className="danger" onClick={()=>review(r.id,'Rejected')}>Reject</button></div>}</div></div>})}{!visibleRows.length&&<div className="empty">No attendance records found yet.</div>}</div>
 </section>;
}
createRoot(document.getElementById('root')).render(<AppErrorBoundary><App/></AppErrorBoundary>);