import axiosInstance from "../api/axiosInstance";
import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../context/authProvider.jsx";
import { useTheme } from "../context/themeProvider.jsx";
import { jwtDecode } from "jwt-decode";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff, Moon, Sun } from "lucide-react";
import toast from "react-hot-toast";
import { requestFirebaseToken } from "../utils/firebase";

const MicrosoftIcon = () => (
  <svg width="16" height="16" viewBox="0 0 21 21" aria-hidden>
    <rect x="1" y="1" width="9" height="9" fill="#f25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
    <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
    <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
  </svg>
);

const GoogleIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
  </svg>
);

const Login = () => {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [workEmail, setWorkEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  useEffect(() => {
    const remembered = localStorage.getItem("remembered_email");
    if (remembered) {
      setWorkEmail(remembered);
      setRememberMe(true);
    }
  }, []);

  const completeAuthSession = useCallback((resData, emailForRemember = null) => {
    const decoded = jwtDecode(resData.accessToken);
    localStorage.setItem("auth_token", resData.accessToken);
    localStorage.setItem("refresh_token", resData.refreshToken);
    if (decoded?.tenantId) localStorage.setItem("x-tenant-id", decoded.tenantId);
    else localStorage.removeItem("x-tenant-id");
    if (decoded?.tenantSlug) localStorage.setItem("x-tenant-slug", decoded.tenantSlug);
    else localStorage.removeItem("x-tenant-slug");

    setUser(decoded);
    if (emailForRemember !== null) {
      if (rememberMe) localStorage.setItem("remembered_email", emailForRemember);
      else localStorage.removeItem("remembered_email");
    }

    requestFirebaseToken()
      .then((fcmToken) => {
        if (fcmToken && resData?.sessionId) {
          axiosInstance.post("/auth/store-push-token", { sessionId: resData.sessionId, fcmToken }).catch(() => {});
        }
      })
      .catch(() => {});

    const isGlobalAdmin = decoded?.userType === "global_admin" || decoded?.isGlobalAdmin;
    const targetTenant = decoded?.tenantSlug || localStorage.getItem("x-tenant-slug") || "admin";
    const landingPath = isGlobalAdmin ? "/platform-admin/tenant-management" : `/${targetTenant}/dashboard`;

    toast.success("Welcome back");
    navigate(landingPath, { replace: true });
  }, [navigate, rememberMe, setUser]);

  const handleGoogleCallback = useCallback(async (response) => {
    setLoading(true);
    try {
      const res = await axiosInstance.post("/auth/google", { idToken: response.credential, platform: "web" });
      if (res.status === 200 && res.data?.accessToken) {
        completeAuthSession(res.data);
      } else {
        toast.error("Google sign-in failed");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Google authentication failed");
    } finally {
      setLoading(false);
    }
  }, [completeAuthSession]);

  useEffect(() => {
    const initGoogle = () => {
      if (window.google?.accounts?.id && import.meta.env.VITE_GOOGLE_CLIENT_ID) {
        window.google.accounts.id.initialize({
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
          callback: handleGoogleCallback,
        });
      }
    };
    if (!document.getElementById("google-gsi-script")) {
      const script = document.createElement("script");
      script.id = "google-gsi-script";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = initGoogle;
      document.body.appendChild(script);
    } else {
      initGoogle();
    }
  }, [handleGoogleCallback]);

  const handleGoogleClick = () => {
    if (window.google?.accounts?.id && import.meta.env.VITE_GOOGLE_CLIENT_ID) {
      window.google.accounts.id.prompt();
    } else {
      toast.error("Google SSO is not configured for this environment");
    }
  };

  const handleMicrosoftClick = () => {
    const clientId = import.meta.env.VITE_MICROSOFT_CLIENT_ID;
    if (!clientId) {
      toast.error("Microsoft SSO is not configured for this environment");
      return;
    }
    const tenant = import.meta.env.VITE_MICROSOFT_TENANT_ID || "common";
    const redirectUri = encodeURIComponent(`${window.location.origin}/login`);
    const authUrl =
      `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize` +
      `?client_id=${encodeURIComponent(clientId)}` +
      `&response_type=token&redirect_uri=${redirectUri}` +
      `&scope=${encodeURIComponent("User.Read openid profile email")}`;
    window.location.assign(authUrl);
  };

  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.includes("access_token=")) {
      const params = new URLSearchParams(hash.slice(1));
      const msToken = params.get("access_token");
      if (msToken) {
        window.history.replaceState(null, "", window.location.pathname);
        setLoading(true);
        axiosInstance
          .post("/auth/microsoft", { accessToken: msToken, platform: "web" })
          .then((res) => {
            if (res.status === 200 && res.data?.accessToken) completeAuthSession(res.data);
            else toast.error("Microsoft sign-in failed");
          })
          .catch((err) => toast.error(err.response?.data?.message || "Microsoft authentication failed"))
          .finally(() => setLoading(false));
      }
    }
  }, [completeAuthSession]);

  const handleLogin = async () => {
    if (!workEmail || !password) {
      toast.error("Please enter both email and password");
      return;
    }
    setLoading(true);
    try {
      let deviceUuid = localStorage.getItem("device_uuid");
      if (!deviceUuid) {
        deviceUuid = "web_" + Date.now() + "_" + Math.random().toString(36).substring(2, 11);
        localStorage.setItem("device_uuid", deviceUuid);
      }
      const response = await axiosInstance.post("/auth/login", {
        workEmail,
        password,
        platform: "web",
        deviceUUID: deviceUuid,
      });
      if (response.status === 200 && response.data.accessToken) {
        completeAuthSession(response.data, workEmail);
      } else {
        toast.error("Login failed");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#FBFBFA] dark:bg-[#191919] text-[#1F1F1F] dark:text-[#EDEDED] flex flex-col justify-between px-4 py-6">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5 select-none">
          <div className="h-7 w-7 rounded-md bg-[#191919] dark:bg-[#EDEDED] text-white dark:text-[#191919] flex items-center justify-center text-sm font-bold tracking-tight">
            W
          </div>
          <span className="text-[15px] font-semibold tracking-tight">WorkHub</span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-lg text-[#737373] hover:text-[#1F1F1F] dark:hover:text-[#EDEDED] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
          aria-label="Toggle theme"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Calm Notion-like Centered Auth Column */}
      <section className="w-full max-w-[360px] mx-auto my-auto py-8">
        <div className="mb-6 text-center">
          <h1 className="text-[22px] font-semibold tracking-tight text-[#1F1F1F] dark:text-[#F5F5F5]">
            Log in to WorkHub
          </h1>
          <p className="text-[13px] text-[#737373] dark:text-[#9B9B9B] mt-1">
            Use your corporate account to continue
          </p>
        </div>

        {/* Calm SSO Buttons */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleClick}
            className="w-full h-10 px-3 rounded-lg border border-[#E5E5E3] dark:border-[#2F2F2F] bg-white dark:bg-[#202020] hover:bg-[#F4F4F2] dark:hover:bg-[#282828] text-[13.5px] font-medium flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <GoogleIcon />
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleMicrosoftClick}
            className="w-full h-10 px-3 rounded-lg border border-[#E5E5E3] dark:border-[#2F2F2F] bg-white dark:bg-[#202020] hover:bg-[#F4F4F2] dark:hover:bg-[#282828] text-[13.5px] font-medium flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <MicrosoftIcon />
            <span>Continue with Microsoft</span>
          </button>
        </div>

        {/* Hairline Divider */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#E5E5E3] dark:bg-[#2F2F2F]" />
          <span className="text-[11px] uppercase tracking-wider text-[#8C8C8C]">or</span>
          <div className="h-px flex-1 bg-[#E5E5E3] dark:bg-[#2F2F2F]" />
        </div>

        {/* Email & Password Form */}
        <form
          className="space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            handleLogin();
          }}
        >
          <div>
            <label htmlFor="login-email" className="block text-[12px] font-medium text-[#5C5C5C] dark:text-[#A3A3A3] mb-1">
              Work email
            </label>
            <input
              id="login-email"
              type="email"
              value={workEmail}
              onChange={(e) => setWorkEmail(e.target.value)}
              placeholder="Enter your work email"
              autoComplete="email"
              className="w-full h-10 px-3 rounded-lg border border-[#E5E5E3] dark:border-[#2F2F2F] bg-white dark:bg-[#202020] text-[13.5px] placeholder:text-[#A3A3A3] outline-none focus:border-[#191919] dark:focus:border-[#737373] transition-colors"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="login-password" className="block text-[12px] font-medium text-[#5C5C5C] dark:text-[#A3A3A3]">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-[12px] font-medium text-[#5C5C5C] dark:text-[#A3A3A3] hover:text-[#1F1F1F] dark:hover:text-white underline underline-offset-2 transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                className="w-full h-10 pl-3 pr-9 rounded-lg border border-[#E5E5E3] dark:border-[#2F2F2F] bg-white dark:bg-[#202020] text-[13.5px] placeholder:text-[#A3A3A3] outline-none focus:border-[#191919] dark:focus:border-[#737373] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8C8C8C] hover:text-[#1F1F1F] dark:hover:text-white cursor-pointer"
                tabIndex={-1}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none pt-0.5">
            <input
              id="login-remember"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#D4D4D2] accent-[#191919] dark:accent-white cursor-pointer"
            />
            <span className="text-[12.5px] text-[#737373] dark:text-[#9B9B9B]">Remember me</span>
          </label>

          <button
            id="login-submit"
            type="submit"
            disabled={loading}
            className="w-full h-10 rounded-lg bg-[#191919] hover:bg-[#2F2F2F] dark:bg-[#EDEDED] dark:hover:bg-white text-white dark:text-[#191919] text-[13.5px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <>
                <span className="h-3.5 w-3.5 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              "Continue"
            )}
          </button>
        </form>
      </section>

      <footer className="text-center text-[11.5px] text-[#8C8C8C]">
        WorkHub Enterprise Workspace
      </footer>
    </main>
  );
};

export default Login;
