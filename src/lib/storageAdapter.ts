import type { PosData } from "../types";
import { supabase } from "./supabaseClient";

export const pushLocalToSupabase = async (data: PosData) => {
  if (!supabase) throw new Error("Supabase env variables are not configured.");
  const { error } = await supabase.from("af_settings").upsert({
    id: "main",
    data,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
};

export const pullSupabaseToLocal = async () => {
  if (!supabase) throw new Error("Supabase env variables are not configured.");
  const { data, error } = await supabase.from("af_settings").select("data").eq("id", "main").maybeSingle();
  if (error) throw error;
  if (!data?.data) throw new Error("No Supabase POS backup found.");
  return data.data as PosData;
};
