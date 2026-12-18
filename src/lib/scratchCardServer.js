// Server-only: the dashboard's signup settings (Scratch Card Studio), fetched
// while the page renders and handed to <AutoAuthPopup initialConfig>, so the
// signup popup never depends on the visitor's browser reaching the backend in
// time. Cached by Next for 60s (a Studio save shows within a minute; the
// browser also refreshes it on load). Returns null on any failure, in which
// case the browser's own fetch / stored copy take over.

const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8080").replace(/\/$/, "");

export async function getSignupScratchConfig() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/settings/signup-scratch-card`, {
      next: { revalidate: 60, tags: ["signup-scratch-card"] },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && Array.isArray(data.themes) ? data : null;
  } catch {
    return null;
  }
}
