(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const core = globalThis.AnnivCore;
  const remote = globalThis.ANNIV_RUNTIME?.mode === "server";
  const base = new URL("./", document.baseURI);
  const storageKey = "anniv-miroir:v1:" + base.pathname;
  let people = [], editing = null, deleting = null, soonOnly = false;
  const dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
  const fullFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  function id() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  }
  function notice(text, error = false) {
    $("notice").textContent = text;
    $("notice").className = error ? "error" : "";
  }
  function localRead() {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list) || list.some(p => !p || typeof p.id !== "string" ||
      typeof p.name !== "string" || !core.parseDate(p.date))) throw Error("La liste locale est illisible. Elle a été conservée.");
    return list;
  }
  function localWrite(list) { localStorage.setItem(storageKey, JSON.stringify(list)); return list; }
  async function api(route, method = "GET", data) {
    const options = { method, credentials: "same-origin", headers: {} };
    if (method !== "GET") {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(data || {});
    }
    const response = await fetch(new URL("api/" + route, base), options);
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401 && route !== "login") showLogin();
      throw Error(result.error || "Erreur de connexion.");
    }
    return result;
  }
  function showLogin() {
    window.mirrorReady = false;
    window.dispatchEvent(new Event("mirror-locked"));
    people = []; editing = deleting = null;
    document.querySelectorAll("dialog[open]").forEach(d => d.close());
    $("workspace").hidden = true; $("login").hidden = false; $("settings").disabled = true;
  }
  async function load() {
    people = remote ? await api("people") : localRead();
    $("login").hidden = true; $("workspace").hidden = false; $("settings").disabled = false;
    render();
    window.mirrorReady = true;
    window.dispatchEvent(new Event("mirror-ready"));
  }
  function dateValue(s) {
    const d = core.parseDate(s);
    return new Date(Date.UTC(d.year, d.month - 1, d.day));
  }
  function relative(days) {
    return days === 0 ? "Aujourd’hui" : days === 1 ? "Demain" : "Dans " + days + " jours";
  }
  function icon(name) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg"), use = document.createElementNS(ns, "use");
    svg.setAttribute("aria-hidden", "true"); use.setAttribute("href", "#i-" + name);
    svg.append(use); return svg;
  }
  function render() {
    const sorted = people.map(p => ({ p, next: core.nextBirthday(p) })).filter(x => x.next)
      .sort((a, b) => a.next.at - b.next.at || a.p.name.localeCompare(b.p.name, "fr"));
    const first = sorted[0];
    if (first) {
      $("next-name").textContent = first.p.name;
      $("next-detail").textContent = relative(first.next.days) + " · " + dateFmt.format(first.next.at) +
        " · " + first.next.age + (first.next.age === 1 ? " an" : " ans");
    } else {
      $("next-name").textContent = "Aucune date enregistrée";
      $("next-detail").textContent = "Ajoute une personne pour commencer ton carnet.";
    }
    $("count-today").textContent = sorted.filter(x => x.next.days === 0).length;
    $("count-soon").textContent = sorted.filter(x => x.next.days < 30).length;
    $("count-all").textContent = people.length;
    const query = $("search").value.trim().toLocaleLowerCase("fr");
    const visible = sorted.filter(x => (!soonOnly || x.next.days < 30) &&
      x.p.name.toLocaleLowerCase("fr").includes(query));
    const list = $("list"); list.replaceChildren();
    for (const { p, next } of visible) {
      const row = document.createElement("article"); row.className = "person-row";
      const avatar = document.createElement("div"); avatar.className = "avatar";
      avatar.textContent = Array.from(p.name)[0].toLocaleUpperCase("fr"); avatar.setAttribute("aria-hidden", "true");
      const copy = document.createElement("div"); copy.className = "person-copy";
      const name = document.createElement("strong"), detail = document.createElement("span");
      name.textContent = p.name;
      detail.textContent = fullFmt.format(dateValue(p.date)) + " · " + relative(next.days);
      copy.append(name, detail);
      const actions = document.createElement("div"); actions.className = "row-actions";
      for (const [symbol, label, action] of [
        ["edit", "Modifier " + p.name, () => openPerson(p)],
        ["trash", "Supprimer " + p.name, () => { deleting = p.id; $("delete-text").textContent = p.name; $("delete-dialog").showModal(); }]
      ]) {
        const button = document.createElement("button"); button.type = "button";
        button.setAttribute("aria-label", label); button.title = label; button.append(icon(symbol));
        button.addEventListener("click", action); actions.append(button);
      }
      row.append(avatar, copy, actions); list.append(row);
    }
    $("empty").hidden = visible.length > 0;
  }
  function openPerson(p = null) {
    editing = p?.id || null;
    $("person-title").textContent = p ? "Modifier la personne" : "Ajouter une personne";
    $("name").value = p?.name || ""; $("date").value = p?.date || "";
    $("date").max = core.iso(core.today()); $("form-error").textContent = "";
    $("person-dialog").showModal(); $("name").focus();
  }
  $("add").addEventListener("click", () => openPerson());
  $("person-form").addEventListener("submit", async e => {
    e.preventDefault();
    try {
      const p = core.validate({ name: $("name").value, date: $("date").value });
      if (remote) people = await api("people" + (editing ? "/" + editing : ""), editing ? "PUT" : "POST", p);
      else {
        const current = localRead();
        if (!editing && current.length >= 1000) throw Error("La liste est pleine.");
        if (editing && !current.some(x => x.id === editing)) throw Error("Cette personne est introuvable.");
        people = localWrite(editing ? current.map(x => x.id === editing ? { id: editing, ...p } : x) :
          [...current, { id: id(), ...p }]);
      }
      $("person-dialog").close(); render(); notice("Liste enregistrée.");
    } catch (err) { $("form-error").textContent = err.message; }
  });
  $("confirm-delete").addEventListener("click", async () => {
    try {
      if (remote) people = await api("people/" + deleting, "DELETE");
      else people = localWrite(localRead().filter(p => p.id !== deleting));
      $("delete-dialog").close(); deleting = null; render(); notice("Personne supprimée.");
    } catch (err) { $("delete-dialog").close(); notice(err.message, true); }
  });
  for (const [button, flag] of [["filter-all", false], ["filter-soon", true]]) {
    $(button).addEventListener("click", () => {
      soonOnly = flag;
      $("filter-all").setAttribute("aria-pressed", String(!flag));
      $("filter-soon").setAttribute("aria-pressed", String(flag)); render();
    });
  }
  $("search").addEventListener("input", render);
  document.querySelectorAll("[data-close]").forEach(button =>
    button.addEventListener("click", () => $(button.dataset.close).close()));
  $("settings").addEventListener("click", () => {
    $("settings-error").textContent = ""; $("settings-dialog").showModal();
  });
  $("storage-info").textContent = remote
    ? "Cette liste est enregistrée sur le Raspberry Pi et affichée sur le miroir."
    : "Cette liste reste dans ce navigateur. Exporte régulièrement une sauvegarde pour la transférer sur le miroir ou un autre appareil.";
  $("server-settings").hidden = !remote;
  $("mode").textContent = remote ? "Miroir connecté" : "Sur cet appareil";
  $("export").addEventListener("click", async () => {
    try {
      const current = remote ? await api("people") : localRead();
      const text = JSON.stringify({ format: "anniv-miroir", version: 1,
        people: current.map(({ name, date }) => ({ name, date })) }, null, 2);
      const file = new File([text], "anniv-miroir.json", { type: "application/json" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Sauvegarde Miroir Manager" }); return;
      }
      const url = URL.createObjectURL(file), a = document.createElement("a");
      a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { if (err.name !== "AbortError") $("settings-error").textContent = err.message; }
  });
  $("import").addEventListener("click", () => $("file").click());
  $("file").addEventListener("change", async () => {
    const file = $("file").files[0]; $("file").value = "";
    if (!file) return;
    try {
      if (file.size > 1000000) throw Error("Fichier trop volumineux.");
      const incoming = core.importPeople(JSON.parse(await file.text()));
      const current = remote ? await api("people") : localRead();
      const preview = core.merge(current, incoming, id);
      if (!confirm("Importer " + preview.added + " nouvelle(s) personne(s) ? Les doublons seront ignorés.")) return;
      if (remote) {
        const result = await api("import", "POST", { people: incoming }); people = result.people;
      } else people = localWrite(preview.people);
      render(); $("settings-dialog").close(); notice("Import terminé.");
    } catch (err) { $("settings-error").textContent = err.message; }
  });
  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    try { await api("login", "POST", { password: $("password").value }); $("password").value = ""; await load(); notice(""); }
    catch (err) { notice(err.message, true); }
  });
  $("password-form").addEventListener("submit", async e => {
    e.preventDefault();
    try {
      await api("password", "PUT", { current: $("current").value, next: $("new").value });
      $("password-form").reset(); $("settings-error").textContent = ""; notice("Mot de passe modifié.");
    } catch (err) { $("settings-error").textContent = err.message; }
  });
  $("logout").addEventListener("click", async () => {
    try { await api("logout", "POST"); showLogin(); notice("Déconnexion effectuée."); }
    catch (err) { $("settings-error").textContent = err.message; }
  });
  (async () => {
    try {
      if (remote && !(await api("session")).authenticated) showLogin();
      else await load();
    } catch (err) { notice(err.message, true); }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register(new URL("sw.js", base)).catch(() => {});
  })();
  window.addEventListener("storage", () => { if (!remote && !$("workspace").hidden) { try { people = localRead(); render(); } catch (err) { notice(err.message, true); } } });
  setInterval(() => { if (!$("workspace").hidden) render(); }, 60000);
})();
