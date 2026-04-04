import "./style.css";

const mode = new URLSearchParams(location.search).get("mode");

if (mode === "online") {
  void import("./online.js").then((m) => m.initOnline());
} else if (mode === "pve") {
  void import("./pve.js").then((m) => m.initPvE());
} else if (mode === "hotseat") {
  void import("./hotseat.js").then((m) => m.initHotseat());
} else {
  void import("./home.js").then((m) => m.initHome());
}
