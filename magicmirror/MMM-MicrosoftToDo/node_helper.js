const NodeHelper = require("node_helper");
const path = require("node:path");
const home = require("node:os").homedir();
const auth = require(path.join(home, "mirror-birthdays", "todo-auth.cjs"));
const prefs = require(path.join(home, "mirror-birthdays", "todo-prefs.cjs"));
module.exports = NodeHelper.create({
  start() {
    this.last = 0;
    this.timer = setInterval(() => this.publish(), 60000);
  },
  async publish(force = false) {
    if (this.running || (!force && Date.now() - this.last < 55000)) return;
    this.running = true;
    try {
      if (!auth.connected()) {
        this.sendSocketNotification("TODO_ITEMS", { items: [], status: "Connexion Microsoft à configurer" });
        return;
      }
      const p = prefs.read();
      const lists = await auth.graphPages("https://graph.microsoft.com/v1.0/me/todo/lists");
      const list = p.listId ? lists.find(l => l.id === p.listId) : lists.find(l => l.wellknownListName === "defaultList");
      if (!list) throw Error("Liste indisponible.");
      const tasks = await auth.graphPages("https://graph.microsoft.com/v1.0/me/todo/lists/" + encodeURIComponent(list.id) + "/tasks");
      const items = tasks.filter(t => t.status !== "completed" && typeof t.title === "string")
        .map(t => ({ title: t.title, date: t.dueDateTime?.dateTime?.slice(0, 10) || "" }))
        .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.title.localeCompare(b.title, "fr"))
        .slice(0, p.limit).map(t => ({ title: t.title, due: p.showDueDate && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
          ? t.date.slice(8,10) + "/" + t.date.slice(5,7) : "" }));
      this.sendSocketNotification("TODO_ITEMS", { items, status: "" });
    } catch {
      this.sendSocketNotification("TODO_ITEMS", { items: [], status: "Microsoft To Do indisponible · vérifier la connexion" });
    } finally { this.last = Date.now(); this.running = false; }
  },
  socketNotificationReceived(notification) { if (notification === "TODO_REQUEST") this.publish(true); },
  stop() { clearInterval(this.timer); }
});
