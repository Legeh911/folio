import "server-only";

/**
 * Transactional email. Uses Resend's HTTP API when RESEND_API_KEY is set; otherwise logs to the console (development).
 * Never throws: email is best-effort and must not break the action that triggered it.
 */
export async function sendEmail(msg: { to: string; subject: string; text: string; html?: string }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Folio <no-reply@folio.local>";
  if (!key) {
    console.info(`[email:dev] to=${msg.to} subject="${msg.subject}"\n${msg.text}`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: msg.to, subject: msg.subject, text: msg.text, html: msg.html }),
    });
    if (!res.ok) console.error("[email] send failed", res.status, await res.text().catch(() => ""));
  } catch (e) {
    console.error("[email] send failed", e);
  }
}

export const appUrl = (path = "") => `${(process.env.APP_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "")}${path}`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Minimal branded layout shared by all emails. */
export function emailHtml(title: string, body: string, cta?: { label: string; href: string }) {
  return `<!doctype html><html><body style="margin:0;background:#F8F9FB;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#191C1E">
<div style="max-width:520px;margin:32px auto;background:#fff;border-radius:12px;padding:28px">
<p style="font:600 20px Georgia,serif;margin:0 0 16px">Folio</p>
<h1 style="font:600 18px Georgia,serif;margin:0 0 12px">${esc(title)}</h1>
<p style="font-size:14px;line-height:20px;color:#444653;margin:0 0 20px">${esc(body)}</p>
${cta ? `<a href="${esc(cta.href)}" style="display:inline-block;background:#00288E;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px">${esc(cta.label)}</a>` : ""}
<p style="font-size:12px;color:#757684;margin:24px 0 0">You can change which emails you get in Settings → Notifications.</p>
</div></body></html>`;
}
