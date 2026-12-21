const NodeHelper = require("node_helper");
const path = require("node:path");
const os = require("node:os");
const birthdays = require(process.env.BIRTHDAY_APP_DIR
  ? path.join(process.env.BIRTHDAY_APP_DIR, "birthdays.cjs")
  : path.join(os.homedir(), "mirror-birthdays", "birthdays.cjs"));

module.exports = NodeHelper.create({
  start() {
    this.last = "";
    this.timer = setInterval(() => this.publish(), 30000);
    this.publish();
  },
  publish(force = false) {
    try {
      const list = birthdays.readPeople().map(p => birthdays.birthdayToday(p)).filter(Boolean)
        .sort((a,b) => a.name.localeCompare(b.name, "fr"));
      const signature = JSON.stringify(list);
      if (force || signature !== this.last) {
        this.last = signature;
        this.sendSocketNotification("BIRTHDAYS_TODAY", list);
      }
    } catch (e) { console.error("DailyBirthdays: lecture impossible", e.message); }
  },
  socketNotificationReceived(notification) {
    if (notification === "BIRTHDAYS_REQUEST") this.publish(true);
  },
  stop() { clearInterval(this.timer); }
});
