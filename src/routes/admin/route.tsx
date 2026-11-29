import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { isSupabaseConfigured } from "@/integrations/supabase/config";
import { isCurrentUserAdmin } from "@/integrations/supabase/admin-db";

// Routes under /admin that must stay reachable without an authorized admin
// session: the login form itself, and the two password-recovery steps.
const PUBLIC_ADMIN_PATHS = ["/admin/login", "/admin/forgot-password", "/admin/reset-password"];

export const Route = createFileRoute("/admin")({
  // The admin area is browser-only: the session lives in the browser, and every
  // privileged operation is enforced by the database (RLS + is_admin() RPCs).
  // Remove this line if the GitHub Pages build objects to it.
  ssr: false,
  beforeLoad: async ({ location }) => {
    if (PUBLIC_ADMIN_PATHS.includes(location.pathname)) return;

    if (!isSupabaseConfigured) {
      throw redirect({ to: "/admin/login" });
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      throw redirect({ to: "/admin/login" });
    }

    // UX gate only: the database independently enforces admin rights.
    let admin = false;
    try {
      admin = await isCurrentUserAdmin();
    } catch {
      admin = false;
    }
    if (!admin) {
      throw redirect({ to: "/admin/login" });
    }
  },
  component: () => <Outlet />,
});