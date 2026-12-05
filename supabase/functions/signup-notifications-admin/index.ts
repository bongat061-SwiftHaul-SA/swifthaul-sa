import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import webpush from "npm:web-push@3.6.7";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers});

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers});
  if(!["GET","POST"].includes(req.method))return reply(405,{error:"method_not_allowed"});
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return reply(500,{error:"server_configuration_error"});
  const token=(req.headers.get("Authorization")||"").match(/^Bearer\s+(.+)$/i)?.[1]||"";
  const body=await req.json().catch(()=>({}));
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  let signupUser:any=null;
  if(token){
    const {data:a,error:ae}=await auth.auth.getUser(token);
    if(!ae&&a.user)signupUser=a.user;
    else if(req.method!=="POST")return reply(401,{error:"invalid_or_expired_session"});
  }
  if(!signupUser&&req.method==="POST"){
    const userId=String(body?.user_id||"");
    if(!/^[0-9a-f-]{36}$/i.test(userId))return reply(401,{error:"missing_bearer_token"});
    const {data:lookup,error:lookupError}=await admin.auth.admin.getUserById(userId);
    if(lookupError||!lookup.user)return reply(404,{error:"new_account_not_found"});
    const created=Date.parse(lookup.user.created_at||"");
    if(!Number.isFinite(created)||Date.now()-created>7*24*60*60*1000||created>Date.now()+60*1000)return reply(403,{error:"signup_event_window_expired"});
    signupUser=lookup.user;
  }
  if(!signupUser)return reply(401,{error:"missing_bearer_token"});
  const {data:profile,error:pe}=await admin.from("user_profiles").select("role,account_status,full_name").eq("id",signupUser.id).maybeSingle();
  if(pe||!profile||profile.account_status!=="active")return reply(403,{error:"active_account_required"});

  if(req.method==="POST"){
    if(!["customer","driver"].includes(profile.role))return reply(403,{error:"customer_or_driver_account_required"});
    const created=Date.parse(signupUser.created_at||"");
    if(!Number.isFinite(created)||Date.now()-created>7*24*60*60*1000||created>Date.now()+60*1000)return reply(403,{error:"signup_event_window_expired"});
    const {data:event,error:insertError}=await admin.from("signup_notification_events").upsert({
      user_id:signupUser.id,account_type:profile.role,user_name:profile.full_name||signupUser.user_metadata?.full_name||"",email:signupUser.email||"",created_at:signupUser.created_at
    },{onConflict:"user_id",ignoreDuplicates:true}).select("user_id").maybeSingle();
    if(insertError)return reply(500,{error:"signup_event_record_failed"});
    if(!event)return reply(200,{success:true,recorded:false,duplicate:true});
    const {data:admins,error:adminError}=await admin.from("user_profiles").select("id").in("role",["admin","company_admin"]).eq("account_status","active");
    if(adminError)return reply(500,{error:"admin_recipients_unavailable"});
    const {data:config,error:configError}=await admin.rpc("get_swifthaul_vapid_config");
    let pushSent=0,pushFailed=0;
    if(!configError&&config?.public_key&&config?.private_key){
      webpush.setVapidDetails("mailto:notifications@swifthaul-sa.co.za",config.public_key,config.private_key);
      for(const recipient of admins||[]){
        const {data:subscriptions}=await admin.from("web_push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id",recipient.id);
        for(const sub of subscriptions||[]){
          try{
            await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},
              JSON.stringify({title:profile.role==="driver"?"New SwiftHaul Driver":"New SwiftHaul Customer",body:(profile.full_name||signupUser.email||"A new account")+" has registered. Open Company Admin to review.",url:"?page="+(profile.role==="driver"?"drivers":"customers"),tag:"signup-"+signupUser.id}),{TTL:86400});
            pushSent++;
          }catch(error){
            const code=Number((error as any)?.statusCode||0);
            if(code===404||code===410)await admin.from("web_push_subscriptions").delete().eq("id",sub.id);
            else pushFailed++;
          }
        }
      }
    }
    return reply(200,{success:true,recorded:true,push_sent:pushSent,push_failed:pushFailed,reason:configError?"web_push_not_configured":undefined});
  }

  if(!["admin","company_admin"].includes(profile.role))return reply(403,{error:"company_admin_required"});
  const {data:events,error}=await admin.from("signup_notification_events").select("user_id,account_type,user_name,email,created_at").order("created_at",{ascending:false}).limit(100);
  if(error)return reply(500,{error:"signup_notifications_unavailable"});
  const notifications=(events||[]).map(row=>({id:row.user_id,type:row.account_type==="driver"?"driver_application":"customer_signup",label:row.account_type==="driver"?"New Driver registration":"New Customer registration",user_name:row.user_name,email:row.email,account_status:"registered",created_at:row.created_at,welcome_email_sent:false,admin_email_sent:false,whatsapp_sent:null}));
  return reply(200,{success:true,notifications});
});
