Module.register("MMM-DailyBirthdays", {
  defaults: { title: "Anniversaires", showIcon: true },
  start() {
    this.sections = { today: [], tomorrow: [], month: [] };
    this.sendSocketNotification("BIRTHDAYS_REQUEST");
  },
  socketNotificationReceived(notification, payload) {
    if (notification !== "BIRTHDAYS_SECTIONS" || !payload) return;
    this.sections = payload;
    this.updateDom(0);
    if (Object.values(payload).some(list => list.length)) this.show(0); else this.hide(0);
  },
  getStyles() { return ["MMM-DailyBirthdays.css"]; },
  getDom() {
    const root = document.createElement("div");
    root.className = "daily-birthdays";
    const groups = [["today", "Aujourd’hui"], ["tomorrow", "Demain"], ["month", "Ce mois-ci"]];
    if (!groups.some(([key]) => this.sections[key]?.length)) return root;
    const title = document.createElement("div");
    title.className = "daily-birthdays-title";
    title.textContent = this.config.title;
    root.appendChild(title);
    const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
    for (const [key, label] of groups) {
      if (!this.sections[key]?.length) continue;
      const heading = document.createElement("div");
      heading.className = "daily-birthdays-heading";
      heading.textContent = label;
      root.appendChild(heading);
      for (const person of this.sections[key]) {
        const row = document.createElement("div");
        row.className = "daily-birthdays-row" + (person.past ? " daily-birthdays-past" : "");
        if (this.config.showIcon) {
          const icon = document.createElement("span");
          icon.className = "fa fa-birthday-cake daily-birthdays-icon";
          icon.setAttribute("aria-hidden", "true");
          row.appendChild(icon);
        }
        const name = document.createElement("span");
        name.className = "daily-birthdays-name";
        name.textContent = person.name;
        const detail = document.createElement("span");
        detail.className = "daily-birthdays-age";
        const age = person.age + (person.age === 1 ? " an" : " ans");
        const date = key === "month" ? dateFormat.format(new Date(person.date + "T12:00:00Z")) + " · " : "";
        detail.textContent = date + age;
        row.append(name, detail);
        root.appendChild(row);
      }
    }
    return root;
  }
});
