import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import Landing from "./Landing";

// "/" is the landing page, "/mapa" (and the installed app) is the map
const path = window.location.pathname.replace(/\/+$/, "");
const Page = path === "" ? Landing : App;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
