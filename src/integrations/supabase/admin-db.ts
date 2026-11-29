// Browser-side Supabase handle for admin screens. The generated types.ts is stale
// versus the real schema, so this client is deliberately untyped; row types live in
// db-types.ts. Authorization is NOT done here: RLS and the admin RPCs enforce it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "./client";

export const db = supabase as unknown as SupabaseClient;

export function describeDbError(error: { code?: string | undefined; message?: string | undefined }): string {
  switch (error.code) {
    case "42501":
      return "Accès refusé : droits administrateur requis.";
    case "23503":
      return "Action impossible : cette catégorie contient encore des produits.";
    case "22023":
      return "Données invalides.";
    case "P0002":
      return "Élément introuvable.";
    default:
      return error.message ?? "Erreur inconnue.";
  }
}

/** UX gate only. The database re-checks is_admin() on every privileged operation. */
export async function isCurrentUserAdmin(): Promise<boolean> {
  const { data, error } = await db.rpc("is_admin");
  return !error && data === true;
}