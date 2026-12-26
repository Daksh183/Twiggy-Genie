// The owner must confirm Free tier in AI Studio. A key alone cannot reveal billing status.
export function enabledKey() {
  if (process.env.GEMINI_FREE_PROJECT_CONFIRMED !== "true") return;
  return process.env.GEMINI_API_KEY?.trim() || undefined;
}
export function modelName() {
  return process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
}
let resumeAt = 0;
export async function requestIntent(key: string, payload: unknown) {
  if (Date.now() < resumeAt) throw Error("Parser cooling down");
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(modelName()) +
      ":generateContent",
    {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify(payload),
    },
  );
  if (response.status === 429) {
    const delay = Number(response.headers.get("retry-after"));
    resumeAt = Date.now() + 1000 * Math.max(60, Math.min(3600, delay || 60));
  }
  if (!response.ok) throw Error("Intent service unavailable");
  return response.json();
}
