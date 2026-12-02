import { createFileRoute, redirect } from "@tanstack/react-router";
import { LoginPage } from "@/components/vg/Login";
import { getSessionUser } from "@/lib/auth";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in | Vanguard Workplace Solutions" }] }),
  beforeLoad: async () => {
    if (await getSessionUser()) throw redirect({ to: "/scorecard" });
  },
  component: LoginPage,
});
