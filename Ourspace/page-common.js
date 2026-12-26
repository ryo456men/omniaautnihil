import {supabase} from "./supabase-client.js";
function setupMoreNavigation(nav){
 const trigger=nav.querySelector(".nav-more-trigger"),source=nav.querySelector(".nav-more-links");
 if(!trigger||!source)return;
 let menu=null;
 const close=()=>{
  menu?.remove();menu=null;
  trigger.setAttribute("aria-expanded","false");
 };
 const open=()=>{
  close();
  menu=document.createElement("div");
  menu.id="ourspace-more-menu";
  menu.setAttribute("role","menu");
  menu.style.cssText="position:fixed!important;z-index:2147483000!important;right:18px!important;bottom:calc(104px + env(safe-area-inset-bottom))!important;top:auto!important;left:auto!important;width:196px!important;max-width:calc(100vw - 36px)!important;display:flex!important;flex-direction:column!important;gap:5px!important;padding:9px!important;border:1px solid rgba(197,177,142,.42)!important;border-radius:14px!important;background:rgba(20,19,16,.98)!important;box-shadow:0 16px 48px rgba(0,0,0,.75)!important;backdrop-filter:blur(18px)!important;";
  for(const original of source.querySelectorAll("a")){
   const link=original.cloneNode(true);
   link.setAttribute("role","menuitem");
   link.style.cssText="display:flex!important;align-items:center!important;gap:12px!important;width:100%!important;min-height:46px!important;box-sizing:border-box!important;padding:10px 12px!important;border:0!important;border-radius:8px!important;color:#e2d9c9!important;background:transparent!important;font:500 12px Arial,sans-serif!important;text-decoration:none!important;";
   const icon=link.querySelector(".nav-icon");if(icon)icon.style.cssText="display:inline-grid!important;place-items:center!important;width:22px!important;flex:none!important;font-size:17px!important;";
   const label=link.querySelector(".nav-link-label");if(label)label.style.cssText="display:inline!important;font-size:12px!important;";
   menu.append(link);
  }
  document.body.append(menu);
  trigger.setAttribute("aria-expanded","true");
 };
 trigger.addEventListener("click",event=>{
  event.preventDefault();event.stopPropagation();
  if(menu)close();else open();
 });
 document.addEventListener("click",event=>{
  if(menu&&!menu.contains(event.target)&&!trigger.contains(event.target))close();
 });
 document.addEventListener("keydown",event=>{if(event.key==="Escape")close();});
 window.addEventListener("resize",close);
 source.setAttribute("aria-hidden","true");
}
export async function initPage(active){
 const {data:s,error:se}=await supabase.auth.getSession();if(se)throw se;const user=s.session?.user;if(!user){location.replace("./auth.html");return null;}
 const {data:m,error:me}=await supabase.from("couple_members").select("couple_id").eq("user_id",user.id).maybeSingle();if(me)throw me;if(!m?.couple_id){location.replace("./auth.html");return null;}
 const coupleId=m.couple_id;const {data:members,error:ce}=await supabase.from("couple_members").select("user_id").eq("couple_id",coupleId);if(ce)throw ce;
 const ids=(members||[]).map(x=>x.user_id);const {data:profiles,error:pe}=await supabase.from("profiles").select("id,display_name").in("id",ids);if(pe)throw pe;
 const own=(profiles||[]).find(x=>x.id===user.id),partner=(profiles||[]).find(x=>x.id!==user.id)||null;const label=partner?.display_name?(own?.display_name||"You")+" + "+partner.display_name:own?.display_name||"Your space";
 const header=document.querySelector("[data-page-header]");if(header)header.innerHTML='<a class="page-logo" href="./index.html" aria-label="our.space home"><span class="brand-mark" aria-hidden="true"><i></i><i></i></span><span class="brand-word">our<span>.</span>space</span><span class="brand-caption">A WORLD OF TWO</span></a><div class="page-top-actions"><span class="page-couple" id="page-couple-label"></span><button class="page-signout" id="page-signout" type="button">Sign out</button></div>';
 const cl=document.getElementById("page-couple-label");if(cl)cl.textContent=label;
 document.getElementById("page-signout")?.addEventListener("click",async()=>{const b=document.getElementById("page-signout");b.disabled=true;const r=await supabase.auth.signOut();if(r.error){b.disabled=false;setStatus("page-global-status",r.error.message,true);return;}location.replace("./auth.html");});
 const nav=document.querySelector("[data-page-nav]");
 if(nav){
  const links=[["index.html","⌂","Home","home"],["chat.html","☏","Chat","chat"],["diary.html","✎","Diary","diary"]];
  const more=[["memories.html","▧","Memories","memories"],["play.html","✦","Play","play"],["settings.html","⚙","Settings","settings"]];
  const makeLink=x=>'<a href="./'+x[0]+'" class="'+(x[3]===active?"active":"")+'" '+(x[3]===active?'aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+x[1]+'</span><span class="nav-link-label">'+x[2]+'</span>'+(x[3]===active?'<span class="nav-current-dot" aria-hidden="true"></span>':'')+'</a>';
  nav.innerHTML='<div class="nav-brand"><span class="nav-brand-mark" aria-hidden="true">o<span>.</span></span><span class="nav-brand-copy"><strong>our.space</strong><small>YOUR PRIVATE WORLD</small></span><button class="sidebar-toggle" type="button" aria-label="Collapse sidebar" aria-expanded="true" title="Collapse sidebar"><span aria-hidden="true">‹</span></button></div><p class="nav-section-label">YOUR SPACE</p><div class="nav-links">'+links.map(makeLink).join("")+'<button class="nav-more-trigger" type="button" aria-expanded="false" aria-controls="nav-more-links"><span class="nav-icon" aria-hidden="true">•••</span><span class="nav-link-label">More</span></button><div class="nav-more-links" id="nav-more-links">'+more.map(makeLink).join("")+'</div></div><div class="nav-footer"><span class="nav-footer-mark">✦</span><span><strong>Just the two of you.</strong><small>A little place to belong.</small></span></div>';
  setupMoreNavigation(nav);
 }
 const toggle=nav?.querySelector(".sidebar-toggle");
 if(toggle){
  let collapsed=false;try{collapsed=localStorage.getItem("ourspace-sidebar-collapsed")==="true";}catch{}
  document.body.classList.toggle("sidebar-collapsed",collapsed);
  const sync=()=>{const state=document.body.classList.contains("sidebar-collapsed");toggle.setAttribute("aria-expanded",String(!state));toggle.setAttribute("aria-label",state?"Expand sidebar":"Collapse sidebar");toggle.title=state?"Expand sidebar":"Collapse sidebar";toggle.querySelector("span").textContent=state?"›":"‹";};
  sync();toggle.addEventListener("click",()=>{document.body.classList.toggle("sidebar-collapsed");try{localStorage.setItem("ourspace-sidebar-collapsed",String(document.body.classList.contains("sidebar-collapsed")));}catch{}sync();});
 }
 return {user,coupleId,own,partner,profiles:profiles||[]};
}
export function setStatus(id,text,error=false){const e=document.getElementById(id);if(e){e.textContent=text;e.style.color=error?"#e59b9b":"";}}
export {supabase};
