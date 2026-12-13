(() => {
  "use strict";

  const DATEN = window.KARTEIKARTEN;
  const KARTEN = DATEN.karten;
  const NACH_ID = new Map(KARTEN.map(k => [k.id, k]));
  const SPEICHER = "lernkartei-v1";

  const STATUS = {
    gewusst: { name: "Gewusst", farbe: "var(--gewusst)" },
    unsicher: { name: "Unsicher", farbe: "var(--unsicher)" },
    nicht: { name: "Nicht gewusst", farbe: "var(--nicht)" },
    offen: { name: "Offen", farbe: "var(--offen)" },
  };

  // ---------- Zustand ----------
  const gespeichert = laden();
  const store = {
    status: gespeichert.status || {},      // id -> "gewusst" | "unsicher" | "nicht"
    verlauf: gespeichert.verlauf || [],    // Schritte zum Rückgängigmachen
    filter: {
      tag: new Set(gespeichert.filter?.tag || []),
      niveau: new Set(gespeichert.filter?.niveau || []),
      status: new Set(gespeichert.filter?.status || []),
      autor: new Set(gespeichert.filter?.autor || []),
    },
    notizen: gespeichert.notizen || {},     // fall-id -> eigene Antwort
    ansicht: gespeichert.ansicht || "lernen",
  };
  let stapel = [];      // ids der aktuellen Auswahl (feste Reihenfolge bis Filter geändert)
  let idx = gespeichert.idx || 0;
  let aufgedeckt = false;
  let listeAlleAuf = false;

  function laden() {
    try { return JSON.parse(localStorage.getItem(SPEICHER)) || {}; }
    catch { return {}; }
  }
  function speichern() {
    localStorage.setItem(SPEICHER, JSON.stringify({
      status: store.status,
      verlauf: store.verlauf.slice(-300),
      filter: {
        tag: [...store.filter.tag],
        niveau: [...store.filter.niveau],
        status: [...store.filter.status],
        autor: [...store.filter.autor],
      },
      notizen: store.notizen,
      ansicht: store.ansicht,
      idx,
    }));
  }

  const statusVon = id => store.status[id] || "offen";

  // ---------- Markdown ----------
  function esc(s) {
    return s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function inline(s) {
    return esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^\w*])\*(?!\s)(.+?)\*(?!\w)/g, "$1<em>$2</em>")
      .replace(/(^|[\s(„"])_(?!\s)(.+?)_(?=$|[\s.,;:!?)“"])/g, '$1<em class="hinweis">$2</em>');
  }
  function md(text) {
    const out = [];
    let liste = false;
    for (const zeile of text.split("\n")) {
      const m = zeile.match(/^\s*-\s+(.*)$/);
      if (m) {
        if (!liste) { out.push("<ul>"); liste = true; }
        out.push(`<li>${inline(m[1])}</li>`);
      } else {
        if (liste) { out.push("</ul>"); liste = false; }
        if (zeile.trim()) out.push(`<p>${inline(zeile)}</p>`);
      }
    }
    if (liste) out.push("</ul>");
    return out.join("");
  }
  function antwortHtml(k) {
    let h = md(k.antwort);
    if (k.grenze) h += `<div class="zusatz"><b class="titel">Grenze</b>${md(k.grenze)}</div>`;
    if (k.kritik) h += `<div class="zusatz"><b class="titel">Kritik</b>${md(k.kritik)}</div>`;
    return h;
  }

  // ---------- Filter ----------
  const $ = id => document.getElementById(id);
  const heute = new Date().toISOString().slice(0, 10);

  function passt(k, ohneStatus = false) {
    const f = store.filter;
    if (f.tag.size && !f.tag.has(String(k.tag))) return false;
    if (f.niveau.size && !f.niveau.has(String(k.niveau))) return false;
    if (!ohneStatus && f.status.size && !f.status.has(statusVon(k.id))) return false;
    return true;
  }

  function stapelNeu(behalteIdx = false) {
    stapel = KARTEN.filter(k => passt(k)).map(k => k.id);
    if (!behalteIdx) idx = 0;
    idx = Math.min(Math.max(idx, 0), Math.max(stapel.length - 1, 0));
    aufgedeckt = false;
  }

  function chipGruppe(el, schluessel, optionen) {
    el.innerHTML = "";
    const set = store.filter[schluessel];
    const alle = document.createElement("button");
    alle.className = "chip" + (set.size === 0 ? " an" : "");
    alle.textContent = "Alle";
    alle.onclick = () => { set.clear(); filterGeaendert(); };
    el.appendChild(alle);
    for (const o of optionen) {
      const b = document.createElement("button");
      b.className = "chip" + (set.has(o.wert) ? " an" : "") + (o.heute ? " heute" : "");
      b.title = o.titel || "";
      b.innerHTML = (o.farbe ? `<span class="dot" style="background:${o.farbe}"></span>` : "") + esc(o.text);
      b.onclick = () => {
        set.has(o.wert) ? set.delete(o.wert) : set.add(o.wert);
        if (set.size === optionen.length) set.clear();
        filterGeaendert();
      };
      el.appendChild(b);
    }
  }

  function filterInfo() {
    const f = store.filter;
    const teil = (set, alle, fmt) => set.size ? [...set].sort().map(fmt).join(", ") : alle;
    if (store.ansicht === "faelle") {
      $("filter-info").textContent = ["Tag " + teil(f.tag, "alle", x => x),
        teil(f.autor, "alle Autoren", x => x)].join(" · ");
      return;
    }
    $("filter-info").textContent = [
      "Tag " + teil(f.tag, "alle", x => x),
      "Niveau " + teil(f.niveau, "alle", x => x),
      teil(f.status, "alle Status", x => STATUS[x].name),
    ].join(" · ");
  }

  function filterRendern() {
    filterInfo();
    chipGruppe($("f-tag"), "tag", DATEN.tage.map(t => ({
      wert: String(t.tag),
      text: `${t.tag}`,
      titel: `Tag ${t.tag}: ${t.titel} (${new Date(t.datum).toLocaleDateString("de-AT")})`,
      heute: t.datum === heute,
    })));
    chipGruppe($("f-autor"), "autor", AUTOREN.map(a => ({ wert: a, text: a })));
    chipGruppe($("f-niveau"), "niveau", Object.entries(DATEN.niveaus).map(([n, txt]) => ({
      wert: n, text: n, titel: txt,
    })));
    chipGruppe($("f-status"), "status", ["gewusst", "unsicher", "nicht", "offen"].map(s => ({
      wert: s, text: STATUS[s].name, farbe: STATUS[s].farbe,
    })));
  }

  function filterGeaendert() {
    stapelNeu();
    faelleNeu = true;
    filterRendern();
    alles();
  }

  // ---------- Statistik ----------
  function statistikRendern() {
    const basis = KARTEN.filter(k => passt(k, true));
    const n = { gewusst: 0, unsicher: 0, nicht: 0, offen: 0 };
    basis.forEach(k => n[statusVon(k.id)]++);
    const gesamt = basis.length || 1;
    $("balken").innerHTML = ["gewusst", "unsicher", "nicht"].map(s =>
      `<span style="width:${(n[s] / gesamt) * 100}%;background:${STATUS[s].farbe}"></span>`).join("");
    $("zahlen").innerHTML =
      `<span><b>${basis.length}</b> Karten<span class="lbl"> (Tag/Niveau)</span></span>` +
      ["gewusst", "unsicher", "nicht", "offen"].map(s =>
        `<span title="${STATUS[s].name}"><span class="dot" style="background:${STATUS[s].farbe}"></span><span class="lbl">${STATUS[s].name}: </span><b>${n[s]}</b></span>`).join("");
  }

  // ---------- Lernansicht ----------
  function metaHtml(k) {
    const tag = DATEN.tage.find(t => t.tag === k.tag);
    const s = statusVon(k.id);
    return `<span>Tag ${k.tag}${tag ? " · " + esc(tag.titel) : ""}</span>` +
      `<span>Niveau ${k.niveau}</span>` +
      (s !== "offen" ? `<span class="badge ${s}">${STATUS[s].name}</span>` : "");
  }

  function karteRendern() {
    const leer = stapel.length === 0;
    $("karte").hidden = leer;
    $("leer").hidden = !leer;
    $("unten").hidden = leer;
    $("zurueck").disabled = leer || idx === 0;
    $("weiter").disabled = leer || idx >= stapel.length - 1;
    $("position").textContent = leer ? "0 / 0" : `${idx + 1} / ${stapel.length}`;
    untenHoehe();
    if (leer) return;

    const k = NACH_ID.get(stapel[idx]);
    const s = statusVon(k.id);
    $("karte").className = "karte s-" + s;
    $("meta").innerHTML = metaHtml(k);
    $("frage").innerHTML = inline(k.frage);
    $("antwort").innerHTML = antwortHtml(k);
    $("antwort").hidden = !aufgedeckt;
    $("aufdecken").hidden = aufgedeckt;
    $("bewerten").hidden = !aufgedeckt;
    $("tipp").hidden = aufgedeckt;
    document.querySelectorAll("#bewerten button").forEach(b =>
      b.classList.toggle("gesetzt", b.dataset.status === s));
  }

  function gehe(delta) {
    const neu = idx + delta;
    if (neu < 0 || neu >= stapel.length) return;
    idx = neu;
    aufgedeckt = false;
    speichern();
    karteRendern();
    zurKarte(delta > 0 ? "weg-rechts" : "weg-links");
  }

  // Neue Karte: kurz einblenden und, falls weggescrollt, nach oben holen
  function zurKarte(klasse) {
    const k = $("karte");
    if (klasse) {
      k.classList.add(klasse);
      requestAnimationFrame(() => requestAnimationFrame(() => k.classList.remove(klasse)));
    }
    const oben = k.getBoundingClientRect().top;
    if (oben < 0 || oben > window.innerHeight * 0.5) {
      window.scrollTo({ top: window.scrollY + oben - 12, behavior: "smooth" });
    }
  }

  // Höhe der festen Daumenleiste unten, damit nichts verdeckt wird
  function untenHoehe() {
    const u = $("unten");
    const fest = store.ansicht === "lernen" && !u.hidden && getComputedStyle(u).position === "fixed";
    document.documentElement.style.setProperty("--unten-h", fest ? u.offsetHeight + "px" : "0px");
  }

  // ---------- Bewerten / Rückgängig / Zurücksetzen ----------
  function setzeStatus(id, neu) {
    if (neu === "offen") delete store.status[id];
    else store.status[id] = neu;
  }

  function bewerten(id, neu, ausLernansicht) {
    const vorher = statusVon(id);
    if (vorher === neu && ausLernansicht) { gehe(1); return; }
    store.verlauf.push({ art: "bewertung", id, vorher, idx });
    setzeStatus(id, neu);
    let weiter = false;
    if (ausLernansicht) {
      if (idx < stapel.length - 1) { idx++; aufgedeckt = false; weiter = true; }
      else toast("Ende des Stapels erreicht – mischen oder Filter ändern.");
    }
    speichern();
    alles();
    if (weiter) zurKarte("weg-rechts");
  }

  function rueckgaengig() {
    const schritt = store.verlauf.pop();
    if (!schritt) { toast("Nichts zum Rückgängigmachen."); return; }
    if (schritt.art === "bewertung") {
      setzeStatus(schritt.id, schritt.vorher);
      let pos = stapel.indexOf(schritt.id);
      if (pos === -1) {           // Karte liegt nicht (mehr) im Stapel → wieder einfügen
        pos = Math.min(schritt.idx ?? idx, stapel.length);
        stapel.splice(pos, 0, schritt.id);
      }
      idx = pos;
      aufgedeckt = true;
      const k = NACH_ID.get(schritt.id);
      toast(`Rückgängig: „${k.frage}“ ist wieder ${STATUS[schritt.vorher].name.toLowerCase()}.`);
    } else if (schritt.art === "reset") {
      for (const [id, s] of Object.entries(schritt.vorher)) setzeStatus(id, s);
      stapelNeu();
      toast(`Zurücksetzen von ${Object.keys(schritt.vorher).length} Karten rückgängig gemacht.`);
    }
    speichern();
    alles();
  }

  function zuruecksetzen(nurGefiltert) {
    const ziel = KARTEN.filter(k => (nurGefiltert ? passt(k, true) : true) && store.status[k.id]);
    if (!ziel.length) { toast("Kein Fortschritt zum Zurücksetzen."); return; }
    const text = nurGefiltert
      ? `Bewertung von ${ziel.length} Karten (aktueller Tag-/Niveau-Filter) zurücksetzen?`
      : `Gesamten Fortschritt (${ziel.length} bewertete Karten) zurücksetzen?`;
    if (!confirm(text)) return;
    const vorher = {};
    ziel.forEach(k => { vorher[k.id] = store.status[k.id]; delete store.status[k.id]; });
    store.verlauf.push({ art: "reset", vorher });
    stapelNeu();
    speichern();
    alles();
    toast(`${ziel.length} Karten zurückgesetzt.`, true);
  }

  let toastTimer;
  function toast(text, mitUndo = false) {
    const t = $("toast");
    t.innerHTML = `<span>${esc(text)}</span>` + (mitUndo ? `<button id="toast-undo">Rückgängig</button>` : "");
    t.hidden = false;
    if (mitUndo) $("toast-undo").onclick = () => { t.hidden = true; rueckgaengig(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, mitUndo ? 6000 : 3000);
  }

  // ---------- Listenansicht ----------
  function listeRendern() {
    $("listen-info").textContent = `${stapel.length} Karten`;
    $("alle-auf").textContent = listeAlleAuf ? "Alle Antworten verbergen" : "Alle Antworten zeigen";
    const el = $("liste");
    if (!stapel.length) { el.innerHTML = `<div class="leer">Keine Karten für diese Filter.</div>`; return; }
    el.innerHTML = stapel.map(id => {
      const k = NACH_ID.get(id);
      const s = statusVon(id);
      const knopf = (wert, zeichen, klasse, titel) =>
        `<button data-id="${id}" data-status="${wert}" class="${klasse}${s === wert ? " gesetzt" : ""}" title="${titel}" aria-label="${titel}">${zeichen}<span class="lang"> ${titel}</span></button>`;
      return `<div class="item s-${s}">
        <div class="kopf">
          <div>
            <div class="meta">${metaHtml(k)}</div>
            <div class="frage" data-toggle="${id}">${inline(k.frage)}</div>
          </div>
          <div class="mini">
            ${knopf("nicht", "✗", "b-nicht", "Nicht gewusst")}
            ${knopf("unsicher", "~", "b-unsicher", "Unsicher")}
            ${knopf("gewusst", "✓", "b-gewusst", "Gewusst")}
          </div>
        </div>
        <div class="antwort" id="a-${id}" ${listeAlleAuf ? "" : "hidden"}>${antwortHtml(k)}</div>
      </div>`;
    }).join("");
  }

  // ---------- Fallbeispiele ----------
  const FAELLE = (window.FALLBEISPIELE && window.FALLBEISPIELE.faelle) || [];
  const AUTOREN = [...new Set(FAELLE.flatMap(f => f.autoren))];
  const offeneLoesungen = new Set();
  let faelleNeu = true;

  function fallPasst(f) {
    const fl = store.filter;
    if (fl.tag.size && !fl.tag.has(String(f.tag))) return false;
    if (fl.autor.size && !f.autoren.some(a => fl.autor.has(a))) return false;
    return true;
  }

  function faelleRendern() {
    const liste = FAELLE.filter(fallPasst);
    $("faelle-info").textContent = `${liste.length} ${liste.length === 1 ? "Fall" : "Fälle"}`;
    const alleAuf = liste.length > 0 && liste.every(f => offeneLoesungen.has(f.id));
    $("loesungen-auf").textContent = alleAuf ? "Alle Lösungen verbergen" : "Alle Lösungen zeigen";
    $("loesungen-auf").disabled = !liste.length;
    if (!faelleNeu) {           // nur Knöpfe/Lösungen aktualisieren, Textfelder nicht neu zeichnen
      document.querySelectorAll(".fall").forEach(el => fallZustand(el));
      return;
    }
    faelleNeu = false;
    if (!liste.length) { $("faelle").innerHTML = `<div class="leer">Keine Fälle für diese Filter.</div>`; return; }
    $("faelle").innerHTML = liste.map(f => {
      const tag = DATEN.tage.find(t => t.tag === f.tag);
      const aufgaben = f.aufgaben.length > 1
        ? `<ol class="aufgaben">${f.aufgaben.map(a => `<li>${inline(a)}</li>`).join("")}</ol>`
        : `<p class="aufgaben einzeln">${inline(f.aufgaben[0] || "")}</p>`;
      return `<article class="fall" data-fall="${f.id}">
        <div class="meta"><span>Tag ${f.tag}${tag ? " · " + esc(tag.titel) : ""}</span>
          ${f.autoren.map(a => `<span class="autor">${esc(a)}</span>`).join("")}</div>
        <h2 class="fall-titel">${inline(f.titel)}</h2>
        <div class="situation">${md(f.situation)}</div>
        <div class="aufgaben-kopf">Aufgabe${f.aufgaben.length > 1 ? "n" : ""}</div>
        ${aufgaben}
        <details class="notiz"${store.notizen[f.id] ? " open" : ""}>
          <summary>Eigene Antwort notieren</summary>
          <textarea data-notiz="${f.id}" rows="4" placeholder="Beobachten → Deuten → Grenze → Konsequenz">${esc(store.notizen[f.id] || "")}</textarea>
        </details>
        <button class="loesung-knopf" data-loesung="${f.id}"></button>
        <div class="loesung" hidden>
          ${md(f.musterloesung)}
          ${f.quelle ? `<p class="quelle">Quelle: ${esc(f.quelle)}</p>` : ""}
        </div>
      </article>`;
    }).join("");
    document.querySelectorAll(".fall").forEach(el => fallZustand(el));
  }

  function fallZustand(el) {
    const offen = offeneLoesungen.has(el.dataset.fall);
    el.querySelector(".loesung").hidden = !offen;
    el.querySelector(".loesung-knopf").textContent = offen ? "Musterlösung verbergen ▴" : "Musterlösung zeigen ▾";
    el.querySelector(".loesung-knopf").classList.toggle("offen", offen);
  }

  $("faelle").addEventListener("click", e => {
    const b = e.target.closest("[data-loesung]");
    if (!b) return;
    const id = b.dataset.loesung;
    offeneLoesungen.has(id) ? offeneLoesungen.delete(id) : offeneLoesungen.add(id);
    faelleRendern();
  });
  let notizTimer;
  $("faelle").addEventListener("input", e => {
    const t = e.target.closest("[data-notiz]");
    if (!t) return;
    const wert = t.value.trim() ? t.value : "";
    if (wert) store.notizen[t.dataset.notiz] = wert; else delete store.notizen[t.dataset.notiz];
    clearTimeout(notizTimer);
    notizTimer = setTimeout(speichern, 300);
  });
  $("loesungen-auf").onclick = () => {
    const liste = FAELLE.filter(fallPasst);
    const alleAuf = liste.every(f => offeneLoesungen.has(f.id));
    liste.forEach(f => alleAuf ? offeneLoesungen.delete(f.id) : offeneLoesungen.add(f.id));
    faelleRendern();
  };
  if (window.FALLBEISPIELE?.schema) $("schema").textContent = "Schema: " + window.FALLBEISPIELE.schema;

  // ---------- Allgemein ----------
  function ansichtSetzen(v) {
    store.ansicht = v;
    document.querySelectorAll(".ansicht button").forEach(b => b.classList.toggle("aktiv", b.dataset.view === v));
    $("view-lernen").hidden = v !== "lernen";
    $("view-liste").hidden = v !== "liste";
    $("view-faelle").hidden = v !== "faelle";
    document.body.classList.toggle("modus-faelle", v === "faelle");
    speichern();
    alles();
    untenHoehe();
  }

  function alles() {
    statistikRendern();
    filterRendern();
    if (store.ansicht === "lernen") karteRendern();
    else if (store.ansicht === "liste") listeRendern();
    else faelleRendern();
    $("undo").disabled = $("undo2").disabled = store.verlauf.length === 0;
  }

  function kopf() {
    $("titel").textContent = DATEN.titel;
    document.title = DATEN.titel;
    if (DATEN.pruefung) {
      const p = new Date(DATEN.pruefung);
      const tage = Math.ceil((new Date(p.toDateString()) - new Date(new Date().toDateString())) / 864e5);
      const wann = p.toLocaleString("de-AT", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
      $("countdown").textContent = tage > 0
        ? `Prüfung: ${wann} · noch ${tage} ${tage === 1 ? "Tag" : "Tage"}`
        : tage === 0 ? `Prüfung heute (${wann}) – viel Erfolg!` : `Prüfung war am ${wann}`;
    }
  }

  // ---------- Ereignisse ----------
  document.querySelectorAll(".ansicht button").forEach(b => b.onclick = () => ansichtSetzen(b.dataset.view));
  $("aufdecken").onclick = () => { aufgedeckt = true; karteRendern(); };
  let gewischt = false;
  $("karte").onclick = e => {
    if (gewischt) { gewischt = false; return; }
    if (e.target.closest("button")) return;
    if (String(window.getSelection())) return;   // Text markiert → nicht umdrehen
    aufgedeckt = !aufgedeckt; karteRendern(); untenHoehe();
  };
  let start = null;
  $("karte").addEventListener("touchstart", e => {
    const t = e.touches[0];
    start = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  $("karte").addEventListener("touchend", e => {
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x, dy = t.clientY - start.y;
    start = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      gewischt = true;
      setTimeout(() => { gewischt = false; }, 400);
      gehe(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  $("filter-knopf").onclick = () => {
    const offen = $("filter").classList.toggle("offen");
    $("filter-knopf").setAttribute("aria-expanded", offen);
  };
  window.addEventListener("resize", untenHoehe);
  document.querySelectorAll("#bewerten button").forEach(b =>
    b.onclick = () => stapel.length && bewerten(stapel[idx], b.dataset.status, true));
  $("zurueck").onclick = () => gehe(-1);
  $("weiter").onclick = () => gehe(1);
  $("undo").onclick = $("undo2").onclick = rueckgaengig;
  $("mischen").onclick = () => {
    for (let i = stapel.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [stapel[i], stapel[j]] = [stapel[j], stapel[i]];
    }
    idx = 0; aufgedeckt = false; karteRendern();
    toast("Stapel gemischt.");
  };
  $("reset-filter").onclick = () => zuruecksetzen(true);
  $("reset-alle").onclick = () => zuruecksetzen(false);
  $("alle-auf").onclick = () => { listeAlleAuf = !listeAlleAuf; listeRendern(); };
  $("liste").onclick = e => {
    const b = e.target.closest("button[data-status]");
    if (b) {
      const id = b.dataset.id;
      const neu = statusVon(id) === b.dataset.status ? "offen" : b.dataset.status;
      bewerten(id, neu, false);
      return;
    }
    const f = e.target.closest("[data-toggle]");
    if (f) { const a = $("a-" + f.dataset.toggle); a.hidden = !a.hidden; }
  };

  document.addEventListener("keydown", e => {
    if (e.target.closest("textarea, input, select")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); rueckgaengig(); }
      return;
    }
    if (e.key === "u" || e.key === "U") { rueckgaengig(); return; }
    if (store.ansicht !== "lernen" || !stapel.length) return;
    if (e.key === " " || e.key === "Enter") {
      if (e.key === "Enter" && e.target.closest(".filter, .ansicht, footer")) return;
      e.preventDefault(); document.activeElement?.blur?.();
      aufgedeckt = !aufgedeckt; karteRendern(); untenHoehe();
    }
    else if (e.key === "ArrowRight") gehe(1);
    else if (e.key === "ArrowLeft") gehe(-1);
    else if (e.key === "1") bewerten(stapel[idx], "nicht", true);
    else if (e.key === "2") bewerten(stapel[idx], "unsicher", true);
    else if (e.key === "3") bewerten(stapel[idx], "gewusst", true);
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  // ---------- Start ----------
  kopf();
  stapelNeu(true);
  ansichtSetzen(store.ansicht);
})();
