// Adapted for Miroir Manager from thobach/MMM-MicrosoftToDo (MIT).
Module.register("MMM-MicrosoftToDo", {
  start() {
    this.items = [];
    this.status = "";
    this.sendSocketNotification("TODO_REQUEST");
  },
  socketNotificationReceived(notification, payload) {
    if (notification !== "TODO_ITEMS") return;
    this.items = payload.items;
    this.status = payload.status || "";
    this.updateDom(0);
  },
  getDom() {
    const root = document.createElement("div");
    root.className = "mmm-todo-list";
    if (this.status) {
      root.textContent = this.status;
      return root;
    }
    if (!this.items.length) { root.textContent = "Aucune tâche à afficher"; return root; }
    for (const item of this.items) {
      const row = document.createElement("div"); row.className = "mmm-todo-row";
      const text = document.createElement("span"); text.textContent = "▢ " + item.title;
      row.append(text);
      if (item.due) {
        const date = document.createElement("small"); date.textContent = item.due;
        row.append(date);
      }
      root.append(row);
    }
    return root;
  },
  getStyles() { return ["MMM-MicrosoftToDo.css"]; }
});
