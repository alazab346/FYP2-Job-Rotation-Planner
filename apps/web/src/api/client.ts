// Base URL comes from VITE_API_URL (see .env.example); TECH_STACK.md section 11.
const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export async function fetchHealth(): Promise<{ status: string; message: string }> {
  const response = await fetch(`${API_URL}/health`);
  if (!response.ok) throw new Error("API unavailable");
  return response.json();
}
