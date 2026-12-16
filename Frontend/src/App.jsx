import { useState, useCallback } from "react";
import BaseLayout from "./layouts/baseLayouts";
import { Toaster } from "react-hot-toast";
import SplashScreen from "./components/SplashScreen";
import { useAuth } from "./context/authProvider";

const SPLASH_INTERVAL_MS = 12 * 60 * 60 * 1000; // Show splash at most once every 12 hours

const shouldShowSplash = () => {
  try {
    const lastShown = Number(localStorage.getItem("wh_last_splash_at") || 0);
    if (lastShown && Date.now() - lastShown < SPLASH_INTERVAL_MS) {
      sessionStorage.setItem("splashShown", "true");
      return false;
    }
  } catch (_) {}
  return true;
};

function App() {
  // App lives *inside* the provider tree (see main.jsx), so useAuth() works here.
  const { setUser, setSeededContext } = useAuth();

  const [splashDone, setSplashDone] = useState(() => !shouldShowSplash());

  const handleSplashFinish = useCallback((ctx) => {
    if (ctx) {
      // Valid token — seed PermissionProvider directly, skip its API call
      setSeededContext(ctx);
    } else {
      // Invalid / expired token — validateToken() already cleared cookies+localStorage.
      // Force React auth state to null so the app redirects to /login immediately
      // instead of waiting for the first 403 to trigger forceLogout.
      setUser(null);
    }
    try {
      localStorage.setItem("wh_last_splash_at", String(Date.now()));
    } catch (_) {}
    sessionStorage.setItem("splashShown", "true");
    setSplashDone(true);
  }, [setSeededContext, setUser]);

  return (
    <>
      <Toaster position="top-right" />
      {!splashDone && <SplashScreen onFinish={handleSplashFinish} />}
      <BaseLayout />
    </>
  );
}

export default App;
