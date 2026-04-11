import "./style.css";
import { ensureProfile } from "./profile.js";

const app = document.querySelector<HTMLDivElement>("#app")!;
const params = new URLSearchParams(location.search);
const mode = params.get("mode");
const roomId = params.get("room") ?? undefined;

ensureProfile(app).then((profile) => {
  if (mode === "rooms") {
    void import("./rooms.js").then((m) => m.initRooms(profile));
  } else if (mode === "online") {
    void import("./online.js").then((m) => m.initOnline(profile, roomId));
  } else if (mode === "pve") {
    void import("./pve.js").then((m) => m.initPvE());
  } else if (mode === "hotseat") {
    void import("./hotseat.js").then((m) => m.initHotseat());
  } else if (mode === "tactical-pve") {
    void import("./tactical-pve.js").then((m) => m.initTacticalPvE());
  } else if (mode === "tactical-hotseat") {
    void import("./tactical-hotseat.js").then((m) => m.initTacticalHotseat());
  } else {
    void import("./home.js").then((m) => m.initHome(profile));
  }
});
