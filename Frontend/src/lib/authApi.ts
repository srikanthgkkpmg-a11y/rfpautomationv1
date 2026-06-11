const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000/api";

function normalizeApiBaseUrl(rawUrl: string | undefined): string {
  const baseUrl = (rawUrl || DEFAULT_API_BASE_URL).trim();

  try {
    const parsedUrl = new URL(baseUrl);
    const normalizedPath = parsedUrl.pathname.replace(/\/+$/, "");
    parsedUrl.pathname = normalizedPath === "" || normalizedPath === "/" ? "/api" : normalizedPath;
    return parsedUrl.toString().replace(/\/+$/, "");
  } catch {
    const normalizedUrl = baseUrl.replace(/\/+$/, "");
    return normalizedUrl === "" || normalizedUrl.endsWith("/api") ? normalizedUrl || DEFAULT_API_BASE_URL : `${normalizedUrl}/api`;
  }
}

const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

export interface TokenResponse {
  access_token: string;
  token_type: string;
  email: string;
  user_id: string;
  main_session_id: string;
}

export async function register(email: string, password: string): Promise<TokenResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "Registration failed");
    }

    return response.json();
  } catch (err) {
    console.error("Registration error:", err);
    throw new Error(err instanceof Error ? `Network error calling ${API_BASE_URL}: ${err.message}` : "Connection to server failed");
  }
}

export async function login(email: string, password: string): Promise<TokenResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || "Login failed");
    }

    return response.json();
  } catch (err) {
    console.error("Login error:", err);
    throw new Error(err instanceof Error ? `Network error calling ${API_BASE_URL}: ${err.message}` : "Connection to server failed");
  }
}

export async function getCurrentUser(token: string): Promise<{ email: string; user_id: string; main_session_id?: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!response.ok) {
    throw new Error("Failed to get current user");
  }

  return response.json();
}

export async function logout(token: string): Promise<void> {
  await fetch(`${API_BASE_URL}/auth/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  });
}

export async function getRegisteredUsers(): Promise<{ users: Array<{ email: string; created_at: string }>; count: number }> {
  const response = await fetch(`${API_BASE_URL}/auth/users`);
  if (!response.ok) {
    throw new Error("Failed to fetch users list");
  }
  return response.json();
}

export function getStoredToken(): string | null {
  return localStorage.getItem("auth_token");
}

export function setStoredToken(token: string): void {
  localStorage.setItem("auth_token", token);
}

export function removeStoredToken(): void {
  localStorage.removeItem("auth_token");
}