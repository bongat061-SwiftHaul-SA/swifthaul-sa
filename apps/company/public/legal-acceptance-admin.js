(()=>{"use strict";
const $=id=>document.getElementById(id),esc=v=>String(v??"");
let allRecords=[];
const partyLabel=v=>v==="customer"?"Customer":"Driver";
const documentLabel=v=>v==="privacy"?"POPIA Privacy Policy":"Terms & Conditions";
const visibleRecords=()=>allRecords.filter(r=>(!("legal-register-party" in document)||$("legal-register-party").value==="all"||r.party_type===$("legal-register-party").value)&&($("legal-register-document").value==="all"||r.document_type===$("legal-register-document").value));
function render(){
 const body=$("legal-register-body"),rows=visibleRecords();
 body.replaceChildren();
 for(const item of rows){
  const tr=document.createElement("tr");
  const values=[partyLabel(item.party_type),item.user_id,item.reference_type,item.reference_id||"—",documentLabel(item.document_type),item.terms_version,new Date(item.accepted_at).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"}),item.acceptance_method];
  for(const value of values){const td=document.createElement("td");td.textContent=esc(value);tr.append(td);}body.append(tr);
 }
 $("legal-register-count").textContent=rows.length+" of "+allRecords.length+" records";
 $("legal-register-status").textContent=rows.length?"Filtered acceptance history loaded. Records are read-only.":"No records match these filters.";
}
async function load(){
 const status=$("legal-register-status"),body=$("legal-register-body");
 if(!status||!body)return;
 const client=window.swiftHaulSupabase;
 if(!client){status.textContent="Secure Admin connection is not ready. Refresh after signing in.";return;}
 status.textContent="Loading protected acceptance records…";body.replaceChildren();
 try{
  const {data,error}=await client.functions.invoke("admin-legal-register",{method:"GET"});
  if(error)throw error;
  if(!data||!Array.isArray(data.records))throw new Error(data?.error||"Register response unavailable");
  allRecords=data.records;render();
 }catch(e){status.textContent=e?.message||"Could not load acceptance records.";}
}
function exportCsv(){
 const rows=[["Party","User ID","Reference type","Reference ID","Document","Document version","Accepted at (SAST)","Method"],...visibleRecords().map(r=>[partyLabel(r.party_type),r.user_id,r.reference_type,r.reference_id||"",documentLabel(r.document_type),r.terms_version,new Date(r.accepted_at).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"}),r.acceptance_method])];
 const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\r\n");
 const a=document.createElement("a"),url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.href=url;a.download="swifthaul-legal-acceptance-register.csv";a.click();URL.revokeObjectURL(url);
}
function downloadPdf(){
 const rows=visibleRecords();
 if(!rows.length){$("legal-register-status").textContent="There are no records in this selection to export.";return;}
 const heading="SwiftHaul SA — Legal & Consent Register";
 const title=partyTitle()+" · "+documentTitle();
 const table=rows.map(r=>"<tr>"+[partyLabel(r.party_type),r.user_id,r.reference_type,r.reference_id||"—",documentLabel(r.document_type),r.terms_version,new Date(r.accepted_at).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"}),r.acceptance_method].map(v=>"<td>"+escapeHtml(v)+"</td>").join("")+"</tr>").join("");
 const w=window.open("","_blank","noopener,noreferrer");
 if(!w){$("legal-register-status").textContent="Allow pop-ups to create the PDF, then try again.";return;}
 w.document.write("<!doctype html><html><head><meta charset='utf-8'><title>"+heading+"</title><style>body{font:12px Arial,sans-serif;color:#111;padding:24px}h1{font-size:20px}p{color:#444}.meta{margin:12px 0 20px}table{width:100%;border-collapse:collapse;font-size:9px}th,td{border:1px solid #bbb;padding:6px;text-align:left;overflow-wrap:anywhere}th{background:#eee}footer{margin-top:24px;font-size:10px;color:#555}@media print{@page{size:landscape;margin:12mm}button{display:none}}</style></head><body><h1>"+heading+"</h1><p class='meta'>"+title+"<br>"+rows.length+" records · Generated "+new Date().toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"})+"</p><table><thead><tr>"+["Party","User ID","Reference","Reference ID","Document","Version","Accepted at (SAST)","Method"].map(v=>"<th>"+v+"</th>").join("")+"</tr></thead><tbody>"+table+"</tbody></table><footer>Confidential administrative record. Acceptance history is read-only.</footer><script>window.onload=()=>window.print()<\/script></body></html>");
 w.document.close();
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function partyTitle(){const v=$("legal-register-party").value;return v==="all"?"All parties":partyLabel(v);}
function documentTitle(){const v=$("legal-register-document").value;return v==="all"?"All documents":documentLabel(v);}
document.addEventListener("DOMContentLoaded",()=>{
 $("legal-register-refresh")?.addEventListener("click",load);
 $("legal-register-export")?.addEventListener("click",exportCsv);
 $("legal-register-pdf")?.addEventListener("click",downloadPdf);
 $("legal-register-party")?.addEventListener("change",render);
 $("legal-register-document")?.addEventListener("change",render);
 if(location.search.includes("page=legal-register"))load();
});
document.addEventListener("account-ready",()=>{if(location.search.includes("page=legal-register")||!$("legal-acceptance-register")?.hidden)load();});
window.swiftHaulLegalRegisterLoad=load;
})();