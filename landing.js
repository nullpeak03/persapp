"use strict";
/* Landing page: install prompt + service worker (same SW as the app). */
let deferredInstallPrompt = null;
const installBtn = document.getElementById("landingInstallBtn");

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (installBtn) installBtn.classList.remove("hidden");
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  if (installBtn) installBtn.classList.add("hidden");
});

if (installBtn) {
  installBtn.addEventListener("click", async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch (e) { /* dismissed */ }
      deferredInstallPrompt = null;
      installBtn.classList.add("hidden");
      return;
    }
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    if (isStandalone) { alert("Personal Planner is already installed on this device."); return; }
    alert(isIOS
      ? "To add to your home screen on iPhone/iPad:\n\n1. Tap the Share button in Safari\n2. Choose \"Add to Home Screen\"\n3. Tap \"Add\""
      : "To install this app:\n\n• Chrome/Edge: use the Install icon in the address bar or the browser menu → \"Install app\"\n• Firefox: use the menu → \"Add to Home Screen\" (if shown)");
  });
}

if ("serviceWorker" in navigator) {
  // Auto-update: when a new worker replaces an existing one, reload once so
  // the page is never stuck on a stale cached version. (First visit has no
  // controller yet, so skip the reload then.)
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").then((reg) => {
      if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) {
            w.postMessage({ type: "SKIP_WAITING" });
          }
        });
      });
    }).catch((err) => console.warn("Service worker registration failed:", err));
  });
}
