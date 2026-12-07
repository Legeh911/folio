/* Folio client (static, no backend). State lives in localStorage. */
(() => {
  const st = document.createElement('style'); st.textContent = '[hidden]{display:none!important}'; document.head.appendChild(st);
  const isLanding = !location.pathname.includes('/app/');
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem('folio:' + k)) ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem('folio:' + k, JSON.stringify(v)); } catch {} };
  const txt = el => el.textContent.replace(/\s+/g, ' ').trim();
  const toast = msg => {
    const t = document.createElement('div'); t.textContent = msg; t.setAttribute('role', 'status');
    t.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);padding:10px 18px;border-radius:8px;color:#fff;font:600 14px 'Plus Jakarta Sans',sans-serif;z-index:99;background:#1F6E4A";
    document.body.appendChild(t); setTimeout(() => t.remove(), 2400);
  };


  // Images: the original exports pointed at expired remote URLs, so every <img> gets a local placeholder
  // (book covers from the title, avatars from initials). Drop real files in assets/img/ and set src to use them.
  const hue = t => [...t].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const svg = x => 'data:image/svg+xml;utf8,' + encodeURIComponent(x);
  const placeholder = img => {
    const alt = (img.alt || 'Folio').replace(/\s*(book )?cover$/i, '').trim(), h = hue(alt);
    if (/cover/i.test(img.alt) || img.className.match(/\bh-(16|24|28)\b/) && !/rounded-full/.test(img.className)) {
      const words = esc(alt).split(' '), lines = []; let cur = '';
      words.forEach(w => { if ((cur + ' ' + w).trim().length > 12) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }); lines.push(cur);
      const t = lines.map((l, i) => `<text x="50" y="${70 + i * 18}" text-anchor="middle" font-family="Georgia,serif" font-size="14" font-weight="700" fill="#fff">${l}</text>`).join('');
      return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150"><rect width="100" height="150" fill="hsl(${h},45%,32%)"/><rect x="8" y="8" width="84" height="134" fill="none" stroke="#fff" stroke-opacity=".4"/>${t}</svg>`);
    }
    const ini = esc(alt.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase());
    return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="hsl(${h},45%,40%)"/><text x="50" y="62" text-anchor="middle" font-family="Arial,sans-serif" font-size="38" font-weight="700" fill="#fff">${ini}</text></svg>`);
  };
  const fix = () => document.querySelectorAll('img').forEach(i => { if (!i.dataset.ph) { i.dataset.ph = 1; i.src = placeholder(i); } });
  fix(); new MutationObserver(fix).observe(document.body || document.documentElement, { childList: true, subtree: true });

  if (isLanding) {
    const enter = name => { if (name) set('name', name); location.href = 'app/home.html'; };
    const v = id => (document.getElementById(id)?.value || '').trim();
    document.querySelector('#form-signup button')?.addEventListener('click', e => { e.preventDefault(); enter(v('signup-name')); });
    document.querySelector('#form-signin button')?.addEventListener('click', e => { e.preventDefault(); enter(); });
    document.querySelectorAll('#form-signup,#form-signin').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); enter(v('signup-name')); }));
    return;
  }

  document.querySelectorAll('a,button').forEach(el => {
    if (/^(sign out|log out)$/i.test(txt(el))) el.addEventListener('click', e => { e.preventDefault(); location.href = '../index.html'; });
  });

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const label = txt(b).toLowerCase();
    if (/(^|\s)create room$/.test(label)) { location.href = 'create-room.html'; return; }
    if (/^join( room)?$/.test(label)) { b.textContent = 'Joined'; b.disabled = true; toast('You joined the room'); }
    else if (/add to (my )?library/.test(label)) { b.textContent = 'In your library'; b.disabled = true; toast('Added to your library'); }
  });

  if (location.pathname.endsWith('create-room.html')) {
    document.querySelector('form button')?.addEventListener('click', () => {
      const name = document.getElementById('room-name')?.value.trim();
      toast(name ? `Room “${name}” created` : 'Room created');
      setTimeout(() => (location.href = 'room.html'), 700);
    });
  }
})();
