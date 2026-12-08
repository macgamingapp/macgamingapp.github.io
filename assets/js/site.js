/* MacGaming website: felt textures, paintings, the download consent gate, dialogs and reveals. */
(() => {
  "use strict";

  const MG = window.MG || {};
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(pointer: fine)");
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- felt: a seamless tile of fibers per color ----------
  function feltTile(base, light, dark, seed) {
    const s = 200;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const x = c.getContext("2d");
    x.fillStyle = base;
    x.fillRect(0, 0, s, s);
    const r = rng(seed);
    const wrap = (px, py, pad, fn) => {
      for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
        const X = px + ox, Y = py + oy;
        if (X < -pad || X > s + pad || Y < -pad || Y > s + pad) continue;
        fn(X, Y);
      }
    };
    for (let i = 0; i < 26; i++) {
      const px = r() * s, py = r() * s, rr = 12 + r() * 26, col = r() < 0.5 ? light : dark;
      wrap(px, py, rr, (X, Y) => {
        const g = x.createRadialGradient(X, Y, 0, X, Y, rr);
        g.addColorStop(0, `rgba(${col},0.1)`);
        g.addColorStop(1, `rgba(${col},0)`);
        x.fillStyle = g;
        x.fillRect(X - rr, Y - rr, rr * 2, rr * 2);
      });
    }
    x.lineCap = "round";
    for (let i = 0; i < 2300; i++) {
      const px = r() * s, py = r() * s, len = 2 + r() * 6, a = r() * Math.PI * 2, bend = (r() - 0.5) * 1.4;
      const col = r() < 0.55 ? light : dark, al = 0.08 + r() * 0.16, lw = 0.4 + r() * 0.7;
      wrap(px, py, len, (X, Y) => {
        x.strokeStyle = `rgba(${col},${al})`;
        x.lineWidth = lw;
        x.beginPath();
        x.moveTo(X, Y);
        x.quadraticCurveTo(X + Math.cos(a + bend) * len * 0.5, Y + Math.sin(a + bend) * len * 0.5, X + Math.cos(a) * len, Y + Math.sin(a) * len);
        x.stroke();
      });
    }
    return new Promise((res) => c.toBlob((b) => res(b ? URL.createObjectURL(b) : "")));
  }
  const FELTS = {
    lime: ["#B9E86A", "250,255,215", "60,100,25", 11],
    linen: ["#EFE6D3", "255,255,250", "140,120,90", 12],
    moss: ["#2B5638", "170,210,150", "8,28,14", 13],
    loam: ["#183020", "120,160,120", "0,10,5", 14],
  };
  Promise.all(Object.entries(FELTS).map(async ([name, [base, light, dark, seed]]) => {
    const url = await feltTile(base, light, dark, seed);
    if (url) document.documentElement.style.setProperty(`--tex-${name}`, `url("${url}")`);
  })).then(() => document.documentElement.classList.add("felt-ready"));

  // ---------- paintings and grass ----------
  if (window.MGPaint) {
    $$("canvas[data-painting]").forEach((c) => window.MGPaint.mount(c));
    $$("canvas[data-grass]").forEach((c) => window.MGPaint.grass(c));
  }

  // ---------- settings into the page ----------
  $$("[data-mg]").forEach((el) => { const v = MG[el.dataset.mg]; if (v) el.textContent = v; });
  $$("[data-mg-href]").forEach((el) => { const v = MG[el.dataset.mgHref]; if (v) el.href = v; });

  // ---------- navigation (small screens) ----------
  const toggle = $(".nav__toggle");
  if (toggle) {
    const nav = toggle.closest(".nav");
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("is-open")) { toggle.click(); toggle.focus(); }
    });
  }

  // ---------- reveals ----------
  const reveals = $$(".reveal");
  if ("IntersectionObserver" in window && !reduceMotion.matches) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-in"));
  }

  // ---------- magnetic felt buttons ----------
  function magnetic(el) {
    let x = 0, y = 0, vx = 0, vy = 0, tx = 0, ty = 0, raf = 0;
    const step = () => {
      vx = (vx + (tx - x) * 0.2) * 0.72;
      vy = (vy + (ty - y) * 0.2) * 0.72;
      x += vx; y += vy;
      el.style.setProperty("--mx", `${x.toFixed(2)}px`);
      el.style.setProperty("--my", `${y.toFixed(2)}px`);
      if (Math.abs(vx) + Math.abs(vy) + Math.abs(tx - x) + Math.abs(ty - y) > 0.05) raf = requestAnimationFrame(step);
      else raf = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      tx = Math.max(-8, Math.min(8, (e.clientX - (r.left + r.width / 2)) * 0.18));
      ty = Math.max(-6, Math.min(6, (e.clientY - (r.top + r.height / 2)) * 0.3));
      kick();
    });
    el.addEventListener("pointerleave", () => { tx = 0; ty = 0; kick(); });
  }
  if (finePointer.matches && !reduceMotion.matches) $$("[data-magnetic]").forEach(magnetic);

  // ---------- poppy petal burst ----------
  function petals(fromEl) {
    if (reduceMotion.matches) return;
    const r = fromEl.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const colors = ["#D9482B", "#E8734E", "#F07A55", "#B9E86A", "#F2EBDD", "#F2D35E"];
    const layer = fromEl.closest("dialog") || document.body;
    for (let i = 0; i < 26; i++) {
      const p = document.createElement("span");
      p.className = "petal";
      p.style.background = colors[i % colors.length];
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      layer.appendChild(p);
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      const d = 70 + Math.random() * 150;
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
      const rot = (Math.random() - 0.5) * 720;
      p.animate([
        { transform: "translate(-50%,-50%) rotate(0deg) scale(0.6)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rot / 2}deg) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx * 1.3}px), calc(-50% + ${dy + 140}px)) rotate(${rot}deg) scale(0.8)`, opacity: 0 },
      ], { duration: 1100 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => p.remove();
    }
  }

  // ---------- dialogs ----------
  const ICON_X = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  const ICON_DOWN = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const POPPY = '<svg class="poppy" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><g fill="#D9482B"><circle cx="12" cy="7.2" r="4.6"/><circle cx="16.6" cy="11" r="4.4"/><circle cx="7.4" cy="11" r="4.4"/><circle cx="12" cy="14.6" r="4.4"/></g><circle cx="12" cy="11" r="2.3" fill="#2A1A1A"/></svg>';

  function makeDialog(id, cls, html, labelledby) {
    const d = document.createElement("dialog");
    d.id = id;
    d.className = `sheet felt felt--linen ${cls}`;
    d.setAttribute("aria-labelledby", labelledby);
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
    $$("[data-close]", d).forEach((b) => b.addEventListener("click", () => d.close()));
    return d;
  }
  let lastTrigger = null;
  function openDialog(d, trigger) {
    lastTrigger = trigger || document.activeElement;
    d.showModal();
    document.documentElement.classList.add("has-dialog");
    d.addEventListener("close", () => {
      document.documentElement.classList.remove("has-dialog");
      if (lastTrigger && lastTrigger.focus) lastTrigger.focus();
    }, { once: true });
  }

  // ---------- download: license, privacy and security, read to the end ----------
  let consent = null;
  let termsNodes = null;
  const gate = { reached: false, loaded: false, observers: [] };

  function buildConsent() {
    const version = MG.version ? ` ${MG.version}` : "";
    consent = makeDialog("mg-consent", "sheet--consent", `
      <div class="sheet__inner consent" data-step="read">
        <header class="sheet__head">
          <div>
            <p class="eyebrow eyebrow--ink">Download MacGaming${version}</p>
            <h2 class="sheet__title" id="consent-title">Before you download</h2>
          </div>
          <button class="sheet__close" type="button" data-close aria-label="Close">${ICON_X}</button>
        </header>
        <p class="consent__help" id="consent-help">Read the license, the privacy notice and the security notes. The download unlocks when you reach the end.</p>
        <ol class="consent__docs" aria-label="Reading progress">
          <li data-doc="license"><span class="tick" aria-hidden="true"></span>License</li>
          <li data-doc="privacy"><span class="tick" aria-hidden="true"></span>Privacy</li>
          <li data-doc="security"><span class="tick" aria-hidden="true"></span>Security</li>
        </ol>
        <div class="consent__body">
          <div class="consent__scroll" tabindex="0" role="region" aria-label="License, privacy notice and security notes" data-scroll autofocus></div>
          <div class="consent__thread" aria-hidden="true"><span></span></div>
        </div>
        <footer class="consent__foot">
          <p class="consent__status" role="status" aria-live="polite" data-status></p>
          <div class="consent__actions">
            <button class="btn btn--quiet" type="button" data-retry hidden>Try again</button>
            <button class="btn felt felt--lime" type="button" data-agree disabled>${ICON_DOWN}<span>I agree, download</span></button>
          </div>
        </footer>
      </div>
      <div class="sheet__inner consent-done" data-step="done" hidden>
        <header class="sheet__head">
          <div>
            <p class="eyebrow eyebrow--ink">Thank you</p>
            <h2 class="sheet__title" tabindex="-1" data-done-title>Your download has started</h2>
          </div>
          <button class="sheet__close" type="button" data-close aria-label="Close">${ICON_X}</button>
        </header>
        <p>MacGaming isn't notarized by Apple yet, so setting it up takes a few extra steps:</p>
        <ol class="steps">
          <li>Open the file you downloaded and drag <strong>MacGaming</strong> into your Applications folder.</li>
          <li>Open MacGaming. macOS says it can't check the app for malicious software. Click <strong>Done</strong>.</li>
          <li>Open <strong>System Settings › Privacy &amp; Security</strong>, scroll down, click <strong>Open Anyway</strong> next to MacGaming, and confirm.</li>
          <li>Install the game engines once (about 3 GB). Open <strong>Terminal</strong>, paste this line and press Return:
            <span class="cmd"><code data-cmd>curl -fsSL https://macgamingapp.github.io/install-runtime.sh | bash</code><button class="btn btn--quiet cmd__copy" type="button" data-copy>Copy</button></span>
            Or double-click <strong>Install Game Engines.command</strong> in the disk image.</li>
        </ol>
        <p class="consent-done__again">Download didn't start? <a data-again href="#">Download again</a></p>
        <div class="consent-done__actions">
          <button class="btn felt felt--linen" type="button" data-donate>${POPPY}<span>Donate</span></button>
          <button class="btn btn--quiet" type="button" data-close>Close</button>
        </div>
      </div>`, "consent-title");
    consent.setAttribute("aria-describedby", "consent-help");
    const scroll = $("[data-scroll]", consent);
    const thread = $(".consent__thread span", consent);
    scroll.addEventListener("scroll", () => {
      const max = scroll.scrollHeight - scroll.clientHeight;
      thread.style.transform = `scaleY(${max > 0 ? Math.min(1, scroll.scrollTop / max) : 1})`;
    }, { passive: true });
    $("[data-agree]", consent).addEventListener("click", agree);
    $("[data-retry]", consent).addEventListener("click", () => loadTerms());
    $("[data-donate]", consent).addEventListener("click", (e) => { consent.close(); openDonate(e.currentTarget); });
    $("[data-copy]", consent).addEventListener("click", async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText($("[data-cmd]", consent).textContent); b.textContent = "Copied"; }
      catch { b.textContent = "Select and copy"; }
      setTimeout(() => { b.textContent = "Copy"; }, 2000);
    });
  }

  function setStatus(text, tone) {
    const s = $("[data-status]", consent);
    s.textContent = text;
    s.dataset.tone = tone || "";
  }

  function lock() {
    gate.reached = false;
    $("[data-agree]", consent).disabled = true;
  }

  async function loadTerms() {
    lock();
    gate.loaded = false;
    $("[data-retry]", consent).hidden = true;
    const scroll = $("[data-scroll]", consent);
    if (!termsNodes) {
      scroll.innerHTML = '<p class="consent__loading">Loading the terms…</p>';
      setStatus("Loading the license, privacy notice and security notes…");
      try {
        const res = await fetch("legal.html", { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const doc = new DOMParser().parseFromString(await res.text(), "text/html");
        const parts = ["license", "privacy", "security"].map((id) => doc.getElementById(id));
        if (parts.some((p) => !p || p.textContent.trim().length < 200)) throw new Error("terms incomplete");
        termsNodes = parts.map((p) => document.importNode(p, true));
      } catch (err) {
        scroll.innerHTML = '<p class="consent__loading">The terms didn\'t load.</p>';
        setStatus("The terms didn't load, so the download stays locked. Check your connection and try again.", "error");
        $("[data-retry]", consent).hidden = false;
        return;
      }
    }
    scroll.innerHTML = "";
    termsNodes.forEach((n) => {
      n.querySelectorAll("a[href]").forEach((a) => {
        const href = a.getAttribute("href");
        if (href.startsWith("#")) a.replaceWith(document.createTextNode(a.textContent));
        else { a.target = "_blank"; a.rel = "noopener"; }
      });
      n.removeAttribute("id");
      scroll.appendChild(n);
    });
    const end = document.createElement("p");
    end.className = "consent__end";
    end.textContent = "End of the license, privacy notice and security notes.";
    scroll.appendChild(end);
    scroll.scrollTop = 0;
    gate.loaded = true;
    watchReading(scroll, end);
    setStatus("Scroll to the end to unlock the download.");
  }

  function watchReading(scroll, end) {
    gate.observers.forEach((o) => o.disconnect());
    gate.observers = [];
    if (gate.untick) gate.untick();
    $$(".consent__docs li", consent).forEach((li) => li.classList.remove("is-read"));
    // A document counts as read once its last line has come into view (or been scrolled past).
    const marks = $$(":scope > [data-doc]", scroll).map((d) => {
      let mark = $(":scope > .doc-end", d);
      if (!mark) { mark = document.createElement("span"); mark.className = "doc-end"; d.appendChild(mark); }
      return [d.dataset.doc, mark];
    });
    const tick = () => {
      const bottom = scroll.getBoundingClientRect().bottom;
      marks.forEach(([doc, mark]) => {
        if (mark.getBoundingClientRect().top > bottom) return;
        const li = $(`.consent__docs li[data-doc="${doc}"]`, consent);
        if (li) li.classList.add("is-read");
      });
    };
    scroll.addEventListener("scroll", tick, { passive: true });
    gate.untick = () => scroll.removeEventListener("scroll", tick);
    const endObs = new IntersectionObserver((entries) => {
      if (!gate.loaded || !entries.some((en) => en.isIntersecting)) return;
      gate.reached = true;
      $("[data-agree]", consent).disabled = false;
      $$(".consent__docs li", consent).forEach((li) => li.classList.add("is-read"));
      setStatus("You've reached the end. The download is unlocked.", "ok");
      endObs.disconnect();
    }, { root: scroll, threshold: 0.9 });
    endObs.observe(end);
    gate.observers.push(endObs);
  }

  function agree(e) {
    if (!gate.loaded || !gate.reached) return;
    const url = (MG.downloadUrl || "").trim();
    if (!url) {
      setStatus("The download file isn't online yet. Check Releases & News, or follow " + (MG.threadsHandle || "Chavacano Dev") + " on Threads.", "error");
      return;
    }
    petals(e.currentTarget);
    const a = document.createElement("a");
    a.href = url;
    a.download = "";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    $("[data-again]", consent).href = url;
    $('[data-step="read"]', consent).hidden = true;
    $('[data-step="done"]', consent).hidden = false;
    $("[data-done-title]", consent).focus();
  }

  function openDownload(trigger) {
    if (!consent) buildConsent();
    $('[data-step="read"]', consent).hidden = false;
    $('[data-step="done"]', consent).hidden = true;
    openDialog(consent, trigger);
    loadTerms();
  }

  // ---------- donate ----------
  let donate = null;
  function openDonate(trigger) {
    if (!donate) {
      const url = (MG.donateUrl || "").trim();
      const body = url
        ? `<p>MacGaming is made by one developer. If it saves you a Windows PC, or just a weekend, a donation helps keep it going.</p>
           ${MG.donateQr ? `<figure class="donate__qr"><img src="${MG.donateQr}" width="280" height="280" alt="QR code for donating to Chavacano Dev${MG.donateVia ? ` with ${MG.donateVia}` : ""}"><figcaption>Scan with your phone's camera${MG.donateVia ? ` to donate with ${MG.donateVia}` : ""}, or use the button on this Mac.</figcaption></figure>` : ""}
           <div class="donate__actions"><a class="btn felt felt--lime" href="${url}" target="_blank" rel="noopener">${POPPY}<span>Donate${MG.donateVia ? ` with ${MG.donateVia}` : ""}</span></a>
           <button class="btn btn--quiet" type="button" data-close>Not now</button></div>`
        : `<p>MacGaming is made by one developer. Thank you for wanting to help.</p>
           <p>The donation page isn't set up yet. Follow <strong>${MG.threadsHandle || "@Chavacano_Dev"}</strong> on Threads to hear when it is.</p>
           <div class="donate__actions"><a class="btn felt felt--lime" href="${MG.threadsUrl || "#"}" target="_blank" rel="noopener"><span>Open Threads</span></a>
           <button class="btn btn--quiet" type="button" data-close>Close</button></div>`;
      donate = makeDialog("mg-donate", "sheet--small", `
        <div class="sheet__inner">
          <header class="sheet__head">
            <div><p class="eyebrow eyebrow--ink">Donate</p><h2 class="sheet__title" id="donate-title">Support MacGaming</h2></div>
            <button class="sheet__close" type="button" data-close aria-label="Close">${ICON_X}</button>
          </header>
          ${body}
        </div>`, "donate-title");
      $$("[data-close]", donate).forEach((b) => b.addEventListener("click", () => donate.close()));
    }
    openDialog(donate, trigger);
  }

  document.addEventListener("click", (e) => {
    const dl = e.target.closest("[data-download]");
    if (dl && !dl.closest("dialog")) { e.preventDefault(); openDownload(dl); return; }
    const dn = e.target.closest("[data-donate]");
    if (dn && !dn.closest("dialog")) { e.preventDefault(); openDonate(dn); }
  });

  // ---------- gallery lightbox ----------
  const shots = $$("[data-shot]");
  if (shots.length) {
    let lb = null, index = 0;
    const show = (i) => {
      index = (i + shots.length) % shots.length;
      const b = shots[index];
      const img = $("img", lb);
      img.src = b.dataset.shot;
      img.alt = $("img", b).alt;
      $("figcaption", lb).textContent = b.dataset.caption || "";
      $("[data-count]", lb).textContent = `${index + 1} of ${shots.length}`;
    };
    const build = () => {
      lb = makeDialog("mg-lightbox", "sheet--lightbox", `
        <div class="sheet__inner lightbox">
          <header class="sheet__head">
            <p class="eyebrow eyebrow--ink" data-count></p>
            <h2 class="visually-hidden" id="lightbox-title">Screenshot</h2>
            <button class="sheet__close" type="button" data-close aria-label="Close">${ICON_X}</button>
          </header>
          <figure class="lightbox__figure"><img alt=""><figcaption></figcaption></figure>
          <div class="lightbox__nav">
            <button class="btn btn--quiet" type="button" data-prev>Previous</button>
            <button class="btn btn--quiet" type="button" data-next>Next</button>
          </div>
        </div>`, "lightbox-title");
      $("[data-prev]", lb).addEventListener("click", () => show(index - 1));
      $("[data-next]", lb).addEventListener("click", () => show(index + 1));
      lb.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") show(index + 1);
        if (e.key === "ArrowLeft") show(index - 1);
      });
    };
    shots.forEach((b, i) => b.addEventListener("click", () => {
      if (!lb) build();
      show(i);
      openDialog(lb, b);
    }));
  }

  // ---------- video: felt play button, native controls after ----------
  $$("[data-video]").forEach((wrap) => {
    const video = $("video", wrap);
    const play = $("[data-play]", wrap);
    if (!video || !play) return;
    video.removeAttribute("controls");
    play.hidden = false;
    play.addEventListener("click", () => {
      video.controls = true;
      play.hidden = true;
      video.play().catch(() => {});
      video.focus();
    });
  });
})();
