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
  if (!currentUser) throw new Error("Your session has expired. Please sign in again.");
  const { data, error } = await supabase
    .from("couple_members").select("couple_id").eq("user_id", currentUser.id).maybeSingle();
  if (error) throw error;
  message(""); // Clear stale auth errors once the signed-in session is verified.
  if (data?.couple_id) {
    window.location.replace("./index.html");
    return true;
  }
  showPanel("pair");
  $("heading").innerHTML = "You're signed in.<br><em>Now find your person.</em>";
  $("intro").textContent = "Your account is ready. Create a space or join one with an invite code.";
  return false;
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
      if (!displayName) throw new Error("Enter the name you'd like your partner to see.");
      const emailRedirectTo = new URL("./auth.html", window.location.href).toString();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
          emailRedirectTo
        }
      });
      if (error) throw error;
      if (!data.session) {
        setMode("signin");
        message("Account created. Check your email, confirm your address, then sign in here.");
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
  if (!currentUser) return message("Your session has expired. Sign in again.", true);
  button.disabled = true;
  try {
    const { data, error } = await supabase.rpc("create_couple_for_current_user");
    if (error) throw error;
    const created = Array.isArray(data) ? data[0] : data;
    if (!created?.invite_code) throw new Error("The space was created, but its invite code wasn't returned. Check your spaces before trying again.");
    currentInviteCode = created.invite_code;
    $("invite-value").textContent = currentInviteCode;
    showPanel("invite");
    message("Your space has been created.");
  } catch (error) {
    // A network interruption can hide a successful RPC response. Recover the
    // created space from membership rather than encouraging a duplicate retry.
    try {
      const { data: membership } = await supabase.from("couple_members")
        .select("couple_id").eq("user_id", currentUser.id).maybeSingle();
      if (membership?.couple_id) {
        const { data: couple } = await supabase.from("couples")
          .select("invite_code").eq("id", membership.couple_id).single();
        if (couple?.invite_code) {
          currentInviteCode = couple.invite_code;
          $("invite-value").textContent = currentInviteCode;
          showPanel("invite");
          message("Your space was created. Here's the invite code.");
          return;
        }
        window.location.replace("./index.html");
        return;
      }
    } catch (recoveryError) {
      console.error("Could not recover couple creation result:", recoveryError);
    }
    message(error.message || "Couldn't create your space.", true);
  } finally {
    button.disabled = false;
  }
});

$("join-space").addEventListener("click", async () => {
  const button = $("join-space");
  const code = $("invite-code").value.trim().toUpperCase();
  if (!code) return message("Enter the invite code first.", true);
  if (!/^[A-F0-9]{10}$/.test(code)) return message("That invite code should contain 10 letters or numbers.", true);
  button.disabled = true;
  try {
    const { error } = await supabase.rpc("join_couple_by_code", { code });
    if (error) throw error;
    message("You've joined the space. Welcome in.");
    window.location.replace("./index.html");
  } catch (error) {
    // If the join committed but its response was lost, membership is the
    // authoritative result. Do not leave the user stuck on the pairing screen.
    try {
      const { data: membership } = await supabase.from("couple_members")
        .select("couple_id").eq("user_id", currentUser.id).maybeSingle();
      if (membership?.couple_id) {
        window.location.replace("./index.html");
        return;
      }
    } catch (recoveryError) {
      console.error("Could not recover invite join result:", recoveryError);
    }
    message(error.message || "Couldn't join that space.", true);
  } finally {
    button.disabled = false;
  }
});

$("copy-code").addEventListener("click", async () => {
  if (!currentInviteCode) return message("There isn't an invite code to copy yet.", true);
  try {
    await navigator.clipboard.writeText(currentInviteCode);
    message("Invite code copied.");
  } catch {
    message("Copy isn't available here. Select and copy the code manually.", true);
  }
});
$("continue-home").addEventListener("click", () => window.location.replace("./index.html"));
$("signout").addEventListener("click", async () => {
  const button = $("signout");
  button.disabled = true;
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    currentUser = null;
    currentInviteCode = "";
    showPanel("auth");
    setMode("signin");
    message("You've signed out.");
  } catch (error) {
    message(error.message || "Couldn't sign out. Please try again.", true);
  } finally {
    button.disabled = false;
  }
});

const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
if (sessionError) {
  showPanel("auth");
  message(sessionError.message, true);
} else if (sessionData.session) {
  currentUser = sessionData.session.user;
  try { await loadPairingState(); }
  catch (error) { showPanel("pair"); message(error.message || "Couldn't load your space.", true); }
} else {
  showPanel("auth");
  setMode("signin");
}
