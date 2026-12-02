import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getRequestProtocol, setCookie } from "@tanstack/react-start/server";
import type { SessionUser } from "./auth.server";

export type { SessionUser };

export const getSessionUser = createServerFn({ method: "GET" }).handler(async (): Promise<SessionUser | null> => {
  const { readSessionUser } = await import("./auth.server");
  return readSessionUser();
});

export const login = createServerFn({ method: "POST" })
  .inputValidator((data: { userId: string; password: string }) => data)
  .handler(async ({ data }): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string }> => {
    const { SESSION_COOKIE, createSessionToken } = await import("./auth.server");
    const { BackendUnavailableError, backendFetch } = await import("./backend.server");
    let res: Response;
    try {
      res = await backendFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: String(data.userId ?? ""), password: String(data.password ?? "") }),
      });
    } catch (e) {
      return { ok: false, error: e instanceof BackendUnavailableError ? e.message : "Sign-in failed. Please try again." };
    }
    if (res.status === 401) return { ok: false, error: "Invalid user ID or password." };
    if (!res.ok) return { ok: false, error: "The sales data service returned an error. Please try again." };
    const user = (await res.json()) as SessionUser;
    setCookie(SESSION_COOKIE, await createSessionToken(user), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: getRequestProtocol() === "https",
    });
    return { ok: true, user };
  });

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  const { SESSION_COOKIE } = await import("./auth.server");
  deleteCookie(SESSION_COOKIE, { path: "/" });
  return { ok: true as const };
});
