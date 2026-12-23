(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const remote = globalThis.ANNIV_RUNTIME?.mode === "server";
  const base = new URL("./", document.baseURI);
  const names = { calendar: "Agenda", newsfeed: "Actualités RSS", "MMM-DailyBirthdays": "AnnivMiroir",
    "MMM-MicrosoftToDo": "Microsoft To Do",
    clock: "Horloge", weather: "Météo", alert: "Alertes", updatenotification: "Mises à jour" };
  const positions = { top_left: "En haut à gauche", top_center: "En haut au centre", top_right: "En haut à droite",
    top_bar: "Bandeau supérieur", bottom_bar: "Bandeau inférieur", bottom_left: "En bas à gauche",
    bottom_center: "En bas au centre", bottom_right: "En bas à droite", middle_center: "Au centre",
    upper_third: "Tiers supérieur", lower_third: "Tiers inférieur", fullscreen_above: "Plein écran devant",
    fullscreen_below: "Plein écran derrière" };
  let modules = [], busy = false, unavailable = "";
  const offline = [{ id: "birthdays", module: "MMM-DailyBirthdays", position: "" }];
  function element(tag, text, className) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (className) e.className = className;
    return e;
  }
  async function request(action) {
    const options = action ? { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action), credentials: "same-origin" } : { credentials: "same-origin" };
    const response = await fetch(new URL("api/modules", base), options);
    const data = await response.json();
    if (response.status === 401) { location.reload(); throw Error("Connexion requise."); }
    if (!response.ok) throw Error(data.error || "Erreur de connexion.");
    return data;
  }
  async function todoRequest(route, method = "GET", data = {}) {
    const options = { method, credentials: "same-origin", headers: {} };
    if (method !== "GET") {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(data);
    }
    const response = await fetch(new URL("api/todo/" + route, base), options);
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Connexion Microsoft indisponible.");
    return result;
  }
  async function renderTodo(box, m, reconnect = false) {
    const area = element("div"); box.append(area);
    const message = element("p", "", "muted"); message.setAttribute("role", "status");
    const show = text => { message.textContent = text; };
    async function settings() {
      const [lists, prefs] = await Promise.all([todoRequest("lists"), todoRequest("prefs")]);
      if (!area.isConnected) return;
      area.replaceChildren();
      const form = element("form", undefined, "module-form panel");
      const label = element("label", "Liste à afficher"), select = document.createElement("select");
      const fallback = element("option", "Liste par défaut"); fallback.value = ""; select.append(fallback);
      for (const list of lists) { const opt = element("option", list.name); opt.value = list.id; select.append(opt); }
      select.value = prefs.listId; label.append(select);
      const countLabel = element("label", "Nombre de tâches"), count = document.createElement("input");
      count.type = "number"; count.min = "1"; count.max = "30"; count.value = prefs.limit; count.required = true; countLabel.append(count);
      const dueLabel = element("label", undefined, "check-label"), due = document.createElement("input");
      due.type = "checkbox"; due.checked = prefs.showDueDate; dueLabel.append(due, document.createTextNode("Afficher les échéances"));
      const submit = element("button", "Enregistrer", "secondary"); submit.type = "submit";
      form.append(label, countLabel, dueLabel, submit, message);
      form.addEventListener("submit", async e => {
        e.preventDefault();
        try { await todoRequest("prefs", "PUT", { listId: select.value, limit: Number(count.value), showDueDate: due.checked }); show("Réglages enregistrés."); }
        catch (err) { show(err.message); }
      });
      area.append(element("p", "Compte Microsoft connecté.", "subtitle"), form);
    }
    try {
      const state = await todoRequest("status");
      if (!area.isConnected) return;
      if (state.connected && !reconnect) {
        const again = element("button", "Reconnecter Microsoft", "secondary"); again.type = "button";
        again.addEventListener("click", () => { area.remove(); renderTodo(box, m, true); });
        try { await settings(); } catch (err) { show(err.message); area.append(message); }
        area.append(again); return;
      }
      const form = element("form", undefined, "module-form panel");
      const label = element("label", "Identifiant de l’application Microsoft"), input = document.createElement("input");
      input.required = true; input.placeholder = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"; label.append(input);
      const help = element("a", "Inscription dans Microsoft Entra");
      help.href = "https://entra.microsoft.com/"; help.target = "_blank"; help.rel = "noopener";
      const submit = element("button", "Connecter Microsoft", "primary"); submit.type = "submit";
      form.append(element("p", "Une application Microsoft inscrite pour les comptes personnels est nécessaire.", "muted"), help, label, submit, message);
      area.append(form);
      form.addEventListener("submit", async e => {
        e.preventDefault(); submit.disabled = true;
        try {
          const challenge = await todoRequest("connect", "POST", { clientId: input.value.trim() });
          const link = element("a", "Ouvrir la page Microsoft"); link.href = challenge.url; link.target = "_blank"; link.rel = "noopener";
          area.replaceChildren(element("p", "Saisis ce code sur la page Microsoft.", "subtitle"),
            element("h2", challenge.code), link, message);
          const poll = async () => {
            if (!area.isConnected) return;
            try {
              const result = await todoRequest("poll", "POST");
              if (result.state === "connected") {
                await settings();
                if (m.disabled && m.position) await save({ type: "layout", moduleId: m.id, enabled: true, position: m.position });
                else show("Connexion terminée.");
                return;
              }
              setTimeout(poll, Math.max(6, challenge.interval) * 1000);
            } catch (err) { show(err.message); }
          };
          setTimeout(poll, Math.max(6, challenge.interval) * 1000);
        } catch (err) { show(err.message); submit.disabled = false; }
      });
    } catch (err) { show(err.message); area.append(message); }
  }
  function title(m) { return names[m.module] || m.module; }
  function renderHome() {
    const list = $("module-list"); list.replaceChildren();
    $("module-offline").hidden = remote && !unavailable;
    $("module-offline").textContent = unavailable || "Connecte-toi au miroir pour retrouver les autres modules.";
    for (const m of modules) {
      const card = element("button", undefined, "module-card");
      const copy = element("span");
      copy.append(element("strong", title(m)), element("small",
        [m.disabled ? "Désactivé" : "Actif", positions[m.position] || m.position].filter(Boolean).join(" · ")));
      card.append(copy, element("span", "›", "module-arrow"));
      card.addEventListener("click", () => { location.hash = "module/" + m.id; });
      list.append(card);
    }
  }
  function status(text, error = false) {
    const s = $("module-status");
    if (s) { s.textContent = text; s.className = error ? "error" : "muted"; }
  }
  async function save(action) {
    if (busy) return;
    busy = true;
    $("module-detail").querySelectorAll("button").forEach(b => b.disabled = true);
    status("Enregistrement et redémarrage du miroir…");
    try {
      modules = await request(action);
      renderRoute();
      status("Réglages enregistrés.");
      return true;
    } catch (e) { status(e.message, true); return false; }
    finally {
      busy = false;
      $("module-detail").querySelectorAll("button").forEach(b => b.disabled = false);
    }
  }
  function renderControls(m) {
    const box = $("module-controls"); box.replaceChildren(); box.hidden = false;
    box.append(element("p", "Module", "eyebrow"), element("h1", title(m)));
    if (m.module === "MMM-MicrosoftToDo") {
      renderTodo(box, m);
    } else if (m.calendars) {
      box.append(element("p", "Choisis les agendas affichés et leur couleur.", "subtitle"));
      for (const c of m.calendars) {
        const form = element("form", undefined, "module-form panel");
        const label = element("label", undefined, "check-label");
        const enabled = document.createElement("input"); enabled.type = "checkbox"; enabled.checked = c.enabled;
        label.append(enabled, document.createTextNode(c.name));
        const colorLabel = element("label", "Couleur", "color-label");
        const color = document.createElement("input"); color.type = "color"; color.value = c.color;
        colorLabel.append(color);
        const submit = element("button", "Enregistrer", "secondary"); submit.type = "submit";
        form.append(label, colorLabel, submit);
        form.addEventListener("submit", e => {
          e.preventDefault(); save({ type: "calendar", moduleId: m.id, index: c.id, enabled: enabled.checked, color: color.value });
        });
        box.append(form);
      }
    } else if (m.feeds) {
      box.append(element("p", "Gère les flux du bandeau d’actualités.", "subtitle"));
      for (const f of m.feeds) {
        const row = element("div", undefined, "module-form panel");
        const label = element("label", undefined, "check-label");
        const enabled = document.createElement("input"); enabled.type = "checkbox"; enabled.checked = f.enabled;
        enabled.addEventListener("change", async () => {
          if (!await save({ type: "feed-toggle", moduleId: m.id, id: f.id, enabled: enabled.checked })) enabled.checked = !enabled.checked;
        });
        label.append(enabled, document.createTextNode(f.title)); row.append(label);
        if (f.removable) {
          const remove = element("button", "Supprimer", "secondary"); remove.type = "button";
          remove.addEventListener("click", () => { if (confirm("Supprimer ce flux ?")) save({ type: "feed-remove", moduleId: m.id, id: f.id }); });
          row.append(remove);
        }
        box.append(row);
      }
      const form = element("form", undefined, "module-form panel");
      const titleLabel = element("label", "Nom du flux"), titleInput = document.createElement("input");
      titleInput.required = true; titleInput.maxLength = 80; titleLabel.append(titleInput);
      const urlLabel = element("label", "Adresse du flux RSS"), url = document.createElement("input");
      url.type = "url"; url.required = true; url.placeholder = "https://"; urlLabel.append(url);
      const submit = element("button", "Ajouter le flux", "primary"); submit.type = "submit";
      form.append(titleLabel, urlLabel, submit);
      form.addEventListener("submit", e => { e.preventDefault(); save({ type: "feed-add", moduleId: m.id, title: titleInput.value, url: url.value }); });
      box.append(form);
    } else {
      if (!m.editableLayout) box.append(element("p", "Aucun réglage disponible pour ce module pour le moment.", "subtitle"));
    }
  }
  function renderLayout(m) {
    const box = $("module-layout"); box.replaceChildren(); box.hidden = !m?.editableLayout;
    if (box.hidden) return;
    const details = element("details", undefined, "module-form panel");
    const summary = element("summary", "Affichage du module");
    const form = element("form", undefined, "module-form");
    const label = element("label", undefined, "check-label");
    const enabled = document.createElement("input"); enabled.type = "checkbox"; enabled.checked = !m.disabled;
    label.append(enabled, document.createTextNode("Afficher sur le miroir"));
    const posLabel = element("label", "Position"), select = document.createElement("select");
    for (const [value, text] of Object.entries(positions)) {
      const option = element("option", text); option.value = value; select.append(option);
    }
    select.value = m.position; posLabel.append(select);
    const submit = element("button", "Enregistrer l’affichage", "secondary"); submit.type = "submit";
    form.append(label, posLabel, submit);
    form.addEventListener("submit", e => {
      e.preventDefault(); save({ type: "layout", moduleId: m.id, enabled: enabled.checked, position: select.value });
    });
    details.append(summary, form); box.append(details);
  }
  function renderRoute() {
    if (!window.mirrorReady) return;
    const match = location.hash.match(/^#module\/(.+)$/);
    const m = match && modules.find(x => String(x.id) === match[1]);
    $("module-home").hidden = !!m;
    $("module-detail").hidden = !m;
    $("workspace").hidden = !m || m.module !== "MMM-DailyBirthdays";
    $("module-controls").hidden = true;
    $("module-status").textContent = "";
    renderLayout(m);
    if (!m) renderHome();
    else if (m.module !== "MMM-DailyBirthdays") renderControls(m);
  }
  async function ready() {
    try { modules = remote ? await request() : offline; }
    catch (e) {
      modules = offline;
      unavailable = "Les autres modules ne sont pas disponibles. " + e.message;
    }
    renderRoute();
  }
  $("module-back").addEventListener("click", () => { location.hash = ""; });
  window.addEventListener("hashchange", renderRoute);
  window.addEventListener("mirror-ready", ready);
  window.addEventListener("mirror-locked", () => {
    $("module-home").hidden = true; $("module-detail").hidden = true;
  });
  if (window.mirrorReady) ready();
})();
