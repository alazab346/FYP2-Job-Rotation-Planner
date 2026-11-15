// Base URL comes from VITE_API_URL in the root .env (TECH_STACK.md section 11).
// It already includes the /api prefix, e.g. http://localhost:4000/api
const API_BASE_URL: string =
  import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export interface HealthResponse {
  status: string;
  message: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`);

  if (!response.ok) {
    throw new Error("Backend API request failed");
  }

  return response.json() as Promise<HealthResponse>;
}
