import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"GET, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers});

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers});
  if(req.method!=="GET")return reply(405,{error:"method_not_allowed"});
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return reply(500,{error:"server_configuration_error"});
  const token=(req.headers.get("Authorization")||"").match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return reply(401,{error:"missing_bearer_token"});
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:a,error:ae}=await auth.auth.getUser(token);
  if(ae||!a.user)return reply(401,{error:"invalid_or_expired_session"});
  const {data:actor,error:pe}=await admin.from("user_profiles").select("role,account_status").eq("id",a.user.id).maybeSingle();
  if(pe||!actor||actor.account_status!=="active"||!["admin","company_admin"].includes(actor.role))
    return reply(403,{error:"company_admin_required"});

  const q=(new URL(req.url)).searchParams.get("q")?.trim().slice(0,100).toLowerCase()||"";
  const page=Math.max(0,Math.min(100,Number((new URL(req.url)).searchParams.get("page")||"0")||0));
  const {data:profiles,error}=await admin.from("user_profiles")
    .select("id,full_name,phone,account_status,created_at,city,province")
    .eq("role","customer").order("created_at",{ascending:false}).range(page*50,page*50+49);
  if(error)return reply(500,{error:"customer_directory_unavailable"});
  const ids=(profiles||[]).map(p=>p.id);
  const {data:users,error:userError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
  if(userError)return reply(500,{error:"customer_contact_lookup_unavailable"});
  const byId=new Map((users?.users||[]).map(u=>[u.id,u]));
  const rows=(profiles||[]).map(p=>{
    const u=byId.get(p.id);
    return {id:p.id,name:p.full_name||u?.user_metadata?.full_name||"Customer",email:u?.email||"",phone:p.phone||"",status:p.account_status,created_at:p.created_at,city:p.city||"",province:p.province||"",email_confirmed:!!u?.email_confirmed_at};
  }).filter(row=>!q||[row.name,row.email,row.phone,row.city,row.province].some(v=>String(v).toLowerCase().includes(q)));
  return reply(200,{success:true,customers:rows,page,page_size:50,has_more:(profiles||[]).length===50});
});
