Module.register("MMM-DailyBirthdays", {
  defaults: { title: "Anniversaires du jour", showIcon: true },
  start() {
    this.people = [];
    this.sendSocketNotification("BIRTHDAYS_REQUEST");
  },
  socketNotificationReceived(notification, payload) {
    if (notification !== "BIRTHDAYS_TODAY" || !Array.isArray(payload)) return;
    this.people = payload;
    this.updateDom(0);
    if (this.people.length) this.show(0); else this.hide(0);
  },
  getStyles() { return ["MMM-DailyBirthdays.css"]; },
  getDom() {
    const root = document.createElement("div");
    root.className = "daily-birthdays";
    if (!this.people.length) return root;
    const title = document.createElement("div");
    title.className = "daily-birthdays-title";
    title.textContent = this.config.title;
    root.appendChild(title);
    for (const person of this.people) {
      const row = document.createElement("div");
      row.className = "daily-birthdays-row";
      if (this.config.showIcon) {
        const icon = document.createElement("span");
        icon.className = "fa fa-birthday-cake daily-birthdays-icon";
        icon.setAttribute("aria-hidden", "true");
        row.appendChild(icon);
      }
      const name = document.createElement("span");
      name.textContent = person.name;
      const age = document.createElement("span");
      age.className = "daily-birthdays-age";
      age.textContent = person.age + (person.age === 1 ? " an" : " ans");
      row.append(name, age);
      root.appendChild(row);
    }
    return root;
  }
});
