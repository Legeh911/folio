// Port of the placeholder generator from the legacy app.js: book covers from the title,
// avatars from initials. Used whenever a Book has no coverKey or a User has no image.

const hue = (t: string) => [...t].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
const esc = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const svg = (x: string) => "data:image/svg+xml;utf8," + encodeURIComponent(x);

export function coverPlaceholder(title: string) {
  const h = hue(title);
  const lines: string[] = [];
  let cur = "";
  for (const w of esc(title).split(" ")) {
    if ((cur + " " + w).trim().length > 12) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  lines.push(cur);
  const text = lines
    .map(
      (l, i) =>
        `<text x="50" y="${70 + i * 18}" text-anchor="middle" font-family="Georgia,serif" font-size="14" font-weight="700" fill="#fff">${l}</text>`,
    )
    .join("");
  return svg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150"><rect width="100" height="150" fill="hsl(${h},45%,32%)"/><rect x="8" y="8" width="84" height="134" fill="none" stroke="#fff" stroke-opacity=".4"/>${text}</svg>`,
  );
}

export function avatarPlaceholder(name: string) {
  const h = hue(name);
  const ini = esc(
    name
      .split(" ")
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase(),
  );
  return svg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="hsl(${h},45%,40%)"/><text x="50" y="62" text-anchor="middle" font-family="Arial,sans-serif" font-size="38" font-weight="700" fill="#fff">${ini}</text></svg>`,
  );
}
