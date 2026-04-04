import "./style.css";

const mode = new URLSearchParams(location.search).get("mode") ?? "hotseat";

if (mode === "online") {
  void import("./online.js").then((m) => m.initOnline());
} else if (mode === "pve") {
  void import("./pve.js").then((m) => m.initPvE());
} else {
  void import("./hotseat.js").then((m) => m.initHotseat());
}
