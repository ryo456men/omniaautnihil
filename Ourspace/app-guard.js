import { supabase } from "./supabase-client.js";

const { data: { session }, error: sessionError } = await supabase.auth.getSession();
if (sessionError || !session) {
  window.location.replace("./auth.html");
} else {
  const { data, error } = await supabase.from("couple_members")
    .select("couple_id").eq("user_id", session.user.id).maybeSingle();
  if (error || !data?.couple_id) {
    window.location.replace("./auth.html");
  } else {
    const indicator = document.querySelector(".online-dot");
    const label = document.querySelector(".couple-label");
    if (indicator) {
      indicator.style.backgroundColor = "#7ecb9a";
      indicator.title = "Signed in and connected";
    }
    if (label) {
      const { data: profile } = await supabase.from("profiles")
        .select("display_name").eq("id", session.user.id).maybeSingle();
      label.textContent = profile?.display_name || "Our space";
    }
  }
}
