import {supabase} from "./supabase-client.js";
export async function initPage(active){
 const {data:s,error:se}=await supabase.auth.getSession();if(se)throw se;const user=s.session?.user;if(!user){location.replace("./auth.html");return null;}
 const {data:m,error:me}=await supabase.from("couple_members").select("couple_id").eq("user_id",user.id).maybeSingle();if(me)throw me;if(!m?.couple_id){location.replace("./auth.html");return null;}
 const coupleId=m.couple_id;const {data:members,error:ce}=await supabase.from("couple_members").select("user_id").eq("couple_id",coupleId);if(ce)throw ce;
 const ids=(members||[]).map(x=>x.user_id);const {data:profiles,error:pe}=await supabase.from("profiles").select("id,display_name,avatar_path").in("id",ids);if(pe)throw pe;
 const own=(profiles||[]).find(x=>x.id===user.id),partner=(profiles||[]).find(x=>x.id!==user.id)||null;const label=partner?.display_name?(own?.display_name||"You")+" + "+partner.display_name:own?.display_name||"Your space";
 const header=document.querySelector("[data-page-header]");if(header)header.innerHTML='<a class="page-logo" href="./index.html">our<span>.</span>space</a><div class="page-top-actions"><span class="page-couple" id="page-couple-label"></span><button class="page-signout" id="page-signout" type="button">Sign out</button></div>';
 const cl=document.getElementById("page-couple-label");if(cl)cl.textContent=label;
 document.getElementById("page-signout")?.addEventListener("click",async()=>{const b=document.getElementById("page-signout");b.disabled=true;const r=await supabase.auth.signOut();if(r.error){b.disabled=false;setStatus("page-global-status",r.error.message,true);return;}location.replace("./auth.html");});
 const nav=document.querySelector("[data-page-nav]");if(nav){const links=[["index.html","⌂","Home","home"],["diary.html","✎","Diary","diary"],["play.html","✦","Play","play"],["memories.html","▧","Memories","memories"],["settings.html","⚙","Settings","settings"]];nav.innerHTML=links.map(x=>'<a href="./'+x[0]+'" class="'+(x[3]===active?"active":"")+'" '+(x[3]===active?'aria-current="page"':'')+'><span>'+x[1]+'</span>'+x[2]+'</a>').join("");}
 return {user,coupleId,own,partner,profiles:profiles||[]};
}
export function setStatus(id,text,error=false){const e=document.getElementById(id);if(e){e.textContent=text;e.style.color=error?"#e59b9b":"";}}
export {supabase};
