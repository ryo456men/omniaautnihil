import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://brktgxgaptqrlqttlrzs.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_R4jhVgTMi6AT7dlF_zWANA_OPJGxEZj";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
