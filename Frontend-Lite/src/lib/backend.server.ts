// Server-only: talks to the FastAPI backend that owns the workbook data. Never import from client code.
const BASE = (process.env.BACKEND_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export class BackendUnavailableError extends Error {}

export async function backendFetch(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(`${BASE}${path}`, init);
  } catch {
    throw new BackendUnavailableError("The sales data service is unavailable. Start the FastAPI backend (from Backend-Lite: python -m uvicorn main:app --port 8000).");
  }
}
