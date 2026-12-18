// React renders plain text. Never interpolate these values into HTML or executable URLs.
export function csvCell(value: unknown): string {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ');
  // Some spreadsheet programs ignore leading spaces and Unicode formatting marks.
  const safe = /^[\s\p{Cf}]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/u.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function safeJoinCode(value: string | null): string | null {
  const code = value?.trim().toUpperCase();
  return code && /^[A-Z0-9_-]{3,64}$/.test(code) ? code : null;
}

export function clearLegacyData() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key === 'hostel_user' || key === 'hostel_complaints' ||
          key === 'pending_join_code' || key.startsWith('hostel_complaints_')) {
        localStorage.removeItem(key);
      }
    }
  } catch { /* Storage can be disabled by the browser. */ }
}

async function sha256(text: string) {
  const bytes = new TextEncoder().encode(text);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

// Persist only a UID-bound proof, never the reusable code or its shared digest.
export async function masterCodeProof(code: string, uid: string) {
  const digest = await sha256(code.trim().toUpperCase());
  const key = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
  return sha256(key + ':' + uid);
}
