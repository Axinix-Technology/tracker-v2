import { useState } from "react";
import { Search, Bell, Menu, Moon, Sun, KeyRound, LogOut, User, Sparkles } from "lucide-react";
import { useAuth } from "../context/authProvider";
import { useTheme } from "../context/themeProvider";
import NotificationDrawer from "../components/Static/NotificationDrawer.jsx";
import ProfileImage from "../components/Common/ProfileImage.jsx";
import { useUserProfile } from "../hooks/useUserProfile.js";
import { useNotification } from "../context/notificationProvider.jsx";
import { useNavigate } from "react-router-dom";
import ChangePasswordModal from "../components/Common/ChangePasswordModal.jsx";
import { triggerReleaseNotesModal, getLatestRelease } from "../services/releaseNotesService";

const TopNavBar = ({ onToggleSidebar, sidebarOpen }) => {
  const { user, logout } = useAuth();
  const { profileImage, roleName, userName } = useUserProfile();
  const { theme, toggleTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const { unReadCount } = useNotification();
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (query.trim()) {
      const tenantSlug = localStorage.getItem("x-tenant-slug") || "admin";
      navigate(`/${tenantSlug}/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  return (
    <header
      className="sticky top-0 z-20 flex items-center justify-between gap-3 flex-shrink-0 px-4 sm:px-6 h-[60px] border-b"
      style={{
        backgroundColor: theme === "dark" ? "#07191B" : "#EFF5F5",
        borderColor: theme === "dark" ? "#1C3D41" : "#DCE7E8",
      }}
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0 border transition-colors cursor-pointer"
          style={{
            borderColor: theme === "dark" ? "#29A2AB" : "#12747C",
            color: theme === "dark" ? "#ECF6F6" : "#0E2224",
            backgroundColor: theme === "dark" ? "#0D2528" : "#FFFFFF",
          }}
          aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        >
          <Menu className="h-4 w-4" />
        </button>

        <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center flex-1 max-w-md relative">
          <Search className="h-4 w-4 absolute left-3.5 text-ink-subtle pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Anything..."
            className="w-full h-10 pl-10 pr-4 rounded-full text-sm bg-surface text-ink placeholder:text-ink-subtle border focus:outline-none transition-colors"
            style={{
              borderColor: theme === "dark" ? "#1C3D41" : "#DCE7E8",
            }}
          />
        </form>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">

        <button
          type="button"
          onClick={toggleTheme}
          className="tracker-btn-ghost p-2"
          aria-label="Toggle theme"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Hidden for now: No J.A.R.V.I.S inside WorkHub
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', altKey: true, ctrlKey: true }));
          }}
          className="jarvis-topbar-btn mr-1"
          title="Open Jarvis AI Assistant (Alt + Ctrl + J)"
          aria-label="Jarvis AI Assistant"
        >
          <Sparkles className="h-3.5 w-3.5 text-cyan-500 animate-pulse" />
          <span className="hidden sm:inline">Jarvis</span>
          <span className="hidden lg:inline text-[9px] opacity-70 font-mono">Alt+Ctrl+J</span>
        </button>
        */}

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="relative tracker-btn-ghost p-2"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          {unReadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 h-2 w-2 bg-tracker-danger rounded-full ring-2 ring-surface animate-pulse" />
          )}
        </button>

        <div className="h-6 w-px bg-hairline-soft hidden sm:block" />

        <div className="relative">
          <div
            onClick={() => setProfileMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 pl-1 cursor-pointer select-none group"
          >
            <div className="text-right hidden md:block">
              <p className="text-sm font-medium leading-none text-ink group-hover:text-[var(--module-accent)] transition-colors">
                {userName || user?.name || user?.firstName || "Guest"}
              </p>
              <p className="text-[11px] text-ink-subtle mt-0.5 capitalize">{roleName || "Employee"}</p>
            </div>
            <div className="h-9 w-9 rounded-full overflow-hidden ring-2 ring-hairline group-hover:ring-accent transition-all">
              <ProfileImage
                profileImage={profileImage}
                firstName={(userName || user?.name || user?.firstName || "")?.split(" ")[0]}
                lastName={(userName || user?.name || user?.lastName || "")?.split(" ").slice(1).join(" ")}
                size="sm"
                className="w-full h-full"
              />
            </div>
          </div>

          {/* Profile Dropdown */}
          {profileMenuOpen && (
            <>
              {/* Click-away overlay */}
              <div
                className="fixed inset-0 z-30"
                onClick={() => setProfileMenuOpen(false)}
              />
              <div className="absolute right-0 top-full mt-1.5 w-48 bg-[var(--tracker-surface)] border border-[var(--tracker-border)] rounded-[8px] py-1 z-40 select-none animate-fade-in">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    const tenantSlug = localStorage.getItem("x-tenant-slug") || user?.tenantSlug || "admin";
                    navigate(`/${tenantSlug}/profile`);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)] flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <User className="h-3.5 w-3.5 text-[var(--tracker-ink-subtle)]" />
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setChangePasswordOpen(true);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-1)] flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[var(--tracker-ink-subtle)]" />
                  Edit Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    triggerReleaseNotesModal();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold hover:bg-[var(--tracker-surface-1)] flex items-center gap-2 transition-colors cursor-pointer"
                  style={{ color: "var(--brand-solid, #6c3de8)" }}
                >
                  <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--brand-solid, #6c3de8)" }} />
                  What&apos;s New (v{getLatestRelease()?.version || '3.1.8'})
                </button>
                <div className="h-px bg-[var(--tracker-border)] my-1" />
                <button
                  type="button"
                  onClick={async () => {
                    setProfileMenuOpen(false);
                    await logout();
                    navigate("/login");
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-semibold hover:bg-[var(--tracker-surface-1)] flex items-center gap-2 transition-colors cursor-pointer"
                  style={{ color: "var(--tracker-danger)" }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {isOpen && <NotificationDrawer isOpen={isOpen} setIsOpen={setIsOpen} />}

      {/* Change Password Dialog */}
      <ChangePasswordModal
        isOpen={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
      />
    </header>
  );
};

export default TopNavBar;
