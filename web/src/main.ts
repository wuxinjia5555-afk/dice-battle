import "./style.css";
import { ensureProfile } from "./profile.js";

const app = document.querySelector<HTMLDivElement>("#app")!;
const mode = new URLSearchParams(location.search).get("mode");

ensureProfile(app).then((profile) => {
  if (mode === "online") {
    void import("./online.js").then((m) => m.initOnline(profile));
  } else if (mode === "pve") {
    void import("./pve.js").then((m) => m.initPvE());
  } else if (mode === "hotseat") {
    void import("./hotseat.js").then((m) => m.initHotseat());
  } else {
    void import("./home.js").then((m) => m.initHome(profile));
  }
});
