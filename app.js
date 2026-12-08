import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

const DEVELOPER_EMAILS = [
  "ahmedmamdouh333388@gmail.com",
  "homooszizo@gmail.com"
]
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

const USERNAME_PREFIX = "Thana-";
const PRESENCE_HEARTBEAT_MS = 15 * 1000;
const POLL_INTERVAL_MS = 8 * 1000;

const firebaseConfig = {
  apiKey: "AIzaSyAHTveEKsoh6DrDmk_x4xgPIGIY9vH-6S0",
  authDomain: "thanaweya-amma.firebaseapp.com",
  projectId: "thanaweya-amma",
  storageBucket: "thanaweya-amma.firebasestorage.app",
  messagingSenderId: "1019176732586",
  appId: "1:1019176732586:web:0be6e4dd10eacfb37e4dd3",
  measurementId: "G-EV64Y4DW5H"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.setCustomParameters({
  prompt: "select_account"
});

const loginButton = document.getElementById("googleLogin");
const buttonText = document.getElementById("buttonText");
const loading = document.getElementById("loading");
const loadingText = document.getElementById("loadingText");
const message = document.getElementById("message");

const userProfile = document.getElementById("userProfile");
const userPhoto = document.getElementById("userPhoto");
const userName = document.getElementById("userName");
const userEmail = document.getElementById("userEmail");
const userHandleDisplay = document.getElementById("userHandleDisplay");
const logoutButton = document.getElementById("logoutButton");

const accessGateBanner = document.getElementById("accessGateBanner");
const gateBadge = document.getElementById("gateBadge");
const gateTitle = document.getElementById("gateTitle");
const gateDescription = document.getElementById("gateDescription");
const gateUsername = document.getElementById("gateUsername");

const developerWorkspace = document.getElementById("developerWorkspace");
const devActiveUsername = document.getElementById("devActiveUsername");

const settingsToggle = document.getElementById("settingsToggle");
const settingsDrawer = document.getElementById("settingsDrawer");
const closeDrawer = document.getElementById("closeDrawer");
const roleBadge = document.getElementById("roleBadge");
const drawerPhoto = document.getElementById("drawerPhoto");
const drawerName = document.getElementById("drawerName");
const drawerEmail = document.getElementById("drawerEmail");
const drawerUsername = document.getElementById("drawerUsername");
const copyUsernameBtn = document.getElementById("copyUsernameBtn");
const drawerLogoutBtn = document.getElementById("drawerLogoutBtn");

const inboxWrapper = document.getElementById("inboxWrapper");
const inboxButton = document.getElementById("inboxButton");
const inboxPanel = document.getElementById("inboxPanel");
const closeInbox = document.getElementById("closeInbox");
const inboxList = document.getElementById("inboxList");
const unreadDot = document.getElementById("unreadDot");

const staffControls = document.getElementById("staffControls");
const onlineCountEl = document.getElementById("onlineCount");
const totalUsersCountEl = document.getElementById("totalUsersCount");
const maintenanceStatusText = document.getElementById("maintenanceStatusText");
const toggleMaintenanceBtn = document.getElementById("toggleMaintenanceBtn");
const modUsernameInput = document.getElementById("modUsernameInput");
const addModBtn = document.getElementById("addModBtn");
const modsList = document.getElementById("modsList");
const sendBroadcastBtn = document.getElementById("sendBroadcastBtn");
const maintenanceReasonInput = document.getElementById("maintenanceReasonInput");
const saveMaintenanceReasonBtn = document.getElementById("saveMaintenanceReasonBtn");
const messagesAdminList = document.getElementById("messagesAdminList");
const accountDataBtn = document.getElementById("accountDataBtn");
const deleteAccountBtn = document.getElementById("deleteAccountBtn");
const accountDataModal = document.getElementById("accountDataModal");
const closeAccountData = document.getElementById("closeAccountData");
const deleteAccountModal = document.getElementById("deleteAccountModal");
const confirmDeleteAccountBtn = document.getElementById("confirmDeleteAccountBtn");
const cancelDeleteAccountBtn = document.getElementById("cancelDeleteAccountBtn");

const developerDashboard = document.getElementById("developerDashboard");
const backToHomeBtn = document.getElementById("backToHomeBtn");
const saveTrackBtn = document.getElementById("saveTrackBtn");

const usersAdminList = document.getElementById("usersAdminList");
const bannedAdminList = document.getElementById("bannedAdminList");

let selectedTrack = localStorage.getItem("thana_track") || "";
let pendingEditUser = null;
let pendingEditMsg = null;
let pendingDeleteMsgId = null;
let messageModalMode = "create";

let currentUser = null;
let currentUserProfile = null;
let allUsersCache = [];
let siteConfig = {
  maintenanceMode: true,
  maintenanceMessage: ""
};
let latestMessages = [];
let pollInterval = null;
let presenceInterval = null;

const translations = {
  ar: {
    brandSubtitle: "منصة الثانوية العامة",
    eyebrow: "رحلتك نحو المستقبل تبدأ هنا",
    welcome: "أهلاً بك",
    student: "طالبنا",
    intro: "سجّل دخولك وابدأ رحلتك نحو التفوق والنجاح.",
    feature1: "شرح مبسط",
    feature2: "مراجعات شاملة",
    feature3: "نماذج امتحانات",
    startNow: "ابدأ الآن",
    googleLogin: "تسجيل الدخول باستخدام Google",
    loading: "جاري تسجيل الدخول...",
    waiting: "يرجى الانتظار...",
    logout: "تسجيل الخروج",
    security: "🔒 بياناتك محمية ويتم تسجيل الدخول بأمان عبر Google",
    footer: "معاً نحو التفوق والنجاح ✦",
    userPhotoAlt: "صورة المستخدم",
    defaultUser: "طالبنا العزيز",
    loginSuccess: "تم تسجيل الدخول بنجاح!",
    logoutSuccess: "تم تسجيل الخروج بنجاح.",
    logoutError: "تعذر تسجيل الخروج. حاول مرة أخرى.",
    errors: {
      "auth/popup-closed-by-user": "تم إغلاق نافذة تسجيل الدخول قبل إكمال العملية.",
      "auth/popup-blocked": "المتصفح منع نافذة الدخول. حاول مرة أخرى.",
      "auth/cancelled-popup-request": "هناك عملية تسجيل دخول أخرى قيد التنفيذ.",
      "auth/network-request-failed": "تحقق من اتصال الإنترنت وحاول مرة أخرى.",
      "auth/unauthorized-domain": "هذا النطاق غير مضاف إلى النطاقات المسموح بها في Firebase.",
      "auth/operation-not-allowed": "تسجيل الدخول باستخدام Google غير مفعّل في Firebase.",
      "auth/account-exists-with-different-credential": "هذا البريد مرتبط بطريقة تسجيل دخول مختلفة.",
      "auth/too-many-requests": "محاولات كثيرة، يرجى الانتظار والمحاولة لاحقاً."
    },
    genericError: "حدث خطأ أثناء تسجيل الدخول. حاول مرة أخرى."
  },
  en: {
    brandSubtitle: "Thanaweya Amma Platform",
    eyebrow: "Your journey to the future starts here",
    welcome: "Welcome",
    student: "Student",
    intro: "Sign in and start your journey toward excellence and success.",
    feature1: "Simple Lessons",
    feature2: "Comprehensive Reviews",
    feature3: "Exam Models",
    startNow: "Get Started",
    googleLogin: "Continue with Google",
    loading: "Signing in...",
    waiting: "Please wait...",
    logout: "Sign out",
    security: "🔒 Your data is protected. Sign in securely with Google.",
    footer: "Together toward excellence and success ✦",
    userPhotoAlt: "User photo",
    defaultUser: "Dear student",
    loginSuccess: "Signed in successfully!",
    logoutSuccess: "You have signed out successfully.",
    logoutError: "Could not sign out. Please try again.",
    errors: {
      "auth/popup-closed-by-user": "The sign-in window was closed before completing the process.",
      "auth/popup-blocked": "Your browser blocked the sign-in window. Please try again.",
      "auth/cancelled-popup-request": "Another sign-in request is already in progress.",
      "auth/network-request-failed": "Check your internet connection and try again.",
      "auth/unauthorized-domain": "This domain is not authorized in Firebase.",
      "auth/operation-not-allowed": "Google sign-in is not enabled in Firebase.",
      "auth/account-exists-with-different-credential": "This email is linked to a different sign-in method.",
      "auth/too-many-requests": "Too many attempts. Please wait and try again later."
    },
    genericError: "Something went wrong while signing in. Please try again."
  }
};

let currentLanguage = localStorage.getItem("siteLanguage") === "en" ? "en" : "ar";
const languageToggle = document.getElementById("languageToggle");
function t(key) {
  return translations[currentLanguage][key];
}

function applyLanguage(language) {
  currentLanguage = language;
  localStorage.setItem("siteLanguage", language);
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-alt]").forEach((el) => {
    el.alt = t(el.dataset.i18nAlt);
  });
  languageToggle.textContent = language === "ar" ? "EN" : "AR";
  languageToggle.setAttribute(
    "aria-label",
    language === "ar" ? "Switch to English" : "التغيير إلى العربية"
  );
  buttonText.textContent = loginButton.disabled ? t("waiting") : t("googleLogin");
  loadingText.textContent = t("loading");
}

languageToggle.addEventListener("click", () =>
  applyLanguage(currentLanguage === "ar" ? "en" : "ar")
);

function setLoading(active, text = t("loading")) {
  loading.hidden = !active;
  loginButton.disabled = active;
  buttonText.textContent = active ? t("waiting") : t("googleLogin");
  loadingText.textContent = text;
}

function showMessage(text, type = "error") {
  message.textContent = text;
  message.style.color = type === "success" ? "#9bffc5" : "#ffd0d0";
}

function getArabicError(error) {
  return translations[currentLanguage].errors[error.code] || t("genericError");
}

function isDeveloperEmail(email) {
  if (!email) return false;
  return DEVELOPER_EMAILS.includes(email.trim().toLowerCase());
}

function isModeratorUser(profile) {
  return Boolean(profile && profile.role === "moderator");
}

function isStaffUser(email, profile) {
  return isDeveloperEmail(email) || isModeratorUser(profile);
}

async function postJson(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

async function syncWithCppBackend(user, online = true) {
  const data = await postJson("/api/session", {
    uid: user.uid,
    email: (user.email || "").trim().toLowerCase(),
    displayName: user.displayName || t("defaultUser"),
    photoURL: user.photoURL || "",
    online
  });

  currentUserProfile = data.user || currentUserProfile;
  if (data.config) siteConfig = data.config;
  if (Array.isArray(data.announcements)) latestMessages = data.announcements;
  if (data.stats) {
    totalUsersCountEl.textContent = String(data.stats.total ?? 0);
    onlineCountEl.textContent = String(data.stats.online ?? 0);
  }
  if (Array.isArray(data.users)) {
    allUsersCache = data.users;
    if (currentUser && isStaffUser(currentUser.email, currentUserProfile)) {
      renderStaffLists();
    }
  }

  renderAccessAndUI();
  renderInboxList();
  renderMessagesAdminList();
  renderUnreadDot();
}

function renderMaintenanceStatus() {
  const isClosed = Boolean(siteConfig.maintenanceMode);
  if (maintenanceReasonInput && document.activeElement !== maintenanceReasonInput) {
    maintenanceReasonInput.value = siteConfig.maintenanceMessage || "";
  }
  if (gateDescription && isClosed) {
    gateDescription.textContent =
      siteConfig.maintenanceMessage ||
      "تم تسجيل حسابك بنجاح وحفظ اليوزر الخاص بك. الدخول متاح حالياً للمطورين فقط لحين افتتاح الموقع رسمياً.";
  }
  maintenanceStatusText.textContent = isClosed ? "تحت الإنشاء / صيانة" : "مفتوح";
  maintenanceStatusText.className = isClosed
    ? "status-pill is-closed"
    : "status-pill is-open";
}

function renderAccessAndUI() {
  if (!currentUser) {
    settingsToggle.hidden = true;
    settingsDrawer.hidden = true;
    inboxWrapper.hidden = true;
    inboxPanel.hidden = true;
    accessGateBanner.hidden = true;
    developerWorkspace.hidden = true;
    userProfile.hidden = true;
    loginButton.hidden = false;
    return;
  }

  const profile = currentUserProfile || {
    uid: currentUser.uid,
    email: (currentUser.email || "").toLowerCase(),
    username: `${USERNAME_PREFIX}-----`,
    role: isDeveloperEmail(currentUser.email) ? "developer" : "user",
    banned: false
  };

  const staff = isStaffUser(currentUser.email, profile);
  const banned = Boolean(profile.banned) && !isDeveloperEmail(currentUser.email);
  const maintenance = Boolean(siteConfig.maintenanceMode);

  settingsToggle.hidden = false;
  inboxWrapper.hidden = banned;

  const handle = profile.username || `${USERNAME_PREFIX}-----`;
  const avatarUrl =
    currentUser.photoURL ||
    "https://www.gstatic.com/images/branding/product/1x/avatar_circle_blue_512dp.png";

  drawerPhoto.src = avatarUrl;
  drawerName.textContent = currentUser.displayName || t("defaultUser");
  drawerEmail.textContent = currentUser.email || "";
  drawerUsername.textContent = handle;

  loginButton.hidden = true;
  userProfile.hidden = false;
  userName.textContent = currentUser.displayName || t("defaultUser");
  userEmail.textContent = currentUser.email || "";
  userHandleDisplay.textContent = `اليوزر الخاص بك: ${handle}`;
  userPhoto.src = avatarUrl;

  if (isDeveloperEmail(currentUser.email)) {
    roleBadge.textContent = "مطور";
    roleBadge.className = "role-badge is-dev";
  } else if (isModeratorUser(profile)) {
    roleBadge.textContent = "مشرف";
    roleBadge.className = "role-badge is-mod";
  } else {
    roleBadge.textContent = "طالب";
    roleBadge.className = "role-badge";
  }

  staffControls.hidden = !staff;
  const canEnterSite = staff || (!banned && !maintenance);

  if (canEnterSite) {
    accessGateBanner.hidden = true;
    developerWorkspace.hidden = !staff;
    if (staff) {
      devActiveUsername.textContent = handle;
      showMessage("أهلاً بك يا مطور! متصل بسيرفر C++.", "success");
    } else {
      showMessage("تم تسجيل الدخول بنجاح!", "success");
    }
  } else {
    developerWorkspace.hidden = true;
    accessGateBanner.hidden = false;
    gateUsername.textContent = handle;

    if (banned) {
      gateBadge.textContent = "⛔ الحساب محظور";
      gateTitle.textContent = "تم إيقاف حسابك مؤقتاً";
      gateDescription.textContent =
        "تم حظر هذا الحساب من الدخول إلى المنصة. يمكنك مراجعة صندوق الرسائل أعلى الشاشة.";
      showMessage("هذا الحساب محظور حالياً.", "error");
    } else {
      gateBadge.textContent = "🚧 الموقع تحت الإنشاء";
      gateTitle.textContent = "الموقع قيد التطوير والصيانة حالياً";
      gateDescription.textContent =
        siteConfig.maintenanceMessage ||
        "لا يمكن الدخول حالياً إلا للمطورين لتجربة الموقع. تم حفظ يوزرك تلقائياً لحين فتح المنصة.";
      showMessage("الموقع تحت الإنشاء حالياً ولا يفتح للمستخدمين العاديين.", "error");
    }
  }

  renderMaintenanceStatus();
}

function getSeenMessageTimestamp() {
  if (!currentUser) return 0;
  return Number(localStorage.getItem(`seenMsgAt_${currentUser.uid}`) || 0);
}

function markMessagesAsSeen() {
  if (!currentUser) return;
  localStorage.setItem(`seenMsgAt_${currentUser.uid}`, String(Date.now()));
  renderUnreadDot();
}

function renderUnreadDot() {
  if (!currentUser || !latestMessages.length) {
    unreadDot.hidden = true;
    return;
  }
  const lastSeenMsg = getSeenMessageTimestamp();
  const hasNew = latestMessages.some((m) => (m.clientTime || 0) > lastSeenMsg);
  unreadDot.hidden = !hasNew;
}

function renderInboxList() {
  if (!latestMessages.length) {
    inboxList.innerHTML = `<div class="empty-note">لا توجد رسائل جديدة حالياً.</div>`;
    return;
  }
  inboxList.innerHTML = latestMessages
    .map(
      (msg) => `
      <div class="inbox-item">
        <strong>${escapeHtml(msg.title || "رسالة من الإدارة")}</strong>
        <p>${escapeHtml(msg.body || "")}</p>
      </div>
    `
    )
    .join("");
}

function renderMessagesAdminList() {
  if (!messagesAdminList) return;
  if (!latestMessages.length) {
    messagesAdminList.innerHTML = `<div class="empty-note">لا توجد رسائل مرسلة حالياً.</div>`;
    return;
  }
  messagesAdminList.innerHTML = latestMessages
    .map(
      (msg) => `
      <div class="user-row msg-admin-item">
        <div class="user-row-info">
          <strong>${escapeHtml(msg.title || "رسالة")}</strong>
          <small>${escapeHtml(msg.body || "")}</small>
        </div>
        <div class="msg-actions">
          <button type="button" class="small-btn edit-btn" data-edit-msg="${escapeHtml(msg.id)}">تعديل ✏️</button>
          <button type="button" class="small-btn delete-btn" data-delete-msg="${escapeHtml(msg.id)}">حذف 🗑️</button>
        </div>
      </div>
    `
    )
    .join("");
}

function renderStaffLists() {
  const moderators = allUsersCache.filter((u) => u.role === "moderator");
  modsList.innerHTML = moderators.length
    ? moderators
        .map(
          (m) => `
        <div class="user-row">
          <div class="user-row-info">
            <strong>${escapeHtml(m.username || "")}</strong>
            <small>${escapeHtml(m.email || "")}</small>
          </div>
          <button type="button" class="small-btn neutral-btn" data-demote-uid="${escapeHtml(m.uid)}">إزالة إشراف</button>
        </div>
      `
        )
        .join("")
    : `<div class="empty-note">لا يوجد مشرفون إضافيون حالياً.</div>`;

  const activeUsers = allUsersCache.filter((u) => !u.banned);
  const bannedUsers = allUsersCache.filter((u) => Boolean(u.banned));

  usersAdminList.innerHTML = activeUsers.length
    ? activeUsers
        .map((u) => {
          const isDev = isDeveloperEmail(u.email);
          return `
          <div class="user-row">
            <div class="user-row-info">
              <strong>${escapeHtml(u.username || "")}</strong>
              <small>${escapeHtml(u.email || "")} • ${escapeHtml(u.role || "user")}</small>
            </div>
            <div class="row-actions">
              <button type="button" class="small-btn edit-btn" data-edit-uid="${escapeHtml(u.uid)}">تعديل اليوزر</button>
              ${
                isDev
                  ? ""
                  : `<button type="button" class="small-btn danger-btn" data-ban-uid="${escapeHtml(u.uid)}">حظر</button>`
              }
            </div>
          </div>
        `;
        })
        .join("")
    : `<div class="empty-note">لا يوجد مستخدمون مسجلون بعد.</div>`;

  bannedAdminList.innerHTML = bannedUsers.length
    ? bannedUsers
        .map(
          (u) => `
        <div class="user-row">
          <div class="user-row-info">
            <strong>${escapeHtml(u.username || "")}</strong>
            <small>${escapeHtml(u.email || "")}</small>
          </div>
          <button type="button" class="small-btn success-btn" data-unban-uid="${escapeHtml(u.uid)}">إزالة الحظر</button>
        </div>
      `
        )
        .join("")
    : `<div class="empty-note">قائمة المحظورين فارغة.</div>`;
}

inboxButton.addEventListener("click", (e) => {
  e.stopPropagation();
  const willOpen = inboxPanel.hidden;
  inboxPanel.hidden = !willOpen;
  if (willOpen) {
    settingsDrawer.hidden = true;
    markMessagesAsSeen();
  }
});

closeInbox.addEventListener("click", () => {
  inboxPanel.hidden = true;
});

document.addEventListener("click", (e) => {
  if (!inboxPanel.hidden && !inboxWrapper.contains(e.target)) {
    inboxPanel.hidden = true;
  }
});

toggleMaintenanceBtn.addEventListener("click", async () => {
  if (!currentUser || !isStaffUser(currentUser.email, currentUserProfile)) return;
  try {
    toggleMaintenanceBtn.disabled = true;
    await postJson("/api/config", {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email,
      maintenanceMode: !Boolean(siteConfig.maintenanceMode)
    });
    await syncWithCppBackend(currentUser, true);
  } catch {
    showMessage("تعذر تغيير حالة الموقع من سيرفر C++.", "error");
  } finally {
    toggleMaintenanceBtn.disabled = false;
  }
});

saveMaintenanceReasonBtn?.addEventListener("click", async () => {
  if (!currentUser || !isStaffUser(currentUser.email, currentUserProfile)) return;
  try {
    saveMaintenanceReasonBtn.disabled = true;
    const reason = maintenanceReasonInput.value.trim();
    await postJson("/api/config", {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email,
      maintenanceMessage: reason
    });
    await syncWithCppBackend(currentUser, true);
    showMessage(reason ? "تم حفظ سبب الصيانة." : "تم مسح سبب الصيانة.", "success");
  } catch {
    showMessage("تعذر حفظ سبب الصيانة.", "error");
  } finally {
    saveMaintenanceReasonBtn.disabled = false;
  }
});

addModBtn.addEventListener("click", async () => {
  if (!currentUser || !isStaffUser(currentUser.email, currentUserProfile)) return;
  const targetHandle = modUsernameInput.value.trim();
  if (!targetHandle) {
    showMessage("اكتب اليوزر المراد ترقيته لمشرف.", "error");
    return;
  }
  try {
    addModBtn.disabled = true;
    await postJson("/api/users/action", {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email,
      action: "set_role_by_handle",
      handle: targetHandle
    });
    modUsernameInput.value = "";
    await syncWithCppBackend(currentUser, true);
    showMessage(`تمت ترقية ${targetHandle} إلى مشرف.`, "success");
  } catch {
    showMessage("تعذر العثور على المستخدم أو ترقيته.", "error");
  } finally {
    addModBtn.disabled = false;
  }
});

sendBroadcastBtn.addEventListener("click", () => {
  if (!currentUser || !isStaffUser(currentUser.email, currentUserProfile)) return;
  openMessageModal("create", null);
});

document.addEventListener("click", async (e) => {
  if (!currentUser || !isStaffUser(currentUser.email, currentUserProfile)) return;
  const target = e.target.closest("button");
  if (!target) return;

  if (target.dataset.editUid) {
    const u = allUsersCache.find((item) => item.uid === target.dataset.editUid);
    if (u) openEditUserModal(u);
    return;
  }
  if (target.dataset.banUid) {
    await postJson("/api/users/action", {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email,
      action: "ban",
      targetUid: target.dataset.banUid
    });
    await syncWithCppBackend(currentUser, true);
  }
  if (target.dataset.unbanUid) {
    await postJson("/api/users/action", {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email,
      action: "unban",
      targetUid: target.dataset.unbanUid
    });
    await syncWithCppBackend(currentUser, true);
  }
  if (target.dataset.demoteUid) {
    await postJson("/api/users/action", {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email,
      action: "demote",
      targetUid: target.dataset.demoteUid
    });
    await syncWithCppBackend(currentUser, true);
  }
});

settingsToggle.addEventListener("click", (e) => {
  e.stopPropagation();
  inboxPanel.hidden = true;
  settingsDrawer.hidden = false;
});

closeDrawer.addEventListener("click", () => {
  settingsDrawer.hidden = true;
});

copyUsernameBtn.addEventListener("click", async () => {
  const handle = drawerUsername.textContent.trim();
  if (!handle) return;
  try {
    await navigator.clipboard.writeText(handle);
    copyUsernameBtn.textContent = "تم النسخ ✓";
    setTimeout(() => {
      copyUsernameBtn.textContent = "نسخ";
    }, 1500);
  } catch {
    showMessage("تعذر النسخ تلقائياً.", "error");
  }
});

loginButton.addEventListener("click", async () => {
  if (loginButton.disabled) return;
  showMessage("");
  setLoading(true);
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if (
      error.code === "auth/popup-blocked" ||
      error.code === "auth/web-storage-unsupported" ||
      error.code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(auth, provider);
      return;
    }
    showMessage(getArabicError(error));
    setLoading(false);
  }
});

getRedirectResult(auth).catch((error) => {
  showMessage(getArabicError(error));
  setLoading(false);
});

onAuthStateChanged(auth, async (user) => {
  setLoading(false);
  currentUser = user;
  if (pollInterval) clearInterval(pollInterval);
  if (presenceInterval) clearInterval(presenceInterval);

  if (user) {
    await syncWithCppBackend(user, true);
    presenceInterval = setInterval(() => {
      if (!document.hidden && currentUser) {
        syncWithCppBackend(currentUser, true).catch(() => {});
      }
    }, PRESENCE_HEARTBEAT_MS);
    pollInterval = setInterval(() => {
      if (currentUser) {
        syncWithCppBackend(currentUser, !document.hidden).catch(() => {});
      }
    }, POLL_INTERVAL_MS);
  } else {
    currentUserProfile = null;
    allUsersCache = [];
    renderAccessAndUI();
  }
});

async function handleSignOut() {
  try {
    logoutButton.disabled = true;
    drawerLogoutBtn.disabled = true;
    if (currentUser) {
      await syncWithCppBackend(currentUser, false).catch(() => {});
    }
    await signOut(auth);
    showMessage(t("logoutSuccess"), "success");
  } catch {
    showMessage(t("logoutError"));
  } finally {
    logoutButton.disabled = false;
    drawerLogoutBtn.disabled = false;
  }
}

logoutButton.addEventListener("click", handleSignOut);
drawerLogoutBtn.addEventListener("click", handleSignOut);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function openEditUserModal(user) {
  pendingEditUser = user;
  document.getElementById("editUserEmailLabel").textContent = "بتعدل يوزر: " + (user.email || "");
  document.getElementById("editUserInput").value = user.username || USERNAME_PREFIX;
  document.getElementById("editUserModal").hidden = false;
}

document.getElementById("cancelEditUserBtn")?.addEventListener("click", () => {
  document.getElementById("editUserModal").hidden = true;
});

document.getElementById("saveEditUserBtn")?.addEventListener("click", async () => {
  if (!pendingEditUser || !currentUser) return;
  let cleanHandle = document.getElementById("editUserInput").value.trim();
  if (!cleanHandle.startsWith(USERNAME_PREFIX)) {
    cleanHandle = USERNAME_PREFIX + cleanHandle.replace(/^thana-?/i, "");
  }
  try {
    await postJson("/api/users/action", {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email,
      action: "edit_handle",
      targetUid: pendingEditUser.uid,
      username: cleanHandle
    });
    document.getElementById("editUserModal").hidden = true;
    await syncWithCppBackend(currentUser, true);
    showMessage(`تم تحديث اليوزر إلى ${cleanHandle}`, "success");
  } catch {
    showMessage("تعذر تعديل اليوزر أو اليوزر مستخدم مسبقاً.", "error");
  }
});

function openMessageModal(mode, msg) {
  messageModalMode = mode;
  pendingEditMsg = msg || null;
  document.getElementById("messageModalTitle").textContent =
    mode === "edit" ? "✏️ تعديل الرسالة" : "✉️ رسالة جديدة";
  document.getElementById("messageModalTitleInput").value = msg?.title || "";
  document.getElementById("messageModalBodyInput").value = msg?.body || "";
  document.getElementById("saveMessageModalBtn").textContent = mode === "edit" ? "حفظ التعديل" : "إرسال";
  document.getElementById("messageModal").hidden = false;
}

document.getElementById("cancelMessageModalBtn")?.addEventListener("click", () => {
  document.getElementById("messageModal").hidden = true;
});

document.getElementById("saveMessageModalBtn")?.addEventListener("click", async () => {
  if (!currentUser) return;
  const title = document.getElementById("messageModalTitleInput").value.trim();
  const body = document.getElementById("messageModalBodyInput").value.trim();
  if (!body) {
    showMessage("اكتب نص الرسالة أولاً.", "error");
    return;
  }
  try {
    await postJson("/api/announcements", {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email,
      action: messageModalMode,
      id: pendingEditMsg?.id || "",
      title: title || "تنبيه من المطور",
      body
    });
    if (messageModalMode === "create") markMessagesAsSeen();
    document.getElementById("messageModal").hidden = true;
    await syncWithCppBackend(currentUser, true);
  } catch {
    showMessage("تعذر حفظ الرسالة.", "error");
  }
});

document.getElementById("cancelDeleteMsgBtn")?.addEventListener("click", () => {
  document.getElementById("deleteMsgModal").hidden = true;
});

document.getElementById("confirmDeleteMsgBtn")?.addEventListener("click", async () => {
  if (!pendingDeleteMsgId || !currentUser) return;
  await postJson("/api/announcements", {
    actorUid: currentUser.uid,
    actorEmail: currentUser.email,
    action: "delete",
    id: pendingDeleteMsgId
  });
  document.getElementById("deleteMsgModal").hidden = true;
  pendingDeleteMsgId = null;
  await syncWithCppBackend(currentUser, true);
});

document.addEventListener("click", (e) => {
  const delBtn = e.target.closest("[data-delete-msg]");
  const editBtn = e.target.closest("[data-edit-msg]");
  if (delBtn) {
    if (!currentUser || !isStaffUser(currentUser.email, currentUserProfile)) return;
    pendingDeleteMsgId = delBtn.dataset.deleteMsg;
    document.getElementById("deleteMsgModal").hidden = false;
    return;
  }
  if (editBtn) {
    if (!currentUser || !isStaffUser(currentUser.email, currentUserProfile)) return;
    const msg = latestMessages.find((m) => m.id === editBtn.dataset.editMsg);
    if (msg) openMessageModal("edit", msg);
  }
});

accountDataBtn?.addEventListener("click", () => {
  if (!currentUser) return;
  const p = currentUserProfile || {};
  document.getElementById("dataName").textContent = currentUser.displayName || "طالبنا العزيز";
  document.getElementById("dataEmail").textContent = currentUser.email || "-";
  document.getElementById("dataUsername").textContent = p.username || "-";
  document.getElementById("dataRole").textContent =
    p.role === "developer" ? "مطور" : p.role === "moderator" ? "مشرف" : "مستخدم";
  const joinMs = p.createdAt || p.lastSeen || Date.now();
  document.getElementById("dataJoinDate").textContent = new Date(joinMs).toLocaleDateString(
    "ar-EG",
    { day: "numeric", month: "long", year: "numeric" }
  );
  document.getElementById("dataTrack").textContent = p.track || selectedTrack || "لم يتم الاختيار";
  settingsDrawer.hidden = true;
  accountDataModal.hidden = false;
});

closeAccountData?.addEventListener("click", () => {
  accountDataModal.hidden = true;
});

deleteAccountBtn?.addEventListener("click", () => {
  settingsDrawer.hidden = true;
  deleteAccountModal.hidden = false;
});

cancelDeleteAccountBtn?.addEventListener("click", () => {
  deleteAccountModal.hidden = true;
});

confirmDeleteAccountBtn?.addEventListener("click", async () => {
  if (!currentUser) return;
  try {
    confirmDeleteAccountBtn.disabled = true;
    await postJson("/api/users/action", {
      action: "delete_self",
      targetUid: currentUser.uid
    });
    deleteAccountModal.hidden = true;
    await signOut(auth);
  } finally {
    confirmDeleteAccountBtn.disabled = false;
  }
});

function syncTrackSelectionUI(trackValue) {
  document.querySelectorAll(".track-card").forEach((card) => {
    card.classList.toggle("is-selected", card.dataset.track === trackValue);
  });
  if (saveTrackBtn) saveTrackBtn.disabled = !trackValue;
}

function openDeveloperDashboard() {
  if (!developerDashboard) return;
  document.querySelector(".page").hidden = true;
  developerDashboard.hidden = false;
  const savedTrack = currentUserProfile?.track || selectedTrack || "";
  if (savedTrack) {
    selectedTrack = savedTrack;
    localStorage.setItem("thana_track", savedTrack);
  }
  syncTrackSelectionUI(selectedTrack);
}

function closeDeveloperDashboard() {
  if (!developerDashboard) return;
  developerDashboard.hidden = true;
  document.querySelector(".page").hidden = false;
}

backToHomeBtn?.addEventListener("click", closeDeveloperDashboard);

document.querySelectorAll(".track-card").forEach((card) => {
  card.addEventListener("click", () => {
    selectedTrack = card.dataset.track || "";
    localStorage.setItem("thana_track", selectedTrack);
    syncTrackSelectionUI(selectedTrack);
  });
});

saveTrackBtn?.addEventListener("click", async () => {
  if (!selectedTrack) return;
  try {
    saveTrackBtn.disabled = true;
    if (currentUser) {
      await postJson("/api/track", {
        uid: currentUser.uid,
        track: selectedTrack
      });
      if (currentUserProfile) currentUserProfile.track = selectedTrack;
    }
    showMessage(`تم اختيار شعبة ${selectedTrack} بنجاح.`, "success");
    closeDeveloperDashboard();
  } finally {
    saveTrackBtn.disabled = false;
  }
});

document.querySelectorAll(".accordion-header").forEach((btn) => {
  btn.addEventListener("click", () => {
    const item = btn.closest(".accordion-item");
    const body = item.querySelector(".accordion-body");
    const isOpen = item.classList.contains("is-open");
    document.querySelectorAll(".accordion-item.is-open").forEach((o) => {
      if (o !== item) {
        o.classList.remove("is-open");
        o.querySelector(".accordion-body").hidden = true;
        o.querySelector(".accordion-header").setAttribute("aria-expanded", "false");
      }
    });
    if (isOpen) {
      item.classList.remove("is-open");
      body.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    } else {
      item.classList.add("is-open");
      body.hidden = false;
      btn.setAttribute("aria-expanded", "true");
    }
  });
});

const _origRenderAccess = renderAccessAndUI;
renderAccessAndUI = function () {
  _origRenderAccess();
  const isDev = currentUser && isDeveloperEmail(currentUser.email);
  if (isDev && currentUser) {
    if (
      developerDashboard &&
      developerDashboard.hidden &&
      document.querySelector(".page") &&
      !document.querySelector(".page").hidden
    ) {
      setTimeout(openDeveloperDashboard, 400);
    }
  } else {
    if (developerDashboard) developerDashboard.hidden = true;
    const pg = document.querySelector(".page");
    if (pg && currentUser) pg.hidden = false;
  }
};

applyLanguage(currentLanguage);
