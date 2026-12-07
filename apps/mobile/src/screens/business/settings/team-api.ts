import { API_URL, ApiError, authHeaders } from "@/sync";
import { shown, type Person, type TeamPerson } from "./team";

/** One call to the team API; resolves to the team as it is after the change. */
export async function teamCall(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", payload?: unknown): Promise<Person[]> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: "omit",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
  } catch {
    throw new ApiError(0, "No internet connection. Check it and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as { people?: TeamPerson[]; error?: string };
  if (!response.ok) throw new ApiError(response.status, data.error ?? "That didn't save. Try again.");
  return (data.people ?? []).map(shown);
}
