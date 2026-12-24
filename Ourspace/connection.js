import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-client.js";

const indicator = document.querySelector(".online-dot");
const label = document.querySelector(".couple-label");

async function checkSupabaseConnection() {
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY }
    });

    if (!response.ok) {
      throw new Error(`Supabase returned HTTP ${response.status}`);
    }

    if (indicator) {
      indicator.style.backgroundColor = "#7ecb9a";
      indicator.title = "Supabase is reachable";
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
