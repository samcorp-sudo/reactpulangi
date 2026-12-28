import {
  createContext,
  FormEvent,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  Download,
  Eye,
  EyeOff,
  Info,
  LogOut,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  Announcement,
  AnnouncementPriority,
  ApiError,
  ChapterOption,
  Member,
  PendingAccount,
  portalApi,
} from "./portal-api";
import { isValidCallsign } from "./callsign";

const SESSION_TOKEN_KEY = "pulangi-session-token";
type AuthContextValue = {
  user: Member | null;
  token: string | null;
  loading: boolean;
  authNotice: string;
  login: (callsign: string, password: string) => Promise<void>;
  createAccount: (
    callsign: string,
    password: string,
    chapterId: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ token: string; user: Member } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState("");

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const token = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const user = await portalApi.getMember(token);
        if (active) setSession({ token, user });
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
        }
        if (active) {
          setAuthNotice(
            error instanceof ApiError && error.status === 403
              ? error.message
              : error instanceof Error
                ? error.message
                : "Member access could not be checked. Please try again.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  async function login(callsign: string, password: string) {
    const { token } = await portalApi.login(callsign, password);

    try {
      const user = await portalApi.getMember(token);
      setAuthNotice("");
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      setSession({ token, user });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        try {
          await portalApi.logout(token);
        } catch (logoutError) {
          console.error("Could not revoke the unauthorized member session.", logoutError);
        }
      }
      throw error;
    }
  }

  async function createAccount(
    callsign: string,
    password: string,
    chapterId: string,
  ) {
    await portalApi.createAccount(callsign, password, chapterId);
    setAuthNotice(
      "Signup request sent. The selected chapter administrator must approve your member access before you can sign in.",
    );
  }

  async function logout() {
    const token = session?.token;
    if (token) {
      try {
        await portalApi.logout(token);
      } catch (error) {
        setAuthNotice(
          error instanceof Error
            ? error.message
            : "Sign out could not be completed. Please try again.",
        );
        return;
      }
    }
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    setSession(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        token: session?.token ?? null,
        loading,
        authNotice,
        login,
        createAccount,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function InstallAppButton() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallEvent(null);
      setMessage("App installed on this device.");
    };
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  async function install() {
    if (!installEvent) {
      setMessage(
        /iPhone|iPad|iPod/.test(navigator.userAgent)
          ? "Use Share, then Add to Home Screen."
          : "Use your browser menu to install this app.",
      );
      return;
    }
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    setMessage(
      choice.outcome === "accepted"
        ? "App added to your device."
        : "Install dismissed.",
    );
    setInstallEvent(null);
  }
  return (
    <div className="portal-device-actions">
      <button
        type="button"
        className="portal-device-button"
        onClick={() => void install()}
      >
        <Download size={15} /> Install on device
      </button>
      {message && <span role="status">{message}</span>}
    </div>
  );
}

function toApplicationServerKey(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

function PushNotifications({
  member,
  token,
}: {
  member: Member;
  token: string | null;
}) {
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const vapidKey = (
    import.meta as ImportMeta & {
      env?: { VITE_VAPID_PUBLIC_KEY?: string };
    }
  ).env?.VITE_VAPID_PUBLIC_KEY;
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  useEffect(() => {
    if (!supported) return;
    void navigator.serviceWorker
      .ready.then((registration) => registration.pushManager.getSubscription())
      .then(setSubscription)
      .catch(() => setMessage("Notification status could not be checked."));
  }, [supported]);

  async function toggleSubscription() {
    setBusy(true);
    setMessage("");
    try {
      if (!supported)
        throw new Error("Push notifications are not supported in this browser.");
      const registration = await navigator.serviceWorker.ready;
      if (subscription) {
        const response = await fetch("/api/push/subscriptions", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token ?? ""}`,
          },
          body: JSON.stringify({
            memberId: member.id,
            subscription: subscription.toJSON(),
          }),
        });
        if (!response.ok)
          throw new Error("Could not update notification settings on the group service.");
        await subscription.unsubscribe();
        setSubscription(null);
        setMessage("Push notifications are off.");
      } else {
        if (!vapidKey)
          throw new Error("Push notifications are not configured by the group admin yet.");
        const permission =
          Notification.permission === "granted"
            ? "granted"
            : await Notification.requestPermission();
        if (permission !== "granted")
          throw new Error("Allow notifications in your browser settings to continue.");
        const nextSubscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: toApplicationServerKey(vapidKey),
        });
        const response = await fetch("/api/push/subscriptions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token ?? ""}`,
          },
          body: JSON.stringify({
            memberId: member.id,
            subscription: nextSubscription.toJSON(),
          }),
        });
        if (!response.ok) {
          await nextSubscription.unsubscribe();
          throw new Error("Could not save your notification settings on the group service.");
        }
        setSubscription(nextSubscription);
        setMessage("Push notifications are on.");
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Notification settings could not be updated.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="portal-device-actions">
      <button
        type="button"
        className="portal-device-button"
        onClick={() => void toggleSubscription()}
        disabled={busy || !supported || (!subscription && !vapidKey)}
      >
        <Bell size={15} />
        {busy
          ? "Updating…"
          : subscription
            ? "Turn off push notifications"
            : "Enable push notifications"}
      </button>
      {!vapidKey && <span>Push needs a VAPID key and group push API.</span>}
      {message && <span role="status">{message}</span>}
    </div>
  );
}

function LoginView() {
  const { login, createAccount, loading: authLoading, authNotice } = useAuth();
  const callsignInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [callsign, setCallsign] = useState("");
  const [password, setPassword] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [chapters, setChapters] = useState<ChapterOption[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [chaptersError, setChaptersError] = useState("");
  const [chaptersLoaded, setChaptersLoaded] = useState(false);
  const [chapterLoadRetry, setChapterLoadRetry] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{
    callsign?: string;
    password?: string;
    chapter?: string;
    form?: string;
  }>({});
  const [loading, setLoading] = useState(false);
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    callsignInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (mode !== "signUp" || chaptersLoaded) return;
    let active = true;
    setChaptersLoading(true);
    setChaptersError("");
    portalApi
      .getChapters()
      .then((activeChapters) => {
        if (active) {
          setChapters(activeChapters);
          setChaptersLoaded(true);
          if (!activeChapters.length) {
            setChaptersError(
              "There are no active chapters available for signup yet.",
            );
          }
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setChaptersError(
            error instanceof Error
              ? error.message
              : "Could not load available chapters.",
          );
        }
      })
      .finally(() => {
        if (active) setChaptersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, chaptersLoaded, chapterLoadRetry]);

  function validate() {
    const next: typeof errors = {};
    if (!isValidCallsign(callsign)) {
      next.callsign = "Use 2–10 letters, numbers, hyphens, or slashes.";
    }
    if (!password) next.password = "Enter your password.";
    else if (mode === "signUp" && password.length < 8) {
      next.password = "Use at least 8 characters.";
    }
    if (mode === "signUp" && !chapterId) {
      next.chapter = "Choose the chapter where you want to join.";
    }
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setLoading(true);
    setErrors({});
    try {
      if (mode === "signUp") {
        await createAccount(
          callsign.trim().toUpperCase(),
          password,
          chapterId,
        );
        setMode("signIn");
        setPassword("");
      } else {
        await login(callsign.trim().toUpperCase(), password);
      }
    } catch (error) {
      setErrors({
        form:
          error instanceof ApiError
            ? error.message
            : "Sign-in failed. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="portal-login-page">
      <section className="portal-login-card" aria-labelledby="login-heading">
        <div className="portal-login-brand">
          <img src="/react-logo.jpg" alt="" />
          <span><strong>REACT Philippines</strong><small>MEMBER PORTAL</small></span>
        </div>
        <div className="portal-login-heading">
          <span className="portal-eyebrow">MEMBER ACCESS</span>
          <h1 id="login-heading">
            {mode === "signIn" ? "Welcome back." : "Create your account."}
          </h1>
          <p className="portal-login-sub">
            {mode === "signIn"
              ? "Sign in with your member callsign and password."
              : "Choose a callsign and password to request member access."}
          </p>
        </div>
        {authNotice && (
          <p className="portal-login-notice" role="status">
            {authNotice}
          </p>
        )}

        <form className="portal-form" onSubmit={handleSubmit} noValidate>
          <div className="portal-field">
            <label htmlFor="portal-callsign">Callsign</label>
            <input
              ref={callsignInputRef}
              id="portal-callsign"
              name="callsign"
              type="text"
              autoComplete="username"
              autoCapitalize="characters"
              maxLength={10}
              value={callsign}
              onChange={(event) => {
                setCallsign(event.target.value.toUpperCase());
                if (attempted)
                  setErrors((current) => ({
                    ...current,
                    callsign: undefined,
                    form: undefined,
                  }));
              }}
              aria-invalid={Boolean(errors.callsign)}
              aria-describedby={errors.callsign ? "callsign-error" : undefined}
              placeholder="e.g. REACT-01"
              required
            />
            {errors.callsign && (
              <span
                className="portal-error"
                id="callsign-error"
                aria-live="polite"
              >
                {errors.callsign}
              </span>
            )}
          </div>

          <div className="portal-field">
            <label htmlFor="portal-password">Password</label>
            <div className="portal-password-wrap">
              <input
                id="portal-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (attempted)
                    setErrors((current) => ({
                      ...current,
                      password: undefined,
                      form: undefined,
                    }));
                }}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "password-error" : undefined
                }
                placeholder={
                  mode === "signUp"
                    ? "At least 8 characters"
                    : "Enter password"
                }
                required
              />
              <button
                className="portal-icon-button"
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.password && (
              <span
                className="portal-error"
                id="password-error"
                aria-live="polite"
              >
                {errors.password}
              </span>
            )}
          </div>

          {mode === "signUp" && (
            <div className="portal-field">
              <label htmlFor="portal-chapter">Chapter</label>
              {chaptersLoading ? (
                <p className="chapter-signup-status" role="status">
                  Loading active chapters…
                </p>
              ) : chaptersError ? (
                <>
                  <p className="chapter-signup-error" role="alert">
                    {chaptersError}
                  </p>
                  <button
                    className="portal-text-button"
                    type="button"
                    onClick={() => {
                      setChaptersLoaded(false);
                      setChapterLoadRetry((current) => current + 1);
                    }}
                  >
                    Try loading chapters again
                  </button>
                </>
              ) : (
                <>
                  <select
                    id="portal-chapter"
                    value={chapterId}
                    onChange={(event) => {
                      setChapterId(event.target.value);
                      setErrors((current) => ({
                        ...current,
                        chapter: undefined,
                        form: undefined,
                      }));
                    }}
                    aria-invalid={Boolean(errors.chapter)}
                    aria-describedby={
                      errors.chapter ? "chapter-error" : "chapter-help"
                    }
                    required
                  >
                    <option value="">Choose your chapter</option>
                    {chapters.map((chapter) => (
                      <option key={chapter.id} value={chapter.id}>
                        {chapter.regionCode} · {chapter.name}
                      </option>
                    ))}
                  </select>
                  <span className="chapter-signup-status" id="chapter-help">
                    This chapter's admin will review your signup.
                  </span>
                </>
              )}
              {errors.chapter && (
                <span
                  className="portal-error"
                  id="chapter-error"
                  aria-live="polite"
                >
                  {errors.chapter}
                </span>
              )}
            </div>
          )}

          {errors.form && (
            <p className="portal-form-error" role="alert">
              <AlertTriangle size={15} />
              {errors.form}
            </p>
          )}

          <button
            className="portal-submit"
            type="submit"
            disabled={
              loading ||
              authLoading ||
              (mode === "signUp" &&
                (chaptersLoading || Boolean(chaptersError) || !chapters.length))
            }
          >
            {loading || authLoading ? (
              <>
                <span className="portal-spinner" aria-hidden="true" />
                {mode === "signIn" ? "Signing in…" : "Creating account…"}
              </>
            ) : (
              mode === "signIn" ? "Sign in" : "Create account"
            )}
          </button>
        </form>

        <a className="portal-contact" href="/#connect">
          Forgot credentials? Contact Group Admin
        </a>
        <button
          className="portal-mode-switch"
          type="button"
          onClick={() => {
            setMode((current) =>
              current === "signIn" ? "signUp" : "signIn",
            );
            setErrors({});
            setAttempted(false);
          }}
        >
          {mode === "signIn"
            ? <><span>New to the member portal?</span> Create an account</>
            : <><span>Already registered?</span> Sign in</>}
        </button>
        <InstallAppButton />
      </section>
    </main>
  );
}

function LoadingSkeleton() {
  return (
    <div
      className="announcement-skeleton"
      aria-label="Loading announcements"
      aria-busy="true"
    >
      {[1, 2, 3].map((item) => (
        <div className="skeleton-card" key={item}>
          <span />
          <div>
            <i />
            <i />
            <i />
          </div>
        </div>
      ))}
    </div>
  );
}

function AnnouncementCard({
  item,
  officer,
  onPin,
}: {
  item: Announcement;
  officer: boolean;
  onPin: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  async function togglePin() {
    setPinBusy(true);
    await onPin(item.id);
    setPinBusy(false);
  }
  return (
    <article
      className={`announcement-card${item.unread ? " is-unread" : ""}${item.pinned ? " is-pinned" : ""}`}
    >
      <div className="announcement-card-top">
        {item.pinned && (
          <span className="pinned-label">
            <Pin size={13} />
            Pinned
          </span>
        )}
        <span
          className={`priority-badge priority-${item.priority.toLowerCase()}`}
        >
          {item.priority === "Urgent" ? (
            <AlertTriangle size={14} aria-hidden="true" />
          ) : (
            <Info size={14} aria-hidden="true" />
          )}
          {item.priority}
        </span>
        {item.unread && <span className="unread-label">Unread</span>}
      </div>
      <div className="announcement-heading">
        <h3>{item.title}</h3>
        <time>{item.timestamp}</time>
      </div>
      <div className="announcement-author">
        <span className="author-avatar">{item.author.slice(0, 2)}</span>
        <span>
          <strong>{item.author}</strong>
          <small>{item.role}</small>
        </span>
      </div>
      <p className={`announcement-body${expanded ? " is-expanded" : ""}`}>
        {item.body}
      </p>
      <div className="announcement-actions">
        <button
          className="portal-text-button"
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Show less" : "Read more"}
        </button>
        {officer && (
          <button
            className="portal-text-button pin-action"
            type="button"
            disabled={pinBusy}
            onClick={togglePin}
          >
            {item.pinned ? <PinOff size={14} /> : <Pin size={14} />}
            {item.pinned ? "Unpin" : "Pin"}
          </button>
        )}
      </div>
    </article>
  );
}

function AdminWorkspace({
  announcements,
  token,
  canManageAnnouncements,
  onCreate,
  onPin,
  onDelete,
}: {
  announcements: Announcement[];
  token: string | null;
  canManageAnnouncements: boolean;
  onCreate: (
    title: string,
    body: string,
    priority: AnnouncementPriority,
  ) => Promise<void>;
  onPin: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<AnnouncementPriority>("General");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [pendingAccounts, setPendingAccounts] = useState<PendingAccount[]>([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [pendingError, setPendingError] = useState("");
  const [pendingReload, setPendingReload] = useState(0);
  const [memberIds, setMemberIds] = useState<Record<string, string>>({});
  const [approvingCallsign, setApprovingCallsign] = useState<string | null>(
    null,
  );
  const [approvalError, setApprovalError] = useState("");
  const [approvalNotice, setApprovalNotice] = useState("");

  useEffect(() => {
    let active = true;
    setPendingLoading(true);
    setPendingError("");
    portalApi
      .getPendingAccounts(token ?? "")
      .then((accounts) => {
        if (active) setPendingAccounts(accounts);
      })
      .catch((error: unknown) => {
        if (active) {
          setPendingError(
            error instanceof Error
              ? error.message
              : "Could not load pending accounts.",
          );
        }
      })
      .finally(() => {
        if (active) setPendingLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, pendingReload]);

  async function approveAccount(account: PendingAccount) {
    const memberId = memberIds[account.callsign]?.trim().toUpperCase();
    if (!memberId) {
      setApprovalError("Enter a unique member ID before approving.");
      setApprovalNotice("");
      return;
    }

    setApprovingCallsign(account.callsign);
    setApprovalError("");
    setApprovalNotice("");
    try {
      const approved = await portalApi.approvePendingAccount(
        token ?? "",
        account.callsign,
        memberId,
      );
      setPendingAccounts((current) =>
        current.filter((pending) => pending.callsign !== account.callsign),
      );
      setApprovalNotice(
        `${approved.callsign} approved as ${approved.id} with Responder access.`,
      );
    } catch (error) {
      setApprovalError(
        error instanceof Error ? error.message : "Could not approve account.",
      );
    } finally {
      setApprovingCallsign(null);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    try {
      await onCreate(title.trim(), body.trim(), priority);
      setTitle("");
      setBody("");
      setPriority("General");
      setNotice("Announcement published.");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not publish announcement.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: Announcement) {
    if (!window.confirm(`Remove “${item.title}” from active announcements?`))
      return;
    setNotice("");
    try {
      await onDelete(item.id);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not remove announcement.",
      );
    }
  }

  return (
    <section className="admin-workspace" aria-labelledby="admin-title">
      <div className="admin-workspace-heading">
        <span className="portal-eyebrow">ADMINISTRATION</span>
        <h1 id="admin-title">Admin tools</h1>
        <p>
          {canManageAnnouncements
            ? "Approve member access and manage REACT Philippines announcements."
            : "Review signup requests for your assigned chapter."}
        </p>
      </div>
      <section
        className="pending-approvals"
        aria-labelledby="pending-accounts-heading"
      >
        <div className="admin-manage-heading">
          <div>
            <span className="portal-eyebrow">MEMBER ACCESS</span>
            <h2 id="pending-accounts-heading">
              Pending accounts <span>{pendingAccounts.length}</span>
            </h2>
          </div>
          <button
            type="button"
            className="portal-refresh"
            onClick={() => setPendingReload((current) => current + 1)}
            disabled={pendingLoading}
          >
            <RefreshCw
              size={14}
              className={pendingLoading ? "refreshing" : ""}
            />
            Refresh
          </button>
        </div>
        <p className="pending-approval-help">
          Enter a unique member ID for each signup. Approved accounts receive
          Responder access.
        </p>
        {pendingError ? (
          <div className="feed-error" role="alert">
            <AlertTriangle size={19} />
            <p>{pendingError}</p>
            <button
              type="button"
              onClick={() => setPendingReload((current) => current + 1)}
            >
              Try again
            </button>
          </div>
        ) : pendingLoading ? (
          <p className="pending-approval-status" role="status">
            Loading pending accounts…
          </p>
        ) : pendingAccounts.length === 0 ? (
          <div className="feed-empty">
            <ShieldCheck size={21} />
            <h3>No accounts waiting for approval.</h3>
            <p>New callsign registrations will appear here.</p>
          </div>
        ) : (
          <div className="pending-account-list">
            {pendingAccounts.map((account) => (
              <article
                className="pending-account-row"
                key={account.callsign}
              >
                <div className="pending-account-info">
                  <h3>{account.callsign}</h3>
                  {account.chapterName && (
                    <p className="pending-account-chapter">
                      {account.regionName} ({account.regionCode}) ·{" "}
                      {account.chapterName}
                    </p>
                  )}
                  <p>
                    Registered{" "}
                    <time dateTime={account.createdAt}>
                      {new Date(account.createdAt).toLocaleDateString()}
                    </time>
                  </p>
                </div>
                <div className="pending-account-actions">
                  <label className="pending-member-id">
                    <span>Member ID</span>
                    <input
                      value={memberIds[account.callsign] ?? ""}
                      onChange={(event) =>
                        setMemberIds((current) => ({
                          ...current,
                          [account.callsign]: event.target.value.toUpperCase(),
                        }))
                      }
                      maxLength={32}
                      placeholder="e.g. RPH-002"
                      autoComplete="off"
                      disabled={approvingCallsign !== null}
                    />
                  </label>
                  <button
                    className="admin-publish-button"
                    type="button"
                    onClick={() => void approveAccount(account)}
                    disabled={
                      approvingCallsign !== null ||
                      !memberIds[account.callsign]?.trim()
                    }
                  >
                    {approvingCallsign === account.callsign
                      ? "Approving…"
                      : "Approve"}
                    <Check size={15} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        {approvalError && (
          <p className="pending-approval-message is-error" role="alert">
            {approvalError}
          </p>
        )}
        {approvalNotice && (
          <p className="pending-approval-message" role="status">
            {approvalNotice}
          </p>
        )}
      </section>
      {canManageAnnouncements && (
        <>
      <form className="admin-publish-form" onSubmit={publish}>
        <div className="admin-form-heading">
          <div>
            <Plus size={17} />
            <h2>New announcement</h2>
          </div>
          <span>Visible to all members</span>
        </div>
        <label htmlFor="announcement-title">Title</label>
        <input
          id="announcement-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          required
          placeholder="Enter a clear, brief title"
        />
        <div className="admin-form-row">
          <div>
            <label htmlFor="announcement-priority">Priority</label>
            <select
              id="announcement-priority"
              value={priority}
              onChange={(event) =>
                setPriority(event.target.value as AnnouncementPriority)
              }
            >
              <option>General</option>
              <option>Urgent</option>
            </select>
          </div>
          <span className="admin-title-limit">{title.length}/120</span>
        </div>
        <label htmlFor="announcement-body">Message</label>
        <textarea
          id="announcement-body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={5}
          maxLength={1200}
          required
          placeholder="Share verified details and any actions members should take."
        />
        <div className="admin-form-footer">
          <span>{body.length}/1200 characters</span>
          <button
            className="admin-publish-button"
            type="submit"
            disabled={saving}
          >
            {saving ? "Publishing…" : "Publish announcement"}{" "}
            <ArrowRight size={15} />
          </button>
        </div>
      </form>
      {notice && (
        <p className="admin-notice" role="status">
          {notice}
        </p>
      )}
      <div className="admin-manage-heading">
        <div>
          <span className="portal-eyebrow">ACTIVE NOTICES</span>
          <h2>
            Manage announcements <span>{announcements.length}</span>
          </h2>
        </div>
      </div>
      {announcements.length === 0 ? (
        <div className="feed-empty">
          <Bell size={21} />
          <h3>No active announcements.</h3>
          <p>Published notices will appear here.</p>
        </div>
      ) : (
        <div className="admin-announcement-list">
          {announcements.map((item) => (
            <article className="admin-announcement-row" key={item.id}>
              <div className="admin-announcement-info">
                <span
                  className={`priority-badge priority-${item.priority.toLowerCase()}`}
                >
                  {item.priority === "Urgent" ? (
                    <AlertTriangle size={14} />
                  ) : (
                    <Info size={14} />
                  )}
                  {item.priority}
                </span>
                <h3>{item.title}</h3>
                <p>
                  {item.timestamp} · {item.author}
                </p>
              </div>
              <div className="admin-announcement-actions">
                <button
                  type="button"
                  className="admin-row-button"
                  onClick={() => void onPin(item.id)}
                >
                  <span>
                    {item.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                  </span>
                  {item.pinned ? "Unpin" : "Pin"}
                </button>
                <button
                  type="button"
                  className="admin-row-button danger"
                  onClick={() => void remove(item)}
                >
                  <Trash2 size={14} />
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
        </>
      )}
    </section>
  );
}

function DashboardView() {
  const { user, token, logout } = useAuth();
  const feedHeadingRef = useRef<HTMLHeadingElement>(null);
  const logoutButtonRef = useRef<HTMLButtonElement>(null);
  const cancelLogoutRef = useRef<HTMLButtonElement>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [filter, setFilter] = useState<"All" | "Urgent" | "General">("All");
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState("");
  const [actionError, setActionError] = useState("");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [workspace, setWorkspace] = useState<"announcements" | "admin">(
    "announcements",
  );
  const refreshId = useRef(0);

  useEffect(() => {
    feedHeadingRef.current?.focus();
  }, []);
  useEffect(() => {
    if (showLogoutConfirm) cancelLogoutRef.current?.focus();
  }, [showLogoutConfirm]);
  useEffect(() => {
    if (!showLogoutConfirm) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancelLogout();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [showLogoutConfirm]);

  async function loadFeed() {
    const id = ++refreshId.current;
    setLoading(true);
    setFeedError("");
    try {
      const result = await portalApi.getAnnouncements(token ?? "");
      if (id === refreshId.current) setAnnouncements(result);
    } catch (error) {
      if (id === refreshId.current)
        setFeedError(
          error instanceof ApiError
            ? error.message
            : "Unable to load announcements.",
        );
    } finally {
      if (id === refreshId.current) setLoading(false);
    }
  }
  useEffect(() => {
    void loadFeed();
  }, []);

  const unreadCount = announcements.filter((item) => item.unread).length;
  const filtered = announcements
    .filter((item) => filter === "All" || item.priority === filter)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));

  async function markAllRead() {
    const previous = announcements;
    setAnnouncements((current) =>
      current.map((item) => ({ ...item, unread: false })),
    );
    setActionError("");
    try {
      await portalApi.markAllRead(token ?? "");
    } catch (error) {
      setAnnouncements(previous);
      setActionError(
        error instanceof ApiError
          ? error.message
          : "Could not update read status.",
      );
    }
  }

  async function togglePinned(id: string) {
    const previous = announcements;
    const target = announcements.find((item) => item.id === id);
    if (!target) return;
    const nextPinned = !target.pinned;
    setAnnouncements((current) =>
      current.map((item) =>
        item.id === id ? { ...item, pinned: nextPinned } : item,
      ),
    );
    setActionError("");
    try {
      await portalApi.setPinned(token ?? "", id, nextPinned);
    } catch (error) {
      setAnnouncements(previous);
      setActionError(
        error instanceof ApiError
          ? error.message
          : "Could not update pin status.",
      );
    }
  }

  async function createAnnouncement(
    title: string,
    body: string,
    priority: AnnouncementPriority,
  ) {
    const result = await portalApi.createAnnouncement(token ?? "", {
      title,
      body,
      priority,
    });
    setAnnouncements((current) => [result, ...current]);
  }

  async function deleteAnnouncement(id: string) {
    const previous = announcements;
    setAnnouncements((current) => current.filter((item) => item.id !== id));
    try {
      await portalApi.deleteAnnouncement(token ?? "", id);
    } catch (error) {
      setAnnouncements(previous);
      throw error;
    }
  }

  function handleLogout() {
    setShowLogoutConfirm(true);
  }
  function cancelLogout() {
    setShowLogoutConfirm(false);
    window.requestAnimationFrame(() => logoutButtonRef.current?.focus());
  }

  return (
    <main className="portal-dashboard-page">
      <header className="portal-topbar">
        <a
          className="portal-topbar-brand"
          href="/"
          aria-label="REACT Philippines home"
        >
          <img className="portal-topbar-logo" src="/react-logo.jpg" alt="" />
          <span>REACT Philippines</span>
        </a>
        <div className="portal-member-controls">
          <span className="portal-member-id">
            Signed in as <strong>{user?.callsign}</strong>
          </span>
          <span className="portal-role-badge">{user?.role}</span>
          <button
            ref={logoutButtonRef}
            type="button"
            className="portal-logout"
            onClick={handleLogout}
          >
            <LogOut size={15} />
            <span>Log out</span>
          </button>
        </div>
      </header>
      <div className="portal-dashboard-layout">
        <aside className="portal-sidebar" aria-label="Member dashboard sidebar">
          <div className="portal-sidebar-nav">
            <span className="portal-eyebrow">MEMBER MENU</span>
            <button
              className={workspace === "announcements" ? "is-current" : ""}
              type="button"
              onClick={() => setWorkspace("announcements")}
            >
              <Bell size={15} />
              Announcements
            </button>
            {(user?.role === "Admin" || user?.role === "ChapterAdmin") && (
              <button
                className={workspace === "admin" ? "is-current" : ""}
                type="button"
                onClick={() => setWorkspace("admin")}
              >
                <ShieldCheck size={15} />
                Admin tools
              </button>
            )}
          </div>
          <div
            className="portal-sidebar-counts"
            aria-label="Announcement counts"
          >
            <div className="portal-sidebar-count">
              <span>Active announcements</span>
              <strong>{loading ? "—" : announcements.length}</strong>
              <small>Current group notices</small>
            </div>
            <div className="portal-sidebar-count">
              <span>Unread announcements</span>
              <strong>{loading ? "—" : unreadCount}</strong>
              <small>
                {unreadCount ? "Need your review" : "You are all caught up"}
              </small>
            </div>
          </div>
          <div className="portal-sidebar-tools">
            <span className="portal-eyebrow">DEVICE SETTINGS</span>
            <InstallAppButton />
            {user && <PushNotifications member={user} token={token} />}
          </div>
          <div className="portal-sidebar-note">
            <ShieldCheck size={16} />
            <p>
              Follow confirmed updates and current guidance from local
              authorities.
            </p>
          </div>
        </aside>
        <div className="portal-dashboard-content" id="portal-main">
          {workspace === "admin" &&
          (user?.role === "Admin" || user?.role === "ChapterAdmin") ? (
            <AdminWorkspace
              announcements={announcements}
              token={token}
              canManageAnnouncements={user.role === "Admin"}
              onCreate={createAnnouncement}
              onPin={togglePinned}
              onDelete={deleteAnnouncement}
            />
          ) : (
            <>
              <section
                className="announcement-section"
                aria-labelledby="announcements-heading"
              >
                <div className="feed-heading-row">
                  <div>
                    <span className="portal-eyebrow">GROUP UPDATES</span>
                    <h2
                      id="announcements-heading"
                      ref={feedHeadingRef}
                      tabIndex={-1}
                    >
                      {loading
                        ? "Loading announcements"
                        : `${announcements.length} active announcement${announcements.length === 1 ? "" : "s"}`}
                    </h2>
                  </div>
                  <div className="feed-controls">
                    <div className="feed-action-buttons">
                      <button
                        className="portal-refresh"
                        type="button"
                        onClick={() => void loadFeed()}
                        disabled={loading}
                      >
                        <RefreshCw
                          size={15}
                          className={loading ? "refreshing" : ""}
                        />
                        Refresh
                      </button>
                      <button
                        className="mark-read-button"
                        type="button"
                        onClick={() => void markAllRead()}
                        disabled={loading || unreadCount === 0}
                      >
                        <Check size={15} />
                        Mark all as read
                      </button>
                    </div>
                    <div
                      className="feed-filters"
                      role="group"
                      aria-label="Filter announcements"
                    >
                      {(["All", "Urgent", "General"] as const).map((option) => (
                        <button
                          type="button"
                          key={option}
                          className={filter === option ? "selected" : ""}
                          aria-pressed={filter === option}
                          onClick={() => setFilter(option)}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                {actionError && (
                  <p className="portal-inline-alert" role="status">
                    <AlertTriangle size={15} />
                    {actionError}
                  </p>
                )}
                {loading ? (
                  <LoadingSkeleton />
                ) : feedError ? (
                  <div className="feed-error" role="alert">
                    <AlertTriangle size={19} />
                    <p>{feedError}</p>
                    <button type="button" onClick={() => void loadFeed()}>
                      Try again
                    </button>
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="feed-empty">
                    <Bell size={21} />
                    <h3>No active announcements.</h3>
                    <p>Check back later.</p>
                  </div>
                ) : (
                  <div className="announcement-list">
                    {filtered.map((item) => (
                      <AnnouncementCard
                        key={item.id}
                        item={item}
                        officer={user?.role === "Admin"}
                        onPin={togglePinned}
                      />
                    ))}
                  </div>
                )}
              </section>
              <footer className="portal-dashboard-footer">
                <span>
                  <ShieldCheck size={15} />
                  For urgent situations, follow official local authority
                  instructions.
                </span>
                <span>REACT Philippines · Member portal</span>
              </footer>
            </>
          )}
        </div>
      </div>
      {showLogoutConfirm && (
        <div
          className="portal-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) cancelLogout();
          }}
        >
          <section
            className="portal-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            aria-describedby="logout-description"
          >
            <span className="portal-confirm-icon">
              <LogOut size={18} />
            </span>
            <h2 id="logout-title">Sign out of the member portal?</h2>
            <p id="logout-description">
              You will need your member credentials to sign in again.
            </p>
            <div className="portal-confirm-actions">
              <button
                ref={cancelLogoutRef}
                className="portal-cancel-button"
                type="button"
                onClick={cancelLogout}
              >
                Stay signed in
              </button>
              <button
                className="portal-confirm-button"
                type="button"
                onClick={logout}
              >
                Sign out
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default function Portal() {
  return (
    <AuthProvider>
      <PortalRouter />
    </AuthProvider>
  );
}

function PortalRouter() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <main className="portal-login-page">
        <p role="status">Checking member access…</p>
      </main>
    );
  }
  return user ? <DashboardView /> : <LoginView />;
}
