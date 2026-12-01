import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { Shield, Mail, Lock, Eye, EyeOff, ArrowRight } from "lucide-react";
import toast from "react-hot-toast";
import axiosInstance from "../api/axiosInstance";
import { useAuth } from "../context/authProvider.jsx";

export default function PlatformAdminLogin() {
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    const trimmedId = identifier.trim();
    if (!trimmedId || !password) {
      setErrorMsg("Enter both your platform email or username and password.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await axiosInstance.post("/platform/auth/login", {
        username: trimmedId,
        email: trimmedId,
        password,
      });

      const accessToken = response.data?.accessToken || response.data?.data?.accessToken;
      const refreshToken = response.data?.refreshToken;

      if (!accessToken) {
        throw new Error("Platform authentication did not return an access token.");
      }

      const decoded = jwtDecode(accessToken);
      localStorage.setItem("auth_token", accessToken);
      if (refreshToken) {
        localStorage.setItem("refresh_token", refreshToken);
      }
      localStorage.removeItem("x-tenant-id");
      localStorage.removeItem("x-tenant-slug");

      setUser(decoded);
      toast.success("Signed in to Platform Control Plane");
      navigate("/platform-admin/tenant-management", { replace: true });
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Unable to sign in to Platform Control Plane.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center px-4 py-6">
      <div className="w-full max-w-md bg-surface border border-hairline rounded-xl shadow-lg p-5 space-y-4">
        <div className="flex items-center gap-3 border-b border-hairline pb-3">
          <div className="h-9 w-9 rounded-lg bg-accent/15 text-accent flex items-center justify-center shrink-0">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-ink leading-tight">
              Platform Control Plane
            </h1>
            <p className="text-xs text-ink-muted">
              Sign in with your platform operator credentials
            </p>
          </div>
        </div>

        <p className="text-[11px] text-ink-muted">* Required fields</p>

        {errorMsg && (
          <div
            role="alert"
            className="text-xs text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <div className="space-y-1">
            <label htmlFor="platform-identifier" className="block text-xs font-medium text-ink">
              Email or Username <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="platform-identifier"
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter platform email or username"
                className="w-full pl-9 pr-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="platform-password" className="block text-xs font-medium text-ink">
              Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="platform-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-9 pr-9 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink p-0.5"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-accent text-white text-sm font-medium hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
          >
            <span>{submitting ? "Signing in..." : "Sign in to Control Plane"}</span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="pt-2 border-t border-hairline flex items-center justify-between text-xs text-ink-muted">
          <span>Looking for a tenant workspace?</span>
          <Link to="/login" className="text-accent hover:underline font-medium">
            Workspace Login
          </Link>
        </div>
      </div>
    </div>
  );
}
