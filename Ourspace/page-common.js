import {supabase} from "./supabase-client.js";
function setupMoreNavigation(nav){
 const trigger=nav.querySelector(".nav-more-trigger"),panel=nav.querySelector(".nav-more-links");
 if(!trigger||!panel)return;
 const home=nav.querySelector(".nav-links");
 const mobile=()=>window.matchMedia("(max-width: 1099px)").matches;
 const close=()=>{
  panel.classList.remove("is-open","nav-more-floating");
  trigger.setAttribute("aria-expanded","false");
  if(panel.parentElement===document.body)home.appendChild(panel);
 };
 trigger.addEventListener("click",()=>{
  const open=trigger.getAttribute("aria-expanded")!=="true";
  if(open&&mobile()){
   panel.classList.add("nav-more-floating");
   document.body.appendChild(panel);
  }else if(!open&&panel.parentElement===document.body){
   home.appendChild(panel);
   panel.classList.remove("nav-more-floating");
  }
  panel.classList.toggle("is-open",open);
  trigger.setAttribute("aria-expanded",String(open));
 });
 document.addEventListener("click",event=>{
  if(!nav.contains(event.target)&&!panel.contains(event.target))close();
 });
 document.addEventListener("keydown",event=>{if(event.key==="Escape")close();});
 window.addEventListener("resize",()=>{if(!mobile())close();});
 panel.addEventListener("click",event=>{if(event.target.closest("a"))close();});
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
