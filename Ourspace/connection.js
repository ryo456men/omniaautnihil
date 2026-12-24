import { supabase } from "./supabase-client.js";

const indicator = document.querySelector(".online-dot");
const label = document.querySelector(".couple-label");

async function checkSupabaseConnection() {
  try {
    const { error } = await supabase.auth.getSession();
    if (error) throw error;

    if (indicator) {
      indicator.style.backgroundColor = "#7ecb9a";
      indicator.title = "Supabase connected";
    }
    if (label) label.textContent = "R + M · connected";
  } catch (error) {
    console.error("Supabase connection check failed:", error);
    if (indicator) {
      indicator.style.backgroundColor = "#d97878";
      indicator.title = "Connection unavailable";
    }
    if (label) label.textContent = "Connection unavailable";
  }
}

checkSupabaseConnection();
