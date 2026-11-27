import { isSupabaseConfigured } from "@/lib/supabase/server";
import { LoginForm } from "@/components/auth/login-form";
import { SetupNotice } from "@/components/setup-notice";
import { AuthLayout } from "@/components/auth/auth-layout";

export const metadata = { title: "Accesso" };

export default function LoginPage() {
  return (
    <AuthLayout title="Accesso" subtitle="Entra nella comunità del Seminario Interdiocesano Regina Apostolorum">
      {isSupabaseConfigured() ? <LoginForm /> : <SetupNotice />}
    </AuthLayout>
  );
}
