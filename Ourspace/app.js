import { supabase } from "./supabase-client.js";

const $ = (id) => document.getElementById(id);
const BUCKET = "ourspace-memories";
const QUESTION = "What's one ordinary moment with me that you wish you could experience again?";
let user = null;
let coupleId = null;
let realtimeChannel = null;
let memoryRecords = [];

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function setStatus(element, text, isError = false) {
  element.textContent = text;
  element.style.color = isError ? "#e59b9b" : "";
}
function makeId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
}
function safeText(value) {
  return typeof value === "string" ? value : "";
}
function extensionFor(file) {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[file.type] || null;
}

async function getMembership() {
  const { data, error } = await supabase.from("couple_members")
    .select("couple_id").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  if (!data?.couple_id) {
    window.location.replace("./auth.html");
    return null;
  }
  return data.couple_id;
}

async function loadHeader() {
  const { data: members, error } = await supabase.from("couple_members")
    .select("user_id").eq("couple_id", coupleId);
  if (error) throw error;
  const ids = (members || []).map((member) => member.user_id);
  const { data: profiles, error: profileError } = await supabase.from("profiles")
    .select("id, display_name").in("id", ids);
  if (profileError) throw profileError;
  const own = (profiles || []).find((profile) => profile.id === user.id);
  const partner = (profiles || []).find((profile) => profile.id !== user.id);
  $("couple-label").textContent = partner?.display_name
    ? `${own?.display_name || "You"} + ${partner.display_name}`
    : own?.display_name || "Your space";
}

async function loadStreak() {
  const { data, error } = await supabase.from("question_answers")
    .select("question_date,user_id").eq("couple_id", coupleId)
    .order("question_date", { ascending: false });
  if (error) throw error;
  const participants = new Map();
  for (const row of data || []) {
    if (!participants.has(row.question_date)) participants.set(row.question_date, new Set());
    participants.get(row.question_date).add(row.user_id);
  }
  const completeDays = [...participants.entries()]
    .filter(([, ids]) => ids.size >= 2).map(([date]) => date).sort();
  const today = localDateString();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = localDateString(yesterdayDate);
  const start = completeDays.includes(today) ? today : completeDays.includes(yesterday) ? yesterday : null;
  let current = 0;
  if (start) {
    let cursor = new Date(start + "T12:00:00");
    const complete = new Set(completeDays);
    while (complete.has(localDateString(cursor))) {
      current++;
      cursor.setDate(cursor.getDate() - 1);
    }
  }
  let best = 0, run = 0, previous = null;
  for (const day of completeDays) {
    const date = new Date(day + "T12:00:00");
    if (previous) {
      const expected = new Date(previous + "T12:00:00");
      expected.setDate(expected.getDate() + 1);
      run = localDateString(expected) === day ? run + 1 : 1;
    } else run = 1;
    best = Math.max(best, run);
    previous = day;
  }
  const todayCount = participants.get(today)?.size || 0;
  $("streak-count").textContent = String(current);
  $("streak-best").textContent = String(best);
  $("streak-status").textContent = todayCount >= 2
    ? "Both of you showed up today. Keep it going."
    : todayCount === 1
      ? "One answer is in. The other is still needed for today."
      : current > 0
        ? "Your streak is alive. Answer today's question together."
        : "A streak begins when both of you answer on the same day.";
}

async function loadAnswers() {
  const today = localDateString();
  $("today-date").textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long", month: "long", day: "numeric"
  });
  const { data, error } = await supabase.from("question_answers")
    .select("id, user_id, answer, updated_at")
    .eq("couple_id", coupleId).eq("question_date", today);
  if (error) throw error;
  const own = (data || []).find((answer) => answer.user_id === user.id);
  const partner = (data || []).find((answer) => answer.user_id !== user.id);
  $("sharedAnswer").value = own?.answer || "";
  $("clearAnswer").hidden = !own;
  const partnerPanel = $("partner-answer");
  partnerPanel.replaceChildren();
  if (partner) {
    const heading = document.createElement("h4");
    heading.textContent = "Your person's answer";
    const body = document.createElement("p");
    body.textContent = partner.answer;
    partnerPanel.append(heading, body);
    partnerPanel.hidden = false;
  } else {
    partnerPanel.hidden = true;
  }
  setStatus($("saveMessage"), own ? "Your answer is saved. You can update it anytime today." : "Your answer is private to your shared space.");
  await loadStreak();
}

async function clearAnswer() {
  const button = $("clearAnswer");
  if (!confirm("Delete your answer for today? Your partner will no longer see it.")) return;
  button.disabled = true;
  try {
    const { error } = await supabase.from("question_answers").delete()
      .eq("couple_id", coupleId).eq("question_date", localDateString()).eq("user_id", user.id);
    if (error) throw error;
    $("sharedAnswer").value = "";
    await loadAnswers();
    setStatus($("saveMessage"), "Your answer has been deleted.");
  } catch (error) {
    setStatus($("saveMessage"), error.message || "Could not delete your answer.", true);
  } finally {
    button.disabled = false;
  }
}

async function saveAnswer() {
  const button = $("saveAnswer");
  const answer = $("sharedAnswer").value.trim();
  if (!answer) return setStatus($("saveMessage"), "Write something first.", true);
  if (answer.length > 3000) return setStatus($("saveMessage"), "Keep your answer under 3,000 characters.", true);
  button.disabled = true;
  try {
    const { error } = await supabase.from("question_answers").upsert({
      couple_id: coupleId,
      question_date: localDateString(),
      prompt: QUESTION,
      user_id: user.id,
      answer
    }, { onConflict: "couple_id,question_date,user_id" });
    if (error) throw error;
    setStatus($("saveMessage"), "Saved. Your person can see it now.");
    try {
      await loadAnswers();
    } catch (refreshError) {
      console.error("Answer saved, but refresh failed:", refreshError);
      setStatus($("saveMessage"), "Your answer was saved, but the latest view couldn't refresh. Reload the page.", true);
    }
  } catch (error) {
    setStatus($("saveMessage"), error.message || "Couldn't save your answer.", true);
  } finally {
    button.disabled = false;
  }
}

function clearMemoryGrid() {
  $("memoryGrid").replaceChildren();
}
async function renderMemories() {
  const { data, error } = await supabase.from("memories")
    .select("id, author_id, caption, memory_date, image_path")
    .eq("couple_id", coupleId).order("memory_date", { ascending: false });
  if (error) throw error;
  memoryRecords = data || [];
  clearMemoryGrid();
  if (!memoryRecords.length) {
    const empty = document.createElement("div");
    empty.className = "memory-empty";
    const symbol = document.createElement("span");
    symbol.textContent = "✦";
    const title = document.createElement("h3");
    title.textContent = "Your story starts here.";
    const description = document.createElement("p");
    description.textContent = "Add a photo and give that moment a place to live.";
    empty.append(symbol, title, description);
    $("memoryGrid").append(empty);
    return;
  }

  for (const memory of memoryRecords) {
    const { data: signed, error: signedError } = await supabase.storage
      .from(BUCKET).createSignedUrl(memory.image_path, 60 * 60);
    if (signedError) {
      console.error("Could not create memory image URL:", signedError.message);
      continue;
    }
    const card = document.createElement("button");
    card.type = "button";
    card.className = "memory-item";
    card.setAttribute("aria-label", `View memory: ${memory.caption}`);
    const image = document.createElement("img");
    image.src = signed.signedUrl;
    image.alt = memory.caption;
    image.loading = "lazy";
    const info = document.createElement("span");
    info.className = "memory-info";
    const title = document.createElement("strong");
    title.textContent = memory.caption;
    const date = document.createElement("span");
    date.textContent = memory.memory_date;
    info.append(title, date);
    card.append(image, info);
    card.addEventListener("click", () => openMemory(memory, signed.signedUrl));
    $("memoryGrid").append(card);
  }
}
function openMemory(memory, url) {
  $("viewerImage").src = url;
  $("viewerCaption").textContent = memory.caption;
  $("viewerDate").textContent = memory.memory_date;
  $("memoryViewer").hidden = false;
  $("closeViewer").focus();
}
function closeMemoryViewer() {
  $("memoryViewer").hidden = true;
  $("viewerImage").removeAttribute("src");
}

async function saveMemory(event) {
  event.preventDefault();
  const button = $("saveMemoryBtn");
  const file = $("memoryImage").files?.[0];
  const caption = $("memoryCaption").value.trim();
  const date = $("memoryDate").value;
  const extension = file ? extensionFor(file) : null;
  if (!file || !extension) return setStatus($("memoryMessage"), "Choose a JPEG, PNG, WebP or GIF image.", true);
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) return setStatus($("memoryMessage"), "Choose an image larger than 0 bytes and no bigger than 5 MB.", true);
  if (!caption || caption.length > 100) return setStatus($("memoryMessage"), "Add a caption of 1 to 100 characters.", true);
  if (!date || date > localDateString()) return setStatus($("memoryMessage"), "Choose a valid date that isn't in the future.", true);

  button.disabled = true;
  let uploadedPath = null;
  let metadataInserted = false;
  try {
    uploadedPath = `${coupleId}/${user.id}/${makeId()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(uploadedPath, file, {
      contentType: file.type, upsert: false, cacheControl: "3600"
    });
    if (uploadError) throw uploadError;

    const { error: insertError } = await supabase.from("memories").insert({
      couple_id: coupleId,
      author_id: user.id,
      caption,
      memory_date: date,
      image_path: uploadedPath
    });
    if (insertError) throw insertError;
    metadataInserted = true;

    $("memoryForm").reset();
    $("memoryForm").hidden = true;
    setStatus($("memoryListMessage"), "Memory saved.");
    try {
      await renderMemories();
    } catch (refreshError) {
      console.error("Memory saved, but refresh failed:", refreshError);
      setStatus($("memoryListMessage"), "Memory saved, but the gallery couldn't refresh. Reload the page.", true);
    }
  } catch (error) {
    if (uploadedPath && !metadataInserted) {
      const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([uploadedPath]);
      if (cleanupError) console.error("Upload cleanup failed:", cleanupError.message);
    }
    setStatus($("memoryMessage"), error.message || "Couldn't save that memory.", true);
  } finally {
    button.disabled = false;
  }
}

async function signOut() {
  const button = $("dashboard-signout");
  button.disabled = true;
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    window.location.replace("./auth.html");
  } catch (error) {
    button.disabled = false;
    console.error("Sign out failed:", error);
    alert("Couldn't sign out. Please try again.");
  }
}

function subscribeToChanges() {
  realtimeChannel = supabase.channel(`ourspace-${coupleId}`)
    .on("postgres_changes", {
      event: "*", schema: "public", table: "question_answers",
      filter: `couple_id=eq.${coupleId}`
    }, () => loadAnswers().catch((error) => console.error("Answer refresh failed:", error)))
    .on("postgres_changes", {
      event: "*", schema: "public", table: "memories",
      filter: `couple_id=eq.${coupleId}`
    }, () => renderMemories().catch((error) => console.error("Memory refresh failed:", error)))
    .subscribe((state) => {
      const dot = $("connection-dot");
      dot.title = state === "SUBSCRIBED" ? "Live updates connected" : "Live updates reconnecting";
      dot.style.backgroundColor = state === "SUBSCRIBED" ? "#7ecb9a" : "#d4a9bd";
    });
}

$("saveAnswer").addEventListener("click", saveAnswer);
$("clearAnswer").addEventListener("click", clearAnswer);
$("addMemoryBtn").addEventListener("click", () => { $("memoryForm").hidden = !$("memoryForm").hidden; });
$("cancelMemoryBtn").addEventListener("click", () => { $("memoryForm").reset(); $("memoryForm").hidden = true; setStatus($("memoryMessage"), ""); });
$("memoryForm").addEventListener("submit", saveMemory);
$("closeViewer").addEventListener("click", closeMemoryViewer);
$("memoryViewer").addEventListener("click", (event) => { if (event.target === $("memoryViewer")) closeMemoryViewer(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !$("memoryViewer").hidden) closeMemoryViewer(); });
$("dashboard-signout").addEventListener("click", signOut);

function setupMoreNavigation(){
 const nav=document.querySelector('.bottom-nav');
 if(!nav)return;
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
function setupSidebarToggle() {
  const nav = document.querySelector(".bottom-nav");
  const toggle = nav?.querySelector(".sidebar-toggle");
  if (!nav || !toggle) return;
  let collapsed = false;
  try { collapsed = localStorage.getItem("ourspace-sidebar-collapsed") === "true"; } catch {}
  document.body.classList.toggle("sidebar-collapsed", collapsed);
  const sync = () => {
    const isCollapsed = document.body.classList.contains("sidebar-collapsed");
    toggle.setAttribute("aria-expanded", String(!isCollapsed));
    toggle.setAttribute("aria-label", isCollapsed ? "Expand sidebar" : "Collapse sidebar");
    toggle.title = isCollapsed ? "Expand sidebar" : "Collapse sidebar";
    toggle.querySelector("span").textContent = isCollapsed ? "›" : "‹";
  };
  sync();
  toggle.addEventListener("click", () => {
    document.body.classList.toggle("sidebar-collapsed");
    try { localStorage.setItem("ourspace-sidebar-collapsed", String(document.body.classList.contains("sidebar-collapsed"))); } catch {}
    sync();
  });
}
setupSidebarToggle();
setupMoreNavigation();

try {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  user = data.session?.user || null;
  if (!user) {
    window.location.replace("./auth.html");
  } else {
    coupleId = await getMembership();
    if (coupleId) {
      await Promise.all([loadHeader(), loadAnswers(), renderMemories()]);
      subscribeToChanges();
    }
  }
} catch (error) {
  console.error("Ourspace failed to initialize:", error);
  document.body.insertAdjacentHTML("afterbegin", '<p class="app-error" role="alert">Ourspace could not load your shared space. Refresh the page or sign in again.</p>');
}
