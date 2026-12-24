import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { startTilt } from "./effects/tilt";
import { startPreferences } from "./services/preferences";
import "./Styles.css";
import "./theme.css";
import "./cards.css";

startPreferences();
startTilt();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>
);
