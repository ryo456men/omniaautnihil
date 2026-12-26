let deferredInstallPrompt = null;

function addInstallButton() {
  if (document.getElementById("ourspace-install")) return;
  const button = document.createElement("button");
  button.id = "ourspace-install";
  button.type = "button";
  button.textContent = "Install Ourspace";
  button.hidden = true;
  button.setAttribute("aria-label", "Install Ourspace on this device");
  button.style.cssText = "position:fixed;z-index:1000;right:16px;bottom:calc(88px + env(safe-area-inset-bottom));padding:12px 16px;border:1px solid #c5b18e88;border-radius:999px;background:#171612;color:#eee2cc;font:600 12px Arial,sans-serif;box-shadow:0 8px 28px #0008;cursor:pointer";
  document.body.append(button);

  button.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    button.hidden = true;
  });
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js", { scope: "./" })
      .then((registration) => registration.update())
      .catch((error) => console.error("Ourspace offline shell registration failed:", error));
  });
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  addInstallButton();
  const button = document.getElementById("ourspace-install");
  if (button) button.hidden = false;
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  document.getElementById("ourspace-install")?.remove();
});