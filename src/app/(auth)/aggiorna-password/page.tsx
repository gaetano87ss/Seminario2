import { AuthLayout } from "@/components/auth/auth-layout";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

export const metadata = { title: "Nuova password" };

export default function UpdatePasswordPage() {
  return (
    <AuthLayout title="Imposta una nuova password" subtitle="Scegli una password personale sicura per il tuo account.">
      <UpdatePasswordForm />
    </AuthLayout>
  );
}
