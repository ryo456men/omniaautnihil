import { supabase } from "./supabase-client.js";

const $ = (id) => document.getElementById(id);
const form = $("auth-form");
const status = $("status");
let mode = "signin";
let currentUser = null;
let currentInviteCode = "";

function message(text, isError = false) {
  status.textContent = text;
  status.style.color = isError ? "#e59b9b" : "#d4a9bd";
}
function showPanel(name) {
  $("auth-panel").classList.toggle("hidden", name !== "auth");
  $("pair-panel").classList.toggle("hidden", name !== "pair");
  $("invite-panel").classList.toggle("hidden", name !== "invite");
  $("signout").classList.toggle("hidden", !currentUser);
}
function setMode(next) {
  mode = next;
  const signup = mode === "signup";
  $("signup-tab").classList.toggle("active", signup);
  $("signin-tab").classList.toggle("active", !signup);
  $("name-label").classList.toggle("hidden", !signup);
  $("display-name").classList.toggle("hidden", !signup);
  $("display-name").required = signup;
  $("password").autocomplete = signup ? "new-password" : "current-password";
  $("auth-submit").textContent = signup ? "Create account" : "Sign in";
  $("heading").innerHTML = signup ? "A space of your own<br><em>begins here.</em>" : "Your little universe<br><em>starts here.</em>";
  $("intro").textContent = signup ? "Create your account. You can invite your person next." : "Sign in, or create your account to make a space together.";
  message("");
}
async function loadPairingState() {
  if (!currentUser) return;
  const { data, error } = await supabase
    .from("couple_members").select("couple_id").eq("user_id", currentUser.id).maybeSingle();
  if (error) throw error;
  if (data?.couple_id) {
    window.location.replace("./index.html");
    return;
  }
  showPanel("pair");
  $("heading").innerHTML = "You're signed in.<br><em>Now find your person.</em>";
  $("intro").textContent = "Your account is ready. Create a space or join one with an invite code.";
}
$("signin-tab").addEventListener("click", () => setMode("signin"));
$("signup-tab").addEventListener("click", () => setMode("signup"));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("email").value.trim();
  const password = $("password").value;
  const submit = $("auth-submit");
  submit.disabled = true;
  try {
    if (mode === "signup") {
      const displayName = $("display-name").value.trim();
      const { data, error } = await supabase.auth.signUp({
        email, password, options: { data: { display_name: displayName } }
      });
      if (error) throw error;
      if (!data.session) {
        message("Account created. Check your email to confirm your address, then return here and sign in.");
        setMode("signin");
        return;
      }
      currentUser = data.user;
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: currentUser.id, display_name: displayName
      });
      if (profileError) throw profileError;
      await loadPairingState();
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: currentUser.id,
        display_name: currentUser.user_metadata?.display_name || email.split("@")[0]
      });
      if (profileError) throw profileError;
      await loadPairingState();
    }
  } catch (error) {
    message(error.message || "Something went wrong. Please try again.", true);
  } finally {
    submit.disabled = false;
  }
});

$("create-space").addEventListener("click", async () => {
  const button = $("create-space");
  button.disabled = true;
  try {
    const { data, error } = await supabase.from("couples")
      .insert({ created_by: currentUser.id }).select("id, invite_code").single();
    if (error) throw error;
    currentInviteCode = data.invite_code;
    $("invite-value").textContent = currentInviteCode;
    showPanel("invite");
    message("Your space has been created.");
  } catch (error) {
    message(error.message || "Couldn't create your space.", true);
  } finally {
    button.disabled = false;
  }
});

$("join-space").addEventListener("click", async () => {
  const button = $("join-space");
  const code = $("invite-code").value.trim();
  if (!code) return message("Enter the invite code first.", true);
  button.disabled = true;
  try {
    const { error } = await supabase.rpc("join_couple_by_code", { code });
    if (error) throw error;
    message("You've joined the space. Welcome in.");
    window.location.replace("./index.html");
  } catch (error) {
    message(error.message || "Couldn't join that space.", true);
  } finally {
    button.disabled = false;
  }
});

$("copy-code").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(currentInviteCode);
    message("Invite code copied.");
  } catch {
    message("Copy isn't available here. Select and copy the code manually.", true);
  }
});
$("continue-home").addEventListener("click", () => window.location.replace("./index.html"));
$("signout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  currentUser = null;
  showPanel("auth");
  setMode("signin");
  message("You've signed out.");
});

const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
if (sessionError) message(sessionError.message, true);
if (sessionData.session) {
  currentUser = sessionData.session.user;
  try { await loadPairingState(); }
  catch (error) { message(error.message || "Couldn't load your space.", true); }
} else {
  showPanel("auth");
  setMode("signin");
}
