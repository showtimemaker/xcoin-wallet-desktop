import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

// Disable the webview's right-click context menu (includes Reload on
// WebKitGTK/WebView2) so users cannot reload or open devtools from it.
window.addEventListener("contextmenu", (event) => event.preventDefault());

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
