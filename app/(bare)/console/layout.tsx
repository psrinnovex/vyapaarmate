import { RequireSignIn } from "@/features/sync/account";

/** Full-screen console boards (kitchen, waiting room) are for the business's own people. */
export default function BareConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireSignIn area="business" signIn="/console/sign-in">
      {children}
    </RequireSignIn>
  );
}
