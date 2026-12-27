
// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyCIPB8nUHY-TuKJyqit_dT8BpOoLLkDuSI",
  authDomain: "expense-manager-f6da3.firebaseapp.com",
  projectId: "expense-manager-f6da3",
  storageBucket: "expense-manager-f6da3.firebasestorage.app",
  messagingSenderId: "89696367981",
  appId: "1:89696367981:web:7f8416674a199fe78e5664"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

const ALLOWED_EMAILS = [
  'gopinathrao002@gmail.com',
  'nishmitham23@gmail.com'
];

// REPLACE THIS URL WITH YOUR GOOGLE APPS SCRIPT WEB APP URL
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyHUr86vmYWZFi4gBDKkq15wZL1rG4UdLHDNY1gXqBgvjfZec9DSPJpu6FHyFsWLL-L/exec";

const DEFAULT_EMI_CATEGORIES = ['Home Loan', 'Car Loan', 'Personal Loan', 'Bike EMI', 'Credit Card EMI', 'Gadget EMI'];
const DEFAULT_SAVINGS_CATEGORIES = ['Mutual Fund', 'LIC', 'PPF'];

const getEntryType = (exp) => {
    const t = exp && exp.Type ? String(exp.Type).trim().toLowerCase() : '';
    if (t === 'emi') return 'EMI';
    if (t === 'savings' || t === 'saving') return 'Savings';
    return 'Expense';
};

// State
let expenses = [];
let recurringTemplates = [];
let passwords = [];
let passwordsLoaded = false;
let userPin = "0488";
let vaultPin = "0488";
let currentProfile = "Gopi";
let currentUser = null;
let activeAuthUid = null;
let editingRowIndex = null;
let currentEntryType = 'Expense';
let dashboardTypeFilter = 'All'; // 'All' | 'Expense' | 'EMI' | 'Savings'
let editingPasswordId = null;
let activePasswordOwner = "Gopi";
let editingPasswordOwner = "Gopi";
let passwordAutoSaveTimer = null;
let passwordSaveQueue = Promise.resolve();
let passwordSaveRevision = 0;
let chartInstance = null;
let trendChartInstance = null;
let breakdownChartInstance = null;
let appSettings = { paidFrom: [], categories: [], emiCategories: [...DEFAULT_EMI_CATEGORIES], savingsCategories: [...DEFAULT_SAVINGS_CATEGORIES] };
let currentManagingOption = "";

// Interactive Dashboard State
let trendMode = '6m'; // '6m' | 'daily'
let breakdownBy = 'category'; // 'category' | 'account'
let breakdownChartType = 'bar'; // 'bar' | 'doughnut'
let activeFilter = null; // { type: 'category'|'account'|'day', value: string, monthYM?: string, label?: string }
let displayedMonthlyTotal = 0;
let displayedTotalMonthly = 0;
let displayedEmiTotal = 0;
let displayedSavingsTotal = 0;
let lastAddedTimestamp = 0;

const getDashboardEntries = () => {
    if (dashboardTypeFilter === 'All') return expenses;
    return expenses.filter(exp => getEntryType(exp) === dashboardTypeFilter);
};

const getCreatedAtMs = (exp) => {
    const ts = exp && exp.createdAt;
    if (!ts) return 0;
    if (typeof ts.toMillis === 'function') return ts.toMillis();
    if (typeof ts.seconds === 'number') return ts.seconds * 1000 + Math.floor((ts.nanoseconds || 0) / 1e6);
    if (typeof ts === 'number') return ts;
    const parsed = new Date(ts).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
};

const sortExpensesByAddedOrder = (list) => {
    return list.sort((a, b) => {
        const diff = getCreatedAtMs(a) - getCreatedAtMs(b);
        if (diff !== 0) return diff;
        return (new Date(a.Date).getTime() || 0) - (new Date(b.Date).getTime() || 0);
    });
};

// DOM Elements
const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const passwordsView = document.getElementById('passwords-view');
const goPasswordsBtn = document.getElementById('go-passwords-btn');
const goExpensesBtn = document.getElementById('go-expenses-btn');
const vaultRefreshBtn = document.getElementById('vault-refresh-btn');
const vaultLogoutBtn = document.getElementById('vault-logout-btn');
const vaultSyncStatus = document.getElementById('vault-sync-status');
const vaultCountSubtitle = document.getElementById('vault-count-subtitle');
const passwordSearchInput = document.getElementById('password-search-input');
const vaultOwnerTabs = document.querySelectorAll('.vault-owner-tab');
const addPasswordBtn = document.getElementById('add-password-btn');
const passwordsListEl = document.getElementById('passwords-list');

const passwordModal = document.getElementById('password-modal');
const passwordModalTitle = document.getElementById('password-modal-title');
const closePasswordModalBtn = document.getElementById('close-password-modal-btn');
const passwordEntryForm = document.getElementById('password-entry-form');
const pwdEntryHeading = document.getElementById('pwd-entry-heading');
const pwdEntryUsername = document.getElementById('pwd-entry-username');
const pwdEntryValue = document.getElementById('pwd-entry-value');
const pwdEntryOther = document.getElementById('pwd-entry-other');
const togglePwdEntryVisibilityBtn = document.getElementById('toggle-pwd-entry-visibility');
const pwdAutosaveStatus = document.getElementById('pwd-autosave-status');
const breakdownModal = document.getElementById('breakdown-modal');
const closeBreakdownBtn = document.getElementById('close-breakdown-btn');
const breakdownMonthTitle = document.getElementById('breakdown-month-title');
const breakdownChartCanvas = document.getElementById('breakdown-chart');
const breakdownList = document.getElementById('breakdown-list');
const googleLoginBtn = document.getElementById('google-login-btn');
const loginError = document.getElementById('login-error');
const logoutBtn = document.getElementById('logout-btn');
const refreshBtn = document.getElementById('refresh-btn');
const dashboardGreeting = document.getElementById('dashboard-greeting');
const dashboardDateLabel = document.getElementById('dashboard-date-label');

const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const optChangePassword = document.getElementById('opt-change-password');
const optEditPaidFrom = document.getElementById('opt-edit-paid-from');
const optEditCategory = document.getElementById('opt-edit-category');
const optEditEmiCategory = document.getElementById('opt-edit-emi-category');
const optEditSavingsCategory = document.getElementById('opt-edit-savings-category');
const optManageRecurring = document.getElementById('opt-manage-recurring');
const optSyncSheets = document.getElementById('opt-sync-sheets');

const manageRecurringModal = document.getElementById('manage-recurring-modal');
const closeManageRecurringBtn = document.getElementById('close-manage-recurring-btn');
const manageRecurringList = document.getElementById('manage-recurring-list');

const changePasswordModal = document.getElementById('change-password-modal');
const closeChangePwdBtn = document.getElementById('close-change-pwd-btn');
const changePwdForm = document.getElementById('change-pwd-form');
const pwdError = document.getElementById('pwd-error');

const manageOptionsModal = document.getElementById('manage-options-modal');
const closeManageOptionsBtn = document.getElementById('close-manage-options-btn');
const manageOptionsTitle = document.getElementById('manage-options-title');
const manageOptionsList = document.getElementById('manage-options-list');
const addOptionForm = document.getElementById('add-option-form');
const newOptionInput = document.getElementById('new-option-input');

const monthlyTotalEl = document.getElementById('monthly-total');
const totalMonthlyEl = document.getElementById('total-monthly-total');
const totalMonthlyBadge = document.getElementById('total-monthly-badge');
const emiMonthlyTotalEl = document.getElementById('emi-monthly-total');
const emiMonthlyMetaEl = document.getElementById('emi-monthly-meta');
const savingsMonthlyTotalEl = document.getElementById('savings-monthly-total');
const savingsMonthlyMetaEl = document.getElementById('savings-monthly-meta');
const monthlySummaryCard = document.getElementById('monthly-summary-card');
const totalMonthlySummaryCard = document.getElementById('total-monthly-summary-card');
const emiSummaryCard = document.getElementById('emi-summary-card');
const savingsSummaryCard = document.getElementById('savings-summary-card');
const dashboardTypeTabs = document.getElementById('dashboard-type-tabs');
const monthlyTrendBadge = document.getElementById('monthly-trend-badge');
const monthlyMetaEl = document.getElementById('monthly-meta');
const totalMonthlyMetaEl = document.getElementById('total-monthly-meta');

const insightTopCatBtn = document.getElementById('insight-top-category');
const insightTopCatVal = document.getElementById('insight-top-cat-val');
const insightDailyAvgBtn = document.getElementById('insight-daily-avg');
const insightDailyAvgVal = document.getElementById('insight-daily-avg-val');
const insightDailyAvgBadge = document.getElementById('insight-daily-avg-badge');
const insightDailyAvgSub = document.getElementById('insight-daily-avg-sub');

const trendCardTitle = document.getElementById('trend-card-title');
const trendCardHint = document.getElementById('trend-card-hint');
const toggleChartTypeBtn = document.getElementById('toggle-chart-type-btn');

const recentExpensesList = document.getElementById('recent-expenses-list');
const recentCardTitle = document.getElementById('recent-card-title');
const recentCountBadge = document.getElementById('recent-count-badge');
const activeFilterBanner = document.getElementById('active-filter-banner');
const activeFilterLabel = document.getElementById('active-filter-label');
const clearFilterBtn = document.getElementById('clear-filter-btn');
const categoryChartCanvas = document.getElementById('category-chart');
const breakdownMonthSelector = document.getElementById('breakdown-month-selector');
const trendChartCanvas = document.getElementById('trend-chart');

const viewAllBtn = document.getElementById('view-all-btn');
const headerViewAllBtn = document.getElementById('header-view-all-btn');
const allExpensesModal = document.getElementById('all-expenses-modal');
const closeAllExpensesBtn = document.getElementById('close-all-expenses-btn');
const allExpensesList = document.getElementById('all-expenses-list');
const allSearchInput = document.getElementById('all-search-input');
const allTypeFilter = document.getElementById('all-type-filter');
const allMonthFilter = document.getElementById('all-month-filter');
const allCategoryFilter = document.getElementById('all-category-filter');
const allFilteredSummary = document.getElementById('all-filtered-summary');

const fabAdd = document.getElementById('fab-add');
const addModal = document.getElementById('add-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const addExpenseForm = document.getElementById('add-expense-form');
const entryTypeSelector = document.getElementById('entry-type-selector');
const expCategoryLabel = document.getElementById('exp-category-label');
const expDateInput = document.getElementById('exp-date');
const expAmountInput = document.getElementById('exp-amount');
const quickAmountsEl = document.getElementById('quick-amounts');
const recurringOptionsBox = document.getElementById('recurring-options-box');
const expRecurringToggle = document.getElementById('exp-recurring-toggle');
const recurringMonthsWrap = document.getElementById('recurring-months-wrap');
const expTotalMonthsInput = document.getElementById('exp-total-months');

const loadingOverlay = document.getElementById('loading-overlay');
const loadingText = document.getElementById('loading-text');

const successModal = document.getElementById('success-modal');
const closeSuccessBtn = document.getElementById('close-success-btn');
const toastContainer = document.getElementById('toast-container');

// Format Currency
const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);
};

const formatCompactCurrency = (amount) => {
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
    return `₹${Math.round(amount)}`;
};

const escapeHtml = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const showToast = (message) => {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerText = message;
    toastContainer.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.remove(), 260);
    }, 2400);
};

const CATEGORY_STYLE_MAP = [
    { keys: ['food', 'dining', 'lunch', 'dinner', 'breakfast', 'snack', 'coffee', 'tea', 'restaurant', 'eat', 'swiggy', 'zomato'], icon: '🍽️', bg: 'rgba(245, 158, 11, 0.18)', color: '#fbbf24' },
    { keys: ['grocer', 'veg', 'fruit', 'milk', 'supermarket', 'kirana', 'mart'], icon: '🛒', bg: 'rgba(16, 185, 129, 0.18)', color: '#34d399' },
    { keys: ['fuel', 'petrol', 'diesel', 'gas', 'transport', 'travel', 'uber', 'ola', 'cab', 'auto', 'bus', 'train', 'flight', 'metro', 'bike', 'car'], icon: '🚗', bg: 'rgba(59, 130, 246, 0.18)', color: '#60a5fa' },
    { keys: ['bill', 'rent', 'electric', 'water', 'internet', 'wifi', 'recharge', 'mobile', 'utility', 'broadband'], icon: '⚡', bg: 'rgba(6, 182, 212, 0.18)', color: '#22d3ee' },
    { keys: ['shop', 'cloth', 'amazon', 'flipkart', 'fashion', 'shoe', 'gift', 'gadget'], icon: '🛍️', bg: 'rgba(236, 72, 153, 0.18)', color: '#f472b6' },
    { keys: ['health', 'med', 'doctor', 'hospital', 'pharmacy', 'gym', 'fitness'], icon: '💊', bg: 'rgba(239, 68, 68, 0.18)', color: '#f87171' },
    { keys: ['entertain', 'movie', 'netflix', 'game', 'music', 'outing', 'party', 'trip'], icon: '🎬', bg: 'rgba(168, 85, 247, 0.18)', color: '#c084fc' },
    { keys: ['home', 'house', 'maint', 'repair', 'clean', 'furniture'], icon: '🏠', bg: 'rgba(99, 102, 241, 0.18)', color: '#818cf8' },
    { keys: ['edu', 'book', 'course', 'school', 'fee', 'tuition'], icon: '📚', bg: 'rgba(20, 184, 166, 0.18)', color: '#2dd4bf' },
    { keys: ['invest', 'sip', 'save', 'bank', 'emi', 'loan', 'insurance'], icon: '📈', bg: 'rgba(132, 204, 22, 0.18)', color: '#a3e635' }
];

const getCategoryMeta = (category) => {
    const lower = (category || '').toLowerCase();
    for (const item of CATEGORY_STYLE_MAP) {
        if (item.keys.some(k => lower.includes(k))) {
            return item;
        }
    }
    return { icon: '💳', bg: 'rgba(99, 102, 241, 0.16)', color: '#a5b4fc' };
};

const animateCurrencyValue = (el, startVal, endVal, duration = 550) => {
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(endVal - startVal) < 0.5) {
        el.innerText = formatCurrency(endVal);
        return;
    }
    const startTime = performance.now();
    const step = (now) => {
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = startVal + (endVal - startVal) * eased;
        el.innerText = formatCurrency(current);
        if (progress < 1) {
            requestAnimationFrame(step);
        } else {
            el.innerText = formatCurrency(endVal);
        }
    };
    requestAnimationFrame(step);
};

const updateHeaderContext = () => {
    const now = new Date();

    if (dashboardGreeting) {
        dashboardGreeting.innerText = 'Welcome to ಖರ್ಚು ವೆಚ್ಚ';
    }
    if (dashboardDateLabel) {
        const dateStr = now.toLocaleDateString('en-IN', {
            weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
        });
        const timeStr = now.toLocaleTimeString('en-IN', {
            hour: 'numeric', minute: '2-digit', hour12: true
        });
        dashboardDateLabel.innerText = `${dateStr} • ${timeStr}`;
    }
};

setInterval(() => {
    if (dashboardView && dashboardView.classList.contains('active-view')) {
        updateHeaderContext();
    }
}, 30000);

let loadingTimeout;
const showLoading = (text = "Loading...") => {
    loadingText.innerText = text;
    loadingOverlay.classList.remove('hidden');
    clearTimeout(loadingTimeout);
    loadingTimeout = setTimeout(() => {
        hideLoading();
        console.warn("Loading overlay timed out after 8 seconds");
    }, 8000);
};

const hideLoading = () => {
    clearTimeout(loadingTimeout);
    loadingOverlay.classList.add('hidden');
};



// Firebase Google Auth Logic
const isAuthorizedUser = (user) => {
    if (!user || !user.email) return false;
    return ALLOWED_EMAILS.includes(user.email.trim().toLowerCase());
};

const createGoogleProvider = () => {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return provider;
};

if (googleLoginBtn) {
    googleLoginBtn.addEventListener('click', async () => {
        loginError.innerText = "";
        googleLoginBtn.disabled = true;
        showLoading("Signing in with Google...");

        const provider = createGoogleProvider();
        try {
            await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
            await auth.signInWithPopup(provider);
        } catch (err) {
            console.error("Google Sign-In error:", err);
            const fallbackCodes = [
                'auth/popup-blocked',
                'auth/operation-not-supported-in-environment',
                'auth/operation-not-supported-in-this-environment'
            ];
            if (err && fallbackCodes.includes(err.code)) {
                try {
                    await auth.signInWithRedirect(provider);
                    return;
                } catch (redirectErr) {
                    console.error("Redirect fallback error:", redirectErr);
                    loginError.innerText = redirectErr.message || "Google Sign-In failed.";
                }
            } else if (err && (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request')) {
                loginError.innerText = "Sign-in cancelled.";
            } else {
                loginError.innerText = (err && err.message) ? err.message : "Google Sign-In failed.";
            }
            hideLoading();
            googleLoginBtn.disabled = false;
        }
    });
}

let activeSheetSyncPromise = null;
let pendingSheetSync = false;

const syncToGoogleSheets = async (pinOverride = null) => {
    if (activeSheetSyncPromise) {
        pendingSheetSync = true;
        return activeSheetSyncPromise;
    }

    activeSheetSyncPromise = (async () => {
        let lastResult;
        do {
            pendingSheetSync = false;
            const pinToUse = pinOverride || userPin || localStorage.getItem('appPin');
            if (!pinToUse) {
                throw new Error("Missing PIN for Google Sheets sync");
            }

            const sortedExpenses = [...expenses].sort((a, b) => new Date(a.Date) - new Date(b.Date));
            const response = await fetch(SCRIPT_URL, {
                method: 'POST',
                body: JSON.stringify({
                    profile: currentProfile,
                    pin: pinToUse,
                    action: 'full_sync',
                    expenses: sortedExpenses,
                    settings: appSettings
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status} from Google Apps Script`);
            }

            const result = await response.json();
            if (result.status !== "success" || result.message !== "Sync complete") {
                throw new Error(
                    result.error ||
                    `Unexpected sync response ("${result.message || 'unknown'}"). Redeploy Apps Script with the latest appscript_code.js.`
                );
            }

            await db.collection("metadata").doc("sync").set({ lastSync: Date.now() });
            lastResult = result;
        } while (pendingSheetSync);

        return lastResult;
    })();

    try {
        return await activeSheetSyncPromise;
    } finally {
        pendingSheetSync = false;
        activeSheetSyncPromise = null;
    }
};

const ensureCategoryDefaults = (settings) => {
    const normalized = settings ? { ...settings } : {};
    normalized.paidFrom = Array.isArray(normalized.paidFrom) ? normalized.paidFrom : [];
    normalized.categories = Array.isArray(normalized.categories) ? normalized.categories : [];
    normalized.emiCategories = Array.isArray(normalized.emiCategories) && normalized.emiCategories.length > 0
        ? normalized.emiCategories
        : [...DEFAULT_EMI_CATEGORIES];
    normalized.savingsCategories = Array.isArray(normalized.savingsCategories) && normalized.savingsCategories.length > 0
        ? normalized.savingsCategories
        : [...DEFAULT_SAVINGS_CATEGORIES];
    return normalized;
};

const getCategoriesForType = (entryType) => {
    if (entryType === 'EMI') return appSettings.emiCategories || DEFAULT_EMI_CATEGORIES;
    if (entryType === 'Savings') return appSettings.savingsCategories || DEFAULT_SAVINGS_CATEGORIES;
    return appSettings.categories || [];
};

const processDueRecurringTemplates = async () => {
    if (!recurringTemplates || recurringTemplates.length === 0) return false;

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const currentYM = `${year}-${String(month).padStart(2, '0')}`;
    const daysInMonth = new Date(year, month, 0).getDate();
    const todayDay = now.getDate();

    const batch = db.batch();
    const addedEntries = [];
    let hasWrites = false;

    recurringTemplates.forEach((tpl) => {
        if (tpl.active === false) return;
        if (tpl.lastLoggedYM === currentYM) return;

        const targetDay = Math.min(Math.max(1, Number(tpl.dayOfMonth) || 1), daysInMonth);
        if (todayDay < targetDay) return;

        const totalMonths = tpl.totalMonths ? Number(tpl.totalMonths) : null;
        const currentLogged = Number(tpl.monthsLogged) || 0;
        if (totalMonths && currentLogged >= totalMonths) {
            batch.update(db.collection("recurring").doc(tpl.id), { active: false });
            tpl.active = false;
            hasWrites = true;
            return;
        }

        const dateStr = `${currentYM}-${String(targetDay).padStart(2, '0')}`;
        const expRef = db.collection("expenses").doc();
        const entryType = getEntryType(tpl);
        const amount = parseFloat(tpl.Amount) || 0;
        const newExpense = {
            profile: currentProfile,
            Type: entryType,
            Date: dateStr,
            Amount: amount,
            'Paid From': tpl['Paid From'] || '',
            Category: tpl.Category || '',
            Description: tpl.Description || '',
            recurringId: tpl.id,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        batch.set(expRef, newExpense);

        const nextLogged = currentLogged + 1;
        const stillActive = !(totalMonths && nextLogged >= totalMonths);
        batch.update(db.collection("recurring").doc(tpl.id), {
            lastLoggedYM: currentYM,
            monthsLogged: nextLogged,
            active: stillActive
        });

        tpl.lastLoggedYM = currentYM;
        tpl.monthsLogged = nextLogged;
        tpl.active = stillActive;

        const addedAtMs = Math.max(Date.now(), lastAddedTimestamp + 1);
        lastAddedTimestamp = addedAtMs;
        addedEntries.push({
            id: expRef.id,
            ...newExpense,
            createdAt: addedAtMs
        });
        hasWrites = true;
    });

    if (!hasWrites) return false;
    await batch.commit();

    if (addedEntries.length > 0) {
        expenses.push(...addedEntries);
        sortExpensesByAddedOrder(expenses);
        showToast(`Auto-logged ${addedEntries.length} recurring ${addedEntries.length === 1 ? 'entry' : 'entries'}`);
        return true;
    }
    return false;
};

const fetchDataInBackground = async (pin) => {
    try {
        let snapshot = await db.collection("expenses").where("profile", "==", currentProfile).get();
        
        if (snapshot.empty) {
            console.log("Firestore is empty, migrating from Google Sheets...");
            const response = await fetch(`${SCRIPT_URL}?profile=${currentProfile}&pin=${pin}`);
            const result = await response.json();
            
            if (result.status === "success" && result.data) {
                const batch = db.batch();
                result.data.forEach(exp => {
                    const docRef = db.collection("expenses").doc();
                    batch.set(docRef, { ...exp, Type: getEntryType(exp), profile: currentProfile });
                });
                
                const settingsRef = db.collection("settings").doc(currentProfile);
                batch.set(settingsRef, ensureCategoryDefaults(result.settings || { paidFrom: [], categories: [] }));
                
                await batch.commit();
                console.log("Migration complete!");
                snapshot = await db.collection("expenses").where("profile", "==", currentProfile).get();
            }
        }
        
        expenses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        // Sort ascending by creation time (falling back to Date for legacy rows) so [...expenses].reverse() puts the latest added at the top
        sortExpensesByAddedOrder(expenses);
        
        const settingsDoc = await db.collection("settings").doc(currentProfile).get();
        appSettings = ensureCategoryDefaults(settingsDoc.exists ? settingsDoc.data() : { paidFrom: [], categories: [] });
        const resolvedPin = (appSettings && appSettings.pin) ? appSettings.pin : (pin || "0488");
        userPin = resolvedPin;
        vaultPin = resolvedPin;

        const recurringSnap = await db.collection("recurring").where("profile", "==", currentProfile).get();
        recurringTemplates = recurringSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const autoLogged = await processDueRecurringTemplates();
        
        try {
            localStorage.setItem('appPin', resolvedPin);
            localStorage.setItem('appExpenses', JSON.stringify(expenses));
            localStorage.setItem('appSettings', JSON.stringify(appSettings));
        } catch (e) {}
        
        if (dashboardView.classList.contains('active-view')) {
            populateDropdowns();
            updateDashboard();
        }

        if (autoLogged) {
            syncToGoogleSheets(resolvedPin).catch(err => console.error("Google Sheets sync after recurring log failed:", err));
        }

        await fetchPasswordsInBackground();
        
        // Trigger Daily Sync to Google Sheets
        const syncDoc = await db.collection("metadata").doc("sync").get();
        const lastSync = syncDoc.exists ? syncDoc.data().lastSync : 0;
        const now = Date.now();
        if (now - lastSync > 86400000) {
            console.log("Triggering daily sync to Google Sheets...");
            syncToGoogleSheets(resolvedPin).catch(err => console.error("Daily Google Sheets sync failed:", err));
        }
        
    } catch (error) {
        console.error("Firebase fetch failed:", error);
        if (error && error.code === 'permission-denied') {
            showToast('Firestore access denied for this account');
        }
    }
};

// Persistent one-time Google Sign-In listener (auto-opens app once authenticated)
const initAuthSession = () => {
    showLoading("Loading Expense Manager...");
    const authFallbackTimer = setTimeout(() => {
        if (!dashboardView.classList.contains('active-view') && !passwordsView.classList.contains('active-view')) {
            loginView.classList.add('active-view');
            hideLoading();
        }
    }, 5000);

    auth.getRedirectResult().catch((err) => {
        console.error("Redirect sign-in error:", err);
        if (err && err.message) {
            loginError.innerText = err.message;
        }
    });

    auth.onAuthStateChanged(async (user) => {
        clearTimeout(authFallbackTimer);
        if (!user) {
            activeAuthUid = null;
            currentUser = null;
            expenses = [];
            passwords = [];
            passwordsLoaded = false;
            dashboardView.classList.remove('active-view');
            passwordsView.classList.remove('active-view');
            loginView.classList.add('active-view');
            if (googleLoginBtn) googleLoginBtn.disabled = false;
            hideLoading();
            return;
        }

        if (!isAuthorizedUser(user)) {
            const rejectedEmail = user.email || "this account";
            activeAuthUid = null;
            currentUser = null;
            try {
                await auth.signOut();
            } catch (e) {}
            dashboardView.classList.remove('active-view');
            passwordsView.classList.remove('active-view');
            loginView.classList.add('active-view');
            loginError.innerText = `Access denied: ${rejectedEmail} is not authorized.`;
            if (googleLoginBtn) googleLoginBtn.disabled = false;
            hideLoading();
            return;
        }

        if (activeAuthUid === user.uid) {
            hideLoading();
            return;
        }

        activeAuthUid = user.uid;
        currentUser = user;
        loginError.innerText = "";
        if (googleLoginBtn) googleLoginBtn.disabled = false;

        loginView.classList.remove('active-view');
        passwordsView.classList.remove('active-view');
        dashboardView.classList.add('active-view');

        const cachedPin = localStorage.getItem('appPin') || "0488";
        userPin = cachedPin;
        vaultPin = cachedPin;

        showLoading("Syncing data...");
        try {
            await fetchDataInBackground(cachedPin);
        } catch (err) {
            console.error("Initial sync error:", err);
        } finally {
            hideLoading();
        }
    });
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuthSession);
} else {
    initAuthSession();
}

const populateDropdowns = (entryType = currentEntryType) => {
    const expAccount = document.getElementById('exp-account');
    const expCategory = document.getElementById('exp-category');
    const prevAcc = expAccount ? expAccount.value : '';
    const prevCat = expCategory ? expCategory.value : '';
    
    expAccount.innerHTML = '<option value="" disabled selected>Select account</option>';
    expCategory.innerHTML = '<option value="" disabled selected>Select category</option>';
    
    if (appSettings.paidFrom) {
        appSettings.paidFrom.forEach(opt => {
            const option = document.createElement('option');
            option.value = opt;
            option.innerText = opt;
            expAccount.appendChild(option);
        });
    }
    
    const categoryList = getCategoriesForType(entryType);
    categoryList.forEach(opt => {
        const option = document.createElement('option');
        option.value = opt;
        option.innerText = opt;
        expCategory.appendChild(option);
    });

    if (prevAcc && appSettings.paidFrom && appSettings.paidFrom.includes(prevAcc)) {
        expAccount.value = prevAcc;
    }
    if (prevCat && categoryList.includes(prevCat)) {
        expCategory.value = prevCat;
    }
};

// Logout Logic
const handleLogout = async () => {
    if (activePasswordDragCleanup) activePasswordDragCleanup();
    activeAuthUid = null;
    currentUser = null;
    userPin = "0488";
    vaultPin = "0488";
    expenses = [];
    recurringTemplates = [];
    passwords = [];
    passwordsLoaded = false;
    dashboardTypeFilter = 'All';
    currentEntryType = 'Expense';
    editingPasswordId = null;
    activePasswordOwner = "Gopi";
    editingPasswordOwner = "Gopi";
    vaultOwnerTabs.forEach((tab) => {
        const isDefault = tab.getAttribute('data-vault-owner') === activePasswordOwner;
        tab.classList.toggle('active', isDefault);
        tab.setAttribute('aria-selected', isDefault ? 'true' : 'false');
    });
    clearTimeout(passwordAutoSaveTimer);
    activeFilter = null;
    displayedMonthlyTotal = 0;
    displayedTotalMonthly = 0;
    displayedEmiTotal = 0;
    displayedSavingsTotal = 0;
    if (passwordSearchInput) passwordSearchInput.value = "";
    if (passwordsListEl) passwordsListEl.innerHTML = "";
    localStorage.removeItem('appPin');
    if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
    }
    if (trendChartInstance) {
        trendChartInstance.destroy();
        trendChartInstance = null;
    }
    if (breakdownChartInstance) {
        breakdownChartInstance.destroy();
        breakdownChartInstance = null;
    }
    try {
        await auth.signOut();
    } catch (err) {
        console.error("Sign out error:", err);
    }
    dashboardView.classList.remove('active-view');
    passwordsView.classList.remove('active-view');
    loginView.classList.add('active-view');
};

logoutBtn.addEventListener('click', handleLogout);

if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
        if (!currentUser) return;
        refreshBtn.classList.add('spinning');
        await fetchDataInBackground(userPin);
        refreshBtn.classList.remove('spinning');
        showToast('Dashboard synced');
    });
}

const updateDashboardTypeUI = () => {
    if (dashboardTypeTabs) {
        dashboardTypeTabs.querySelectorAll('[data-dashboard-type]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.dashboardType === dashboardTypeFilter);
        });
    }
    if (emiSummaryCard) {
        emiSummaryCard.classList.toggle('active-type-card', dashboardTypeFilter === 'EMI');
    }
    if (savingsSummaryCard) {
        savingsSummaryCard.classList.toggle('active-type-card', dashboardTypeFilter === 'Savings');
    }
    if (recentCardTitle) {
        recentCardTitle.innerText = dashboardTypeFilter === 'All'
            ? 'Recent Activity'
            : (dashboardTypeFilter === 'EMI' ? 'Recent EMIs' : (dashboardTypeFilter === 'Savings' ? 'Recent Savings' : 'Recent Expenses'));
    }
};

// Update Dashboard
const updateDashboard = () => {
    updateHeaderContext();
    updateDashboardTypeUI();

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const prevDate = new Date(currentYear, currentMonth - 1, 1);
    const prevMonth = prevDate.getMonth();
    const prevYear = prevDate.getFullYear();

    let monthlyTotal = 0;
    let prevMonthTotal = 0;
    let prevAllMonthlyTotal = 0;
    let monthlyCount = 0;

    let emiMonthlyTotal = 0;
    let emiYearlyTotal = 0;
    let emiMonthlyCount = 0;
    let savingsMonthlyTotal = 0;
    let savingsYearlyTotal = 0;
    let savingsMonthlyCount = 0;

    expenses.forEach(exp => {
        const expDate = new Date(exp.Date);
        const amount = parseFloat(exp.Amount) || 0;
        if (isNaN(expDate.getTime())) return;

        const type = getEntryType(exp);
        const isCurrentYear = expDate.getFullYear() === currentYear;
        const isCurrentMonth = isCurrentYear && expDate.getMonth() === currentMonth;
        const isPrevMonth = expDate.getFullYear() === prevYear && expDate.getMonth() === prevMonth;

        if (isPrevMonth) {
            prevAllMonthlyTotal += amount;
        }

        if (type === 'EMI') {
            if (isCurrentYear) emiYearlyTotal += amount;
            if (isCurrentMonth) {
                emiMonthlyTotal += amount;
                emiMonthlyCount++;
            }
            return;
        }
        if (type === 'Savings') {
            if (isCurrentYear) savingsYearlyTotal += amount;
            if (isCurrentMonth) {
                savingsMonthlyTotal += amount;
                savingsMonthlyCount++;
            }
            return;
        }

        if (isCurrentMonth) {
            monthlyTotal += amount;
            monthlyCount++;
        }
        if (isPrevMonth) {
            prevMonthTotal += amount;
        }
    });

    const totalMonthlySpending = monthlyTotal + emiMonthlyTotal + savingsMonthlyTotal;
    const totalMonthlyCount = monthlyCount + emiMonthlyCount + savingsMonthlyCount;

    animateCurrencyValue(monthlyTotalEl, displayedMonthlyTotal, monthlyTotal);
    animateCurrencyValue(totalMonthlyEl, displayedTotalMonthly, totalMonthlySpending);
    displayedMonthlyTotal = monthlyTotal;
    displayedTotalMonthly = totalMonthlySpending;

    animateCurrencyValue(emiMonthlyTotalEl, displayedEmiTotal, emiMonthlyTotal);
    animateCurrencyValue(savingsMonthlyTotalEl, displayedSavingsTotal, savingsMonthlyTotal);
    displayedEmiTotal = emiMonthlyTotal;
    displayedSavingsTotal = savingsMonthlyTotal;

    if (emiMonthlyMetaEl) {
        emiMonthlyMetaEl.innerText = `${formatCompactCurrency(emiYearlyTotal)} YTD`;
    }
    if (savingsMonthlyMetaEl) {
        savingsMonthlyMetaEl.innerText = `${formatCompactCurrency(savingsYearlyTotal)} YTD`;
    }

    if (monthlyMetaEl) {
        monthlyMetaEl.innerText = `${monthlyCount} ${monthlyCount === 1 ? 'expense' : 'expenses'} this month`;
    }
    if (totalMonthlyMetaEl) {
        totalMonthlyMetaEl.innerText = `${totalMonthlyCount} ${totalMonthlyCount === 1 ? 'entry' : 'entries'} (Exp+EMI+Sav)`;
    }
    if (totalMonthlyBadge) {
        totalMonthlyBadge.className = 'trend-badge';
        if (prevAllMonthlyTotal > 0) {
            const diffPct = ((totalMonthlySpending - prevAllMonthlyTotal) / prevAllMonthlyTotal) * 100;
            const rounded = Math.abs(diffPct).toFixed(0);
            if (diffPct > 2) {
                totalMonthlyBadge.classList.add('up');
                totalMonthlyBadge.innerText = `▲ ${rounded}%`;
                totalMonthlyBadge.title = `Up ${rounded}% vs last month total (${formatCurrency(prevAllMonthlyTotal)})`;
            } else if (diffPct < -2) {
                totalMonthlyBadge.classList.add('down');
                totalMonthlyBadge.innerText = `▼ ${rounded}%`;
                totalMonthlyBadge.title = `Down ${rounded}% vs last month total (${formatCurrency(prevAllMonthlyTotal)})`;
            } else {
                totalMonthlyBadge.classList.add('neutral');
                totalMonthlyBadge.innerText = '≈ Flat';
            }
        } else {
            totalMonthlyBadge.classList.add('accent');
            totalMonthlyBadge.innerText = 'All';
        }
    }

    if (monthlyTrendBadge) {
        monthlyTrendBadge.className = 'trend-badge';
        if (prevMonthTotal > 0) {
            const diffPct = ((monthlyTotal - prevMonthTotal) / prevMonthTotal) * 100;
            const rounded = Math.abs(diffPct).toFixed(0);
            if (diffPct > 2) {
                monthlyTrendBadge.classList.add('up');
                monthlyTrendBadge.innerText = `▲ ${rounded}%`;
                monthlyTrendBadge.title = `Up ${rounded}% vs last month (${formatCurrency(prevMonthTotal)})`;
            } else if (diffPct < -2) {
                monthlyTrendBadge.classList.add('down');
                monthlyTrendBadge.innerText = `▼ ${rounded}%`;
                monthlyTrendBadge.title = `Down ${rounded}% vs last month (${formatCurrency(prevMonthTotal)})`;
            } else {
                monthlyTrendBadge.classList.add('neutral');
                monthlyTrendBadge.innerText = '≈ Flat';
            }
        } else if (monthlyTotal > 0) {
            monthlyTrendBadge.classList.add('accent');
            monthlyTrendBadge.innerText = 'Active';
        } else {
            monthlyTrendBadge.classList.add('neutral');
            monthlyTrendBadge.innerText = '—';
        }
    }

    populateBreakdownMonths();
    updateInsightsStrip();
    updateBreakdownChart();
    updateTrendChart();
    updateRecentList();
};

const getSelectedMonthYear = () => {
    const selectedYM = breakdownMonthSelector.value;
    if (!selectedYM) {
        const now = new Date();
        return { year: now.getFullYear(), month: now.getMonth() + 1, ym: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` };
    }
    const [selYear, selMonth] = selectedYM.split('-').map(Number);
    return { year: selYear, month: selMonth, ym: selectedYM };
};

const updateInsightsStrip = () => {
    const { year, month } = getSelectedMonthYear();
    const prevDate = new Date(year, month - 2, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonth = prevDate.getMonth() + 1;
    const prevMonthName = prevDate.toLocaleDateString('en-IN', { month: 'short' });

    const catTotals = {};
    let monthSum = 0;
    let prevMonthSum = 0;

    const insightSource = (dashboardTypeFilter === 'EMI' || dashboardTypeFilter === 'Savings')
        ? getDashboardEntries()
        : expenses.filter(exp => getEntryType(exp) === 'Expense');

    insightSource.forEach(exp => {
        const expDate = new Date(exp.Date);
        if (isNaN(expDate.getTime())) return;
        const amount = parseFloat(exp.Amount) || 0;
        const eYear = expDate.getFullYear();
        const eMonth = expDate.getMonth() + 1;

        if (eYear === year && eMonth === month) {
            const cat = exp.Category || 'Other';
            catTotals[cat] = (catTotals[cat] || 0) + amount;
            monthSum += amount;
        } else if (eYear === prevYear && eMonth === prevMonth) {
            prevMonthSum += amount;
        }
    });

    const topCat = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];

    const now = new Date();
    const isCurrentMonth = (year === now.getFullYear() && month === (now.getMonth() + 1));
    const daysDivisor = isCurrentMonth ? Math.max(1, now.getDate()) : new Date(year, month, 0).getDate();
    const dailyAvg = monthSum / daysDivisor;

    const prevDaysInMonth = new Date(prevYear, prevMonth, 0).getDate();
    const prevDailyAvg = prevMonthSum / prevDaysInMonth;

    if (insightTopCatVal) {
        insightTopCatVal.innerText = topCat ? `${topCat[0]} (${formatCompactCurrency(topCat[1])})` : '—';
        insightTopCatBtn.dataset.filterValue = topCat ? topCat[0] : '';
    }
    if (insightDailyAvgVal) {
        insightDailyAvgVal.innerText = formatCurrency(dailyAvg);
    }
    if (insightDailyAvgBadge) {
        insightDailyAvgBadge.className = 'trend-badge insight-delta';
        if (prevDailyAvg > 0) {
            const diffPct = ((dailyAvg - prevDailyAvg) / prevDailyAvg) * 100;
            const rounded = Math.abs(diffPct).toFixed(0);
            if (diffPct > 1) {
                insightDailyAvgBadge.classList.add('up');
                insightDailyAvgBadge.innerText = `▲ ${rounded}%`;
                if (insightDailyAvgBtn) insightDailyAvgBtn.title = `Up ${rounded}% vs ${prevMonthName} daily avg (${formatCurrency(prevDailyAvg)}/day)`;
            } else if (diffPct < -1) {
                insightDailyAvgBadge.classList.add('down');
                insightDailyAvgBadge.innerText = `▼ ${rounded}%`;
                if (insightDailyAvgBtn) insightDailyAvgBtn.title = `Down ${rounded}% vs ${prevMonthName} daily avg (${formatCurrency(prevDailyAvg)}/day)`;
            } else {
                insightDailyAvgBadge.classList.add('neutral');
                insightDailyAvgBadge.innerText = '≈ 0%';
                if (insightDailyAvgBtn) insightDailyAvgBtn.title = `Flat vs ${prevMonthName} daily avg (${formatCurrency(prevDailyAvg)}/day)`;
            }
            if (insightDailyAvgSub) {
                insightDailyAvgSub.innerText = `vs ${formatCompactCurrency(prevDailyAvg)}/d (${prevMonthName})`;
            }
        } else {
            insightDailyAvgBadge.classList.add('neutral');
            insightDailyAvgBadge.innerText = '—';
            if (insightDailyAvgSub) insightDailyAvgSub.innerText = '';
            if (insightDailyAvgBtn) insightDailyAvgBtn.title = 'Daily average this month';
        }
    }
    syncInsightPillsState();
};

const syncInsightPillsState = () => {
    if (insightTopCatBtn) {
        const isCatActive = activeFilter && activeFilter.type === 'category' && activeFilter.value === insightTopCatBtn.dataset.filterValue;
        insightTopCatBtn.classList.toggle('active', !!isCatActive);
    }
};

const setExpenseFilter = (filterObj) => {
    if (
        activeFilter &&
        filterObj &&
        activeFilter.type === filterObj.type &&
        activeFilter.value === filterObj.value &&
        activeFilter.monthYM === filterObj.monthYM
    ) {
        activeFilter = null;
    } else {
        activeFilter = filterObj;
    }
    syncInsightPillsState();
    updateBreakdownChart();
    updateRecentList();
};

if (insightTopCatBtn) {
    insightTopCatBtn.addEventListener('click', () => {
        const val = insightTopCatBtn.dataset.filterValue;
        if (!val) return;
        const { ym } = getSelectedMonthYear();
        setExpenseFilter({ type: 'category', value: val, monthYM: ym, label: `Category: ${val}` });
    });
}

if (insightDailyAvgBtn) {
    insightDailyAvgBtn.addEventListener('click', () => {
        trendMode = 'daily';
        document.querySelectorAll('[data-trend-mode]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.trendMode === 'daily');
        });
        updateTrendChart();
        trendChartCanvas.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
}

if (clearFilterBtn) {
    clearFilterBtn.addEventListener('click', () => {
        activeFilter = null;
        syncInsightPillsState();
        updateBreakdownChart();
        updateRecentList();
    });
}

if (monthlySummaryCard) {
    monthlySummaryCard.addEventListener('click', () => {
        const now = new Date();
        const label = now.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
        showMonthBreakdown(now.getMonth(), now.getFullYear(), label);
    });
}

if (totalMonthlySummaryCard) {
    totalMonthlySummaryCard.addEventListener('click', () => {
        openAllExpensesModal();
    });
}

const applyDashboardTypeFilter = (type) => {
    dashboardTypeFilter = type;
    activeFilter = null;
    syncInsightPillsState();
    updateDashboardTypeUI();
    updateInsightsStrip();
    updateBreakdownChart();
    updateTrendChart();
    updateRecentList();
};

const toggleDashboardTypeFilter = (type) => {
    const nextType = (dashboardTypeFilter === type && type !== 'All') ? 'All' : type;
    applyDashboardTypeFilter(nextType);
};

if (emiSummaryCard) {
    emiSummaryCard.addEventListener('click', () => toggleDashboardTypeFilter('EMI'));
}

if (savingsSummaryCard) {
    savingsSummaryCard.addEventListener('click', () => toggleDashboardTypeFilter('Savings'));
}

if (dashboardTypeTabs) {
    dashboardTypeTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-dashboard-type]');
        if (!btn) return;
        const type = btn.dataset.dashboardType;
        if (!type || type === dashboardTypeFilter) return;
        applyDashboardTypeFilter(type);
    });
}

const populateBreakdownMonths = () => {
    const currentSelection = breakdownMonthSelector.value;
    const monthsSet = new Set();
    
    // Always add current month
    const now = new Date();
    monthsSet.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
    
    expenses.forEach(exp => {
        const d = new Date(exp.Date);
        if (!isNaN(d.getTime())) {
            monthsSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
        }
    });
    
    const sortedMonths = Array.from(monthsSet).sort().reverse();
    
    breakdownMonthSelector.innerHTML = "";
    sortedMonths.forEach(ym => {
        const [year, month] = ym.split('-');
        const dateObj = new Date(parseInt(year), parseInt(month) - 1, 1);
        const monthName = dateObj.toLocaleString('en-IN', { month: 'short' });
        
        const option = document.createElement('option');
        option.value = ym;
        option.innerText = `${year}-${monthName.toUpperCase()}`; // e.g. 2026-JUL
        breakdownMonthSelector.appendChild(option);
    });
    
    if (currentSelection && sortedMonths.includes(currentSelection)) {
        breakdownMonthSelector.value = currentSelection;
    } else {
        const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        breakdownMonthSelector.value = sortedMonths.includes(currentYM) ? currentYM : sortedMonths[0];
    }
};

const updateBreakdownChart = () => {
    const selectedYM = breakdownMonthSelector.value;
    if (!selectedYM) return;
    
    const [selYear, selMonth] = selectedYM.split('-').map(Number);
    const totals = {};
    
    getDashboardEntries().forEach(exp => {
        const expDate = new Date(exp.Date);
        const amount = parseFloat(exp.Amount) || 0;
        
        if (isNaN(expDate.getTime())) return;
        
        if (expDate.getFullYear() === selYear && (expDate.getMonth() + 1) === selMonth) {
            const key = breakdownBy === 'account' ? (exp['Paid From'] || 'Unknown') : (exp.Category || 'Other');
            totals[key] = (totals[key] || 0) + amount;
        }
    });
    
    updateChart(totals, selectedYM);
};

breakdownMonthSelector.addEventListener('change', () => {
    activeFilter = null;
    updateInsightsStrip();
    updateBreakdownChart();
    if (trendMode === 'daily') {
        updateTrendChart();
    }
    updateRecentList();
});

document.querySelectorAll('[data-breakdown-by]').forEach(btn => {
    btn.addEventListener('click', () => {
        const mode = btn.dataset.breakdownBy;
        if (mode === breakdownBy) return;
        breakdownBy = mode;
        document.querySelectorAll('[data-breakdown-by]').forEach(b => b.classList.toggle('active', b.dataset.breakdownBy === mode));
        updateBreakdownChart();
    });
});

if (toggleChartTypeBtn) {
    toggleChartTypeBtn.addEventListener('click', () => {
        breakdownChartType = breakdownChartType === 'bar' ? 'doughnut' : 'bar';
        toggleChartTypeBtn.classList.toggle('active', breakdownChartType === 'doughnut');
        updateBreakdownChart();
        showToast(breakdownChartType === 'doughnut' ? 'Switched to Doughnut view' : 'Switched to Bar view');
    });
}

document.querySelectorAll('[data-trend-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
        const mode = btn.dataset.trendMode;
        if (mode === trendMode) return;
        trendMode = mode;
        document.querySelectorAll('[data-trend-mode]').forEach(b => b.classList.toggle('active', b.dataset.trendMode === mode));
        updateTrendChart();
    });
});

const renderExpenses = (expenseArray, container) => {
    container.innerHTML = "";
    if (expenseArray.length === 0) {
        container.innerHTML = "<p class='text-muted' style='text-align: center; padding: 1.25rem;'>No matching expenses found.</p>";
        return;
    }
    
    expenseArray.forEach(exp => {
        const div = document.createElement('div');
        div.className = 'recent-item';
        
        const d = new Date(exp.Date);
        const dateStr = isNaN(d.getTime()) ? escapeHtml(exp.Date) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        const catMeta = getCategoryMeta(exp.Category);
        const entryType = getEntryType(exp);
        const typeBadge = entryType === 'EMI'
            ? '<span class="entry-type-pill emi">EMI</span>'
            : (entryType === 'Savings' ? '<span class="entry-type-pill savings">Savings</span>' : '');
        const isSavings = entryType === 'Savings';
        const amountClass = isSavings ? 'text-success' : 'text-danger';
        const amountPrefix = isSavings ? '+' : '-';
        const safeDesc = escapeHtml(exp.Description || exp.Category);
        const safeCat = escapeHtml(exp.Category || 'Other');
        const safeAcc = escapeHtml(exp['Paid From'] || 'Unknown');
        
        div.innerHTML = `
            <div class="recent-item-left">
                <div class="cat-avatar" style="background: ${catMeta.bg}; color: ${catMeta.color};">${catMeta.icon}</div>
                <div class="recent-item-info">
                    <h4>${safeDesc}${typeBadge}</h4>
                    <p>${dateStr} • ${safeCat} • ${safeAcc}</p>
                </div>
            </div>
            <div class="recent-item-right">
                <div class="recent-item-amount ${amountClass}">
                    ${amountPrefix}${formatCurrency(parseFloat(exp.Amount) || 0)}
                </div>
                <button class="icon-btn edit-btn" data-row="${exp.id}" title="Edit Expense">
                    <svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                </button>
                <button class="icon-btn delete-btn" data-row="${exp.id}" title="Delete Expense">
                    <svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                </button>
            </div>
        `;
        container.appendChild(div);
    });
};

const updateRecentList = () => {
    const baseEntries = getDashboardEntries();
    let filtered = [...baseEntries].reverse();

    if (activeFilter) {
        filtered = filtered.filter(exp => {
            const d = new Date(exp.Date);
            if (isNaN(d.getTime())) return false;
            const expYM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            if (activeFilter.monthYM && expYM !== activeFilter.monthYM) return false;
            if (activeFilter.type === 'category') return (exp.Category || 'Other') === activeFilter.value;
            if (activeFilter.type === 'account') return (exp['Paid From'] || 'Unknown') === activeFilter.value;
            if (activeFilter.type === 'day') return d.getDate() === Number(activeFilter.value);
            return true;
        });

        const totalFiltered = filtered.reduce((sum, e) => sum + (parseFloat(e.Amount) || 0), 0);
        if (activeFilterBanner && activeFilterLabel) {
            activeFilterLabel.innerText = `${activeFilter.label} • ${filtered.length} items (${formatCurrency(totalFiltered)})`;
            activeFilterBanner.classList.remove('hidden');
        }
        if (recentCountBadge) {
            recentCountBadge.innerText = `${filtered.length} matched`;
        }
        renderExpenses(filtered.slice(0, 12), recentExpensesList);
    } else {
        if (activeFilterBanner) activeFilterBanner.classList.add('hidden');
        const recent = filtered.slice(0, 5);
        if (recentCountBadge) {
            recentCountBadge.innerText = `${recent.length} of ${baseEntries.length}`;
        }
        renderExpenses(recent, recentExpensesList);
    }
};

// Event Delegation for Edit & Delete buttons
document.getElementById('app-container').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('.edit-btn');
    const deleteBtn = e.target.closest('.delete-btn');
    
    if (editBtn) {
        const row = editBtn.getAttribute('data-row');
        const exp = expenses.find(e => e.id == row);
        if (exp) {
            editingRowIndex = row;
            setAddModalEntryType(getEntryType(exp), true);
            document.getElementById('update-btn').innerText = 'Update';
            
            // Format date to YYYY-MM-DD
            let formattedDate = "";
            if (exp.Date) {
                const d = new Date(exp.Date);
                const yyyy = d.getFullYear();
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                formattedDate = `${yyyy}-${mm}-${dd}`;
            }
            
            document.getElementById('exp-date').value = formattedDate;
            document.getElementById('exp-amount').value = exp.Amount;
            document.getElementById('exp-account').value = exp['Paid From'];
            const expCatSelect = document.getElementById('exp-category');
            if (exp.Category && !Array.from(expCatSelect.options).some(o => o.value === exp.Category)) {
                const extraOpt = document.createElement('option');
                extraOpt.value = exp.Category;
                extraOpt.innerText = exp.Category;
                expCatSelect.appendChild(extraOpt);
            }
            expCatSelect.value = exp.Category;
            document.getElementById('exp-desc').value = exp.Description;
            
            allExpensesModal.classList.remove('show');
            addModal.classList.add('show');
            document.body.style.overflow = 'hidden';
        }
    }
    
    if (deleteBtn) {
        const row = deleteBtn.getAttribute('data-row');
        
        if (confirm("Are you sure you want to delete this expense?")) {
            showLoading("Deleting Expense...");
            try {
                await db.collection("expenses").doc(row).delete();
                expenses = expenses.filter(exp => exp.id != row);
                updateDashboard();
                if (allExpensesModal.classList.contains('show')) {
                    renderFilteredAllExpenses();
                }
                showToast('Expense deleted');
                syncToGoogleSheets().catch(err => console.error("Google Sheets sync after delete failed:", err));
            } catch (error) {
                console.error("Error deleting expense:", error);
                alert("Failed to delete expense.");
            } finally {
                hideLoading();
            }
        }
    }
});


let touchStartX = 0;
let touchStartY = 0;
let touchStartTime = 0;
let lastChartSelectTime = 0;

const handleChartBarTap = (clientY) => {
    if (breakdownChartType !== 'bar' || !chartInstance || !chartInstance.scales || !chartInstance.scales.y) return;

    const now = Date.now();
    if (now - lastChartSelectTime < 300) return;

    const rect = categoryChartCanvas.getBoundingClientRect();
    const clickY = clientY - rect.top;
    const yScale = chartInstance.scales.y;

    if (clickY < yScale.top - 15 || clickY > yScale.bottom + 15) return;

    const rawIndex = yScale.getValueForPixel(clickY);
    if (isNaN(rawIndex)) return;

    const index = Math.round(rawIndex);
    const labels = chartInstance.data.labels;
    if (index >= 0 && index < labels.length) {
        lastChartSelectTime = now;
        const label = labels[index];
        const { ym } = getSelectedMonthYear();
        const prefix = breakdownBy === 'account' ? 'Account' : 'Category';
        setExpenseFilter({ type: breakdownBy, value: label, monthYM: ym, label: `${prefix}: ${label}` });
    }
};

categoryChartCanvas.addEventListener('pointerdown', (e) => {
    touchStartX = e.clientX;
    touchStartY = e.clientY;
    touchStartTime = Date.now();
});

categoryChartCanvas.addEventListener('pointerup', (e) => {
    const deltaX = Math.abs(e.clientX - touchStartX);
    const deltaY = Math.abs(e.clientY - touchStartY);
    const duration = Date.now() - touchStartTime;
    if (deltaX < 15 && deltaY < 15 && duration < 500) {
        handleChartBarTap(e.clientY);
    }
});

const updateChart = (totalsMap, selectedYM) => {
    const sortedItems = Object.entries(totalsMap).sort((a, b) => b[1] - a[1]);
    const labels = sortedItems.map(item => item[0]);
    const data = sortedItems.map(item => item[1]);
    const totalSum = data.reduce((a, b) => a + b, 0);

    const baseColors = [
        '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6',
        '#8b5cf6', '#14b8a6', '#f43f5e', '#a855f7', '#f97316',
        '#06b6d4', '#84cc16', '#ef4444'
    ];

    const bgColors = labels.map((lbl, i) => {
        const hex = baseColors[i % baseColors.length];
        if (
            activeFilter &&
            activeFilter.type === breakdownBy &&
            activeFilter.monthYM === selectedYM &&
            activeFilter.value !== lbl
        ) {
            return `${hex}44`; // Dim unselected items
        }
        return hex;
    });

    if (chartInstance) {
        chartInstance.destroy();
    }

    const chartContainer = categoryChartCanvas.parentElement;
    if (breakdownChartType === 'bar' && labels.length > 5) {
        chartContainer.style.height = `${Math.max(250, labels.length * 40)}px`;
    } else {
        chartContainer.style.height = '250px';
    }

    if (labels.length === 0) {
        chartInstance = new Chart(categoryChartCanvas, {
            type: 'doughnut',
            data: { labels: ['No data'], datasets: [{ data: [1], backgroundColor: ['rgba(255,255,255,0.06)'], borderWidth: 0 }] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, cutout: '72%' }
        });
        return;
    }

    if (breakdownChartType === 'doughnut') {
        chartInstance = new Chart(categoryChartCanvas, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data,
                    backgroundColor: bgColors,
                    borderWidth: 2,
                    borderColor: 'rgba(15, 17, 26, 0.8)',
                    hoverOffset: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '64%',
                animation: { duration: 480, easing: 'easeOutQuart' },
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { color: '#cbd5e1', font: { family: 'Inter', size: 11 }, boxWidth: 12, padding: 12 }
                    },
                    tooltip: {
                        callbacks: {
                            label: (context) => {
                                const val = context.parsed;
                                const pct = totalSum > 0 ? ((val / totalSum) * 100).toFixed(1) : 0;
                                return ` ${formatCurrency(val)} (${pct}%)`;
                            }
                        }
                    }
                },
                onClick: (e, elements) => {
                    if (elements.length > 0) {
                        const label = labels[elements[0].index];
                        const prefix = breakdownBy === 'account' ? 'Account' : 'Category';
                        setExpenseFilter({ type: breakdownBy, value: label, monthYM: selectedYM, label: `${prefix}: ${label}` });
                    }
                }
            }
        });
        return;
    }

    chartInstance = new Chart(categoryChartCanvas, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: bgColors,
                borderWidth: 0,
                borderRadius: 6,
                hoverBackgroundColor: labels.map((_, i) => baseColors[i % baseColors.length])
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 480, easing: 'easeOutQuart' },
            layout: {
                padding: { right: 92 }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (context) => {
                            const val = context.parsed.x;
                            const pct = totalSum > 0 ? ((val / totalSum) * 100).toFixed(1) : 0;
                            return ` ${formatCurrency(val)} (${pct}%)`;
                        }
                    }
                }
            },
            scales: {
                x: { display: false, beginAtZero: true },
                y: {
                    grid: { display: false },
                    ticks: { color: '#cbd5e1', font: { family: 'Inter', size: 12 } }
                }
            },
            onClick: (e, elements, chart) => {
                const clientY = (e.native && e.native.clientY) || (e.y !== undefined ? e.y + chart.canvas.getBoundingClientRect().top : null);
                if (clientY !== null) {
                    handleChartBarTap(clientY);
                } else if (elements.length > 0) {
                    const now = Date.now();
                    if (now - lastChartSelectTime < 300) return;
                    lastChartSelectTime = now;
                    const label = labels[elements[0].index];
                    const prefix = breakdownBy === 'account' ? 'Account' : 'Category';
                    setExpenseFilter({ type: breakdownBy, value: label, monthYM: selectedYM, label: `${prefix}: ${label}` });
                }
            }
        },
        plugins: [{
            id: 'barLabels',
            afterDatasetsDraw: (chart) => {
                const { ctx } = chart;
                ctx.save();
                ctx.font = '500 11px Inter, sans-serif';
                ctx.fillStyle = '#f8fafc';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';

                chart.data.datasets.forEach((dataset, i) => {
                    const meta = chart.getDatasetMeta(i);
                    meta.data.forEach((bar, index) => {
                        const value = dataset.data[index];
                        if (value > 0) {
                            const pct = totalSum > 0 ? Math.round((value / totalSum) * 100) : 0;
                            ctx.fillText(`${formatCompactCurrency(value)} (${pct}%)`, bar.x + 8, bar.y);
                        }
                    });
                });
                ctx.restore();
            }
        }]
    });
};

const updateTrendChart = () => {
    if (trendChartInstance) {
        trendChartInstance.destroy();
    }

    const ctx = trendChartCanvas.getContext('2d');
    const barGradient = ctx.createLinearGradient(0, 0, 0, 240);
    barGradient.addColorStop(0, 'rgba(99, 102, 241, 0.92)');
    barGradient.addColorStop(1, 'rgba(99, 102, 241, 0.25)');

    if (trendMode === 'daily') {
        const { year, month, ym } = getSelectedMonthYear();
        const daysInMonth = new Date(year, month, 0).getDate();
        const monthName = new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
        if (trendCardTitle) {
            trendCardTitle.innerText = dashboardTypeFilter === 'All'
                ? `Daily Pulse (${monthName})`
                : `Daily Pulse (${monthName}) • ${dashboardTypeFilter}`;
        }
        if (trendCardHint) trendCardHint.innerText = 'Tap a day bar to filter entries';

        const dailyTotals = Array(daysInMonth).fill(0);
        getDashboardEntries().forEach(exp => {
            const d = new Date(exp.Date);
            if (isNaN(d.getTime())) return;
            if (d.getFullYear() === year && (d.getMonth() + 1) === month) {
                const dayIdx = d.getDate() - 1;
                if (dayIdx >= 0 && dayIdx < daysInMonth) {
                    dailyTotals[dayIdx] += (parseFloat(exp.Amount) || 0);
                }
            }
        });

        const dayLabels = Array.from({ length: daysInMonth }, (_, i) => String(i + 1));
        trendChartInstance = new Chart(trendChartCanvas, {
            type: 'bar',
            data: {
                labels: dayLabels,
                datasets: [{
                    label: 'Daily Spend',
                    data: dailyTotals,
                    backgroundColor: barGradient,
                    borderColor: '#818cf8',
                    borderWidth: 1,
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 420 },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(255, 255, 255, 0.08)' },
                        ticks: { color: '#94a3b8', callback: (v) => formatCompactCurrency(v) }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: '#94a3b8', maxRotation: 0, autoSkip: true, maxTicksLimit: 10 }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            title: (items) => `${monthName} • Day ${items[0].label}`,
                            label: (c) => ` ${formatCurrency(c.parsed.y)}`
                        }
                    }
                },
                onClick: (e, elements) => {
                    if (elements.length > 0) {
                        const dayNum = Number(dayLabels[elements[0].index]);
                        setExpenseFilter({ type: 'day', value: String(dayNum), monthYM: ym, label: `Day ${dayNum} (${monthName})` });
                    }
                }
            }
        });
        return;
    }

    if (trendCardTitle) {
        const typeTitle = dashboardTypeFilter === 'All' ? 'Last 6 Months Trend' : `Last 6 Months (${dashboardTypeFilter})`;
        trendCardTitle.innerText = typeTitle;
    }
    if (trendCardHint) trendCardHint.innerText = 'Tap a bar for account split';

    // Generate last 6 months labels
    const labels = [];
    const monthlyData = [];
    const now = new Date();
    
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        labels.push(d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }));
        monthlyData.push({ month: d.getMonth(), year: d.getFullYear(), total: 0 });
    }
    
    getDashboardEntries().forEach(exp => {
        const expDate = new Date(exp.Date);
        if (isNaN(expDate.getTime())) return;
        const amount = parseFloat(exp.Amount) || 0;
        const target = monthlyData.find(m => m.month === expDate.getMonth() && m.year === expDate.getFullYear());
        if (target) target.total += amount;
    });
    
    const data = monthlyData.map(m => m.total);
    
    trendChartInstance = new Chart(trendChartCanvas, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    type: 'line',
                    label: 'Trend',
                    data: data,
                    borderColor: '#10b981',
                    backgroundColor: '#10b981',
                    borderWidth: 2.5,
                    pointRadius: 4,
                    pointHoverRadius: 7,
                    pointBackgroundColor: '#10b981',
                    pointBorderColor: '#090b12',
                    pointBorderWidth: 2,
                    tension: 0.35,
                    fill: false
                },
                {
                    type: 'bar',
                    label: dashboardTypeFilter === 'All' ? 'All Entries' : dashboardTypeFilter,
                    data: data,
                    backgroundColor: barGradient,
                    borderColor: '#818cf8',
                    borderWidth: 1,
                    borderRadius: 6
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 500, easing: 'easeOutQuart' },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.08)' },
                    ticks: { color: '#94a3b8', callback: (v) => formatCompactCurrency(v) }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#cbd5e1' }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: { color: '#cbd5e1', font: { family: 'Inter', size: 11 }, usePointStyle: true }
                },
                tooltip: {
                    callbacks: {
                        label: (c) => ` ${c.dataset.label}: ${formatCurrency(c.parsed.y)}`
                    }
                }
            },
            onClick: (e, elements) => {
                if (elements.length > 0) {
                    const idx = elements[0].index;
                    const targetMonth = monthlyData[idx];
                    showMonthBreakdown(targetMonth.month, targetMonth.year, labels[idx]);
                }
            }
        },
        plugins: [{
            id: 'barTotal',
            afterDatasetsDraw: (chart) => {
                const { ctx } = chart;
                ctx.save();
                ctx.font = '600 10.5px Inter, sans-serif';
                ctx.fillStyle = '#e2e8f0';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                chart.data.datasets.forEach((dataset, i) => {
                    if (dataset.type === 'bar') {
                        const meta = chart.getDatasetMeta(i);
                        meta.data.forEach((bar, index) => {
                            const value = dataset.data[index];
                            if (value > 0) {
                                ctx.fillText(formatCompactCurrency(value), bar.x, bar.y - 6);
                            }
                        });
                    }
                });
                ctx.restore();
            }
        }]
    });
};

const showMonthBreakdown = (month, year, label) => {
    const typeLabel = dashboardTypeFilter === 'All' ? 'Paid From' : `${dashboardTypeFilter} • Paid From`;
    breakdownMonthTitle.innerText = `${label} - ${typeLabel}`;
    
    const accountTotals = {};
    let totalForMonth = 0;
    
    getDashboardEntries().forEach(exp => {
        const expDate = new Date(exp.Date);
        if (isNaN(expDate.getTime())) return;
        
        if (expDate.getMonth() === month && expDate.getFullYear() === year) {
            const amount = parseFloat(exp.Amount) || 0;
            const account = exp['Paid From'] || 'Unknown';
            accountTotals[account] = (accountTotals[account] || 0) + amount;
            totalForMonth += amount;
        }
    });
    
    const sortedAccounts = Object.entries(accountTotals).sort((a, b) => b[1] - a[1]);
    
    const colors = [
        '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6',
        '#8b5cf6', '#14b8a6', '#f43f5e', '#ef4444'
    ];
    
    if (breakdownChartInstance) {
        breakdownChartInstance.destroy();
    }
    
    breakdownChartInstance = new Chart(breakdownChartCanvas, {
        type: 'doughnut',
        data: {
            labels: sortedAccounts.map(a => a[0]),
            datasets: [{
                data: sortedAccounts.map(a => a[1]),
                backgroundColor: colors.slice(0, sortedAccounts.length),
                borderWidth: 0,
                hoverOffset: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: { color: '#cbd5e1', font: { family: 'Inter' } }
                },
                tooltip: {
                    callbacks: {
                        label: (c) => ` ${formatCurrency(c.parsed)}`
                    }
                }
            },
            cutout: '70%'
        }
    });
    
    breakdownList.innerHTML = "";
    if (sortedAccounts.length === 0) {
        breakdownList.innerHTML = "<p class='text-muted' style='text-align: center;'>No expenses for this month.</p>";
    } else {
        sortedAccounts.forEach(([account, amount]) => {
            const div = document.createElement('div');
            div.style.display = 'flex';
            div.style.justifyContent = 'space-between';
            div.style.padding = '0.75rem 0';
            div.style.borderBottom = '1px solid var(--card-border)';
            
            const percent = ((amount / totalForMonth) * 100).toFixed(1);
            
            div.innerHTML = `
                <div>
                    <h4 style="margin: 0; font-size: 0.95rem;">${escapeHtml(account)}</h4>
                    <span style="font-size: 0.8rem; color: var(--text-muted);">${percent}%</span>
                </div>
                <div style="font-weight: 600;">${formatCurrency(amount)}</div>
            `;
            breakdownList.appendChild(div);
        });
        if (breakdownList.lastChild) {
            breakdownList.lastChild.style.borderBottom = 'none';
        }
    }
    
    breakdownModal.classList.add('show');
    document.body.style.overflow = 'hidden';
};

// All Expenses Modal Search & Filter Logic
const populateAllExpenseFilters = () => {
    if (!allMonthFilter || !allCategoryFilter) return;

    const monthsSet = new Set();
    const catsSet = new Set();
    expenses.forEach(exp => {
        const d = new Date(exp.Date);
        if (!isNaN(d.getTime())) {
            monthsSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
        }
        if (exp.Category) catsSet.add(exp.Category);
    });

    const prevMonth = allMonthFilter.value || 'all';
    allMonthFilter.innerHTML = '<option value="all">All Months</option>';
    Array.from(monthsSet).sort().reverse().forEach(ym => {
        const [y, m] = ym.split('-');
        const label = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
        const opt = document.createElement('option');
        opt.value = ym;
        opt.innerText = label;
        allMonthFilter.appendChild(opt);
    });
    allMonthFilter.value = Array.from(monthsSet).includes(prevMonth) ? prevMonth : 'all';

    const prevCat = allCategoryFilter.value || 'all';
    allCategoryFilter.innerHTML = '<option value="all">All Categories</option>';
    Array.from(catsSet).sort().forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.innerText = cat;
        allCategoryFilter.appendChild(opt);
    });
    allCategoryFilter.value = Array.from(catsSet).includes(prevCat) ? prevCat : 'all';
};

const renderFilteredAllExpenses = () => {
    const query = (allSearchInput ? allSearchInput.value : '').trim().toLowerCase();
    const typeVal = allTypeFilter ? allTypeFilter.value : 'all';
    const monthVal = allMonthFilter ? allMonthFilter.value : 'all';
    const catVal = allCategoryFilter ? allCategoryFilter.value : 'all';

    // Order full list strictly by Date of expense (latest expense date first), with creation time as tie-breaker
    const filtered = [...expenses]
        .sort((a, b) => {
            const dateDiff = (new Date(b.Date).getTime() || 0) - (new Date(a.Date).getTime() || 0);
            if (dateDiff !== 0) return dateDiff;
            return getCreatedAtMs(b) - getCreatedAtMs(a);
        })
        .filter(exp => {
            if (typeVal !== 'all' && getEntryType(exp) !== typeVal) return false;
            if (monthVal !== 'all') {
                const d = new Date(exp.Date);
                if (isNaN(d.getTime())) return false;
                const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                if (ym !== monthVal) return false;
            }
            if (catVal !== 'all' && (exp.Category || '') !== catVal) return false;
            if (query) {
                const hay = `${exp.Description || ''} ${exp.Category || ''} ${exp['Paid From'] || ''} ${exp.Amount || ''} ${getEntryType(exp)}`.toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        });

    const total = filtered.reduce((sum, e) => sum + (parseFloat(e.Amount) || 0), 0);
    if (allFilteredSummary) {
        allFilteredSummary.innerHTML = `<span>${filtered.length} ${filtered.length === 1 ? 'item' : 'items'} • ${formatCurrency(total)}</span><span>Sorted by Date &darr;</span>`;
    }
    renderExpenses(filtered, allExpensesList);
};

const openAllExpensesModal = () => {
    if (allSearchInput) allSearchInput.value = '';
    if (allTypeFilter) allTypeFilter.value = dashboardTypeFilter === 'All' ? 'all' : dashboardTypeFilter;
    populateAllExpenseFilters();
    renderFilteredAllExpenses();
    allExpensesModal.classList.add('show');
    document.body.style.overflow = 'hidden';
};

if (allSearchInput) allSearchInput.addEventListener('input', renderFilteredAllExpenses);
if (allTypeFilter) allTypeFilter.addEventListener('change', renderFilteredAllExpenses);
if (allMonthFilter) allMonthFilter.addEventListener('change', renderFilteredAllExpenses);
if (allCategoryFilter) allCategoryFilter.addEventListener('change', renderFilteredAllExpenses);

// Quick Amount Chips
if (quickAmountsEl && expAmountInput) {
    quickAmountsEl.addEventListener('click', (e) => {
        const chip = e.target.closest('.quick-amt-chip');
        if (!chip) return;
        const val = chip.dataset.amt;
        if (val === 'clear') {
            expAmountInput.value = '';
        } else {
            const current = parseFloat(expAmountInput.value) || 0;
            expAmountInput.value = (current + parseFloat(val)).toString();
        }
        expAmountInput.focus();
    });
}

const setAddModalEntryType = (entryType, isEditMode = !!editingRowIndex) => {
    currentEntryType = entryType === 'EMI' || entryType === 'Savings' ? entryType : 'Expense';
    if (entryTypeSelector) {
        entryTypeSelector.querySelectorAll('[data-entry-type]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.entryType === currentEntryType);
        });
    }
    const modalTitleEl = document.querySelector('#add-modal h2');
    if (modalTitleEl) {
        modalTitleEl.innerText = isEditMode ? `Edit ${currentEntryType}` : `Add ${currentEntryType}`;
    }
    if (expCategoryLabel) {
        expCategoryLabel.innerText = `${currentEntryType} Category`;
    }
    const descInput = document.getElementById('exp-desc');
    if (descInput) {
        descInput.placeholder = currentEntryType === 'EMI'
            ? 'e.g. HDFC Home Loan EMI'
            : (currentEntryType === 'Savings' ? 'e.g. Nifty 50 SIP / RD' : 'What was this for?');
    }
    populateDropdowns(currentEntryType);

    if (recurringOptionsBox) {
        const showRecurring = !isEditMode && (currentEntryType === 'EMI' || currentEntryType === 'Savings');
        recurringOptionsBox.classList.toggle('hidden', !showRecurring);
        if (!showRecurring && expRecurringToggle) {
            expRecurringToggle.checked = false;
            if (recurringMonthsWrap) recurringMonthsWrap.classList.add('hidden');
            if (expTotalMonthsInput) expTotalMonthsInput.value = '';
        }
    }
};

if (entryTypeSelector) {
    entryTypeSelector.querySelectorAll('[data-entry-type]').forEach((btn) => {
        btn.addEventListener('click', () => {
            setAddModalEntryType(btn.dataset.entryType);
        });
    });
}

if (expRecurringToggle) {
    expRecurringToggle.addEventListener('change', () => {
        if (recurringMonthsWrap) {
            recurringMonthsWrap.classList.toggle('hidden', !expRecurringToggle.checked);
        }
    });
}

// Modal Logic
fabAdd.addEventListener('click', () => {
    editingRowIndex = null;
    document.getElementById('update-btn').innerText = 'Add';
    
    addExpenseForm.reset();
    const defaultType = (dashboardTypeFilter === 'EMI' || dashboardTypeFilter === 'Savings') ? dashboardTypeFilter : 'Expense';
    setAddModalEntryType(defaultType, false);
    
    // Set default date to today
    const today = new Date().toISOString().split('T')[0];
    expDateInput.value = today;
    
    addModal.classList.add('show');
    document.body.style.overflow = 'hidden';
});

closeModalBtn.addEventListener('click', () => {
    addModal.classList.remove('show');
    document.body.style.overflow = '';
});

closeSuccessBtn.addEventListener('click', () => {
    successModal.classList.remove('show');
    document.body.style.overflow = '';
});

closeBreakdownBtn.addEventListener('click', () => {
    breakdownModal.classList.remove('show');
    document.body.style.overflow = '';
});

viewAllBtn.addEventListener('click', openAllExpensesModal);
if (headerViewAllBtn) headerViewAllBtn.addEventListener('click', openAllExpensesModal);

closeAllExpensesBtn.addEventListener('click', () => {
    allExpensesModal.classList.remove('show');
    document.body.style.overflow = '';
});

// Close modals on backdrop tap or Escape key
document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.remove('show');
            document.body.style.overflow = '';
        }
    });
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal.show').forEach(modal => {
            modal.classList.remove('show');
        });
        document.body.style.overflow = '';
    }
});

// Form Submission
addExpenseForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const date = document.getElementById('exp-date').value;
    const amount = document.getElementById('exp-amount').value;
    const account = document.getElementById('exp-account').value;
    const category = document.getElementById('exp-category').value;
    const desc = document.getElementById('exp-desc').value;
    const entryType = currentEntryType || 'Expense';
    const isRecurring = !editingRowIndex && expRecurringToggle && expRecurringToggle.checked && (entryType === 'EMI' || entryType === 'Savings');
    const totalMonthsVal = (isRecurring && expTotalMonthsInput && expTotalMonthsInput.value)
        ? Math.max(1, parseInt(expTotalMonthsInput.value, 10))
        : null;
    
    const isEdit = !!editingRowIndex;
    showLoading(isEdit ? "Updating..." : "Adding...");
    try {
        const numericAmount = parseFloat(amount);
        if (isEdit) {
            await db.collection("expenses").doc(editingRowIndex).update({
                Type: entryType,
                Date: date,
                Amount: numericAmount,
                'Paid From': account,
                Category: category,
                Description: desc
            });
            const expIndex = expenses.findIndex(e => e.id == editingRowIndex);
            if (expIndex !== -1) {
                expenses[expIndex] = {
                    ...expenses[expIndex],
                    Type: entryType,
                    'Date': date,
                    'Amount': numericAmount,
                    'Paid From': account,
                    'Category': category,
                    'Description': desc
                };
            }
        } else {
            const docRef = await db.collection("expenses").add({
                profile: currentProfile,
                Type: entryType,
                Date: date,
                Amount: numericAmount,
                'Paid From': account,
                Category: category,
                Description: desc,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            if (isRecurring) {
                const dayPart = date && date.includes('-') ? Number(date.split('-')[2]) : new Date().getDate();
                const loggedYM = date ? date.slice(0, 7) : '';
                const tplPayload = {
                    profile: currentProfile,
                    Type: entryType,
                    Amount: numericAmount,
                    'Paid From': account,
                    Category: category,
                    Description: desc,
                    dayOfMonth: Math.min(31, Math.max(1, dayPart || 1)),
                    totalMonths: totalMonthsVal,
                    monthsLogged: 1,
                    lastLoggedYM: loggedYM,
                    active: totalMonthsVal === 1 ? false : true,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                };
                const tplRef = await db.collection("recurring").add(tplPayload);
                recurringTemplates.push({ id: tplRef.id, ...tplPayload });
            }

            const addedAtMs = Math.max(Date.now(), lastAddedTimestamp + 1);
            lastAddedTimestamp = addedAtMs;
            expenses.push({
                id: docRef.id,
                Type: entryType,
                'Date': date,
                'Amount': numericAmount,
                'Paid From': account,
                'Category': category,
                'Description': desc,
                createdAt: addedAtMs
            });
            sortExpensesByAddedOrder(expenses);
        }

        syncToGoogleSheets().catch(err => console.error("Google Sheets sync failed:", err));
        
        updateDashboard();
        if (allExpensesModal.classList.contains('show')) {
            populateAllExpenseFilters();
            renderFilteredAllExpenses();
        }
        addExpenseForm.reset();
        addModal.classList.remove('show');
        document.body.style.overflow = '';
        
        document.querySelector('#success-modal h2').innerText = isEdit ? 'Update Successful' : `${entryType} Added`;
        document.querySelector('#success-modal p').innerText = isEdit
            ? `Your ${entryType.toLowerCase()} has been updated.`
            : (isRecurring ? `Saved and scheduled monthly on day ${Number(date.split('-')[2]) || 1}.` : `Your ${entryType.toLowerCase()} has been added.`);
        successModal.classList.add('show');
        document.body.style.overflow = 'hidden';
    } catch (error) {
        console.error("Error saving expense:", error);
        alert("Failed to save to Firebase.");
    } finally {
        hideLoading();
    }
});

// Settings Modals Logic
settingsBtn.addEventListener('click', () => {
    settingsModal.classList.add('show');
    document.body.style.overflow = 'hidden';
});

closeSettingsBtn.addEventListener('click', () => {
    settingsModal.classList.remove('show');
    document.body.style.overflow = '';
});

// Change Password
optChangePassword.addEventListener('click', () => {
    settingsModal.classList.remove('show');
    changePwdForm.reset();
    pwdError.innerText = "";
    changePasswordModal.classList.add('show');
});

closeChangePwdBtn.addEventListener('click', () => {
    changePasswordModal.classList.remove('show');
    document.body.style.overflow = '';
});

changePwdForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const oldPin = document.getElementById('old-pin').value;
    const newPin = document.getElementById('new-pin').value;
    const confirmPin = document.getElementById('confirm-pin').value;
    
    if (oldPin !== userPin) {
        pwdError.innerText = "Old PIN is incorrect.";
        return;
    }
    if (newPin !== confirmPin) {
        pwdError.innerText = "New PINs do not match.";
        return;
    }
    if (newPin.length !== 4) {
        pwdError.innerText = "PIN must be 4 digits.";
        return;
    }
    
    pwdError.innerText = "";
    showLoading("Updating Password...");
    
    try {
        const oldVaultPin = vaultPin || oldPin;
        await db.collection("settings").doc(currentProfile).set({ pin: newPin }, { merge: true });
        await reencryptAllPasswordsForNewPin(oldVaultPin, newPin);
        fetch(SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ profile: currentProfile, pin: oldPin, action: 'change_password', new_pin: newPin })
        }).catch(err => console.error("Failed to sync PIN to Google Sheets:", err));
        userPin = newPin; // Update locally
        vaultPin = newPin;
        localStorage.setItem('appPin', newPin);
        changePasswordModal.classList.remove('show');
        document.body.style.overflow = '';
        
        document.querySelector('#success-modal h2').innerText = 'Password Updated';
        document.querySelector('#success-modal p').innerText = 'Your PIN has been successfully changed.';
        successModal.classList.add('show');
    } catch (error) {
        console.error("Change Pwd Error:", error);
        pwdError.innerText = "Network error.";
    } finally {
        hideLoading();
    }
});

// Manage Options
const OPTION_KEY_MAP = {
    paid_from: { key: 'paidFrom', title: "Edit 'Paid From'" },
    category: { key: 'categories', title: "Edit 'Expense Category'" },
    emi_category: { key: 'emiCategories', title: "Edit 'EMI Category'" },
    savings_category: { key: 'savingsCategories', title: "Edit 'Savings / Investment'" }
};

const renderManageOptions = () => {
    manageOptionsList.innerHTML = "";
    const meta = OPTION_KEY_MAP[currentManagingOption] || OPTION_KEY_MAP.category;
    const list = appSettings[meta.key] || [];
    
    if (!list || list.length === 0) {
        manageOptionsList.innerHTML = "<p class='text-muted' style='text-align: center;'>No options found.</p>";
        return;
    }
    
    list.forEach(opt => {
        const div = document.createElement('div');
        div.className = 'setting-item';
        div.innerHTML = `
            <span>${escapeHtml(opt)}</span>
            <button class="icon-btn delete-opt-btn" data-val="${escapeHtml(opt)}" title="Delete">
                <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
            </button>
        `;
        manageOptionsList.appendChild(div);
    });
};

const openManageOptions = (type) => {
    currentManagingOption = type;
    settingsModal.classList.remove('show');
    const meta = OPTION_KEY_MAP[type] || OPTION_KEY_MAP.category;
    manageOptionsTitle.innerText = meta.title;
    addOptionForm.reset();
    renderManageOptions();
    manageOptionsModal.classList.add('show');
};

optEditPaidFrom.addEventListener('click', () => openManageOptions('paid_from'));
optEditCategory.addEventListener('click', () => openManageOptions('category'));
if (optEditEmiCategory) optEditEmiCategory.addEventListener('click', () => openManageOptions('emi_category'));
if (optEditSavingsCategory) optEditSavingsCategory.addEventListener('click', () => openManageOptions('savings_category'));

const renderRecurringList = () => {
    if (!manageRecurringList) return;
    manageRecurringList.innerHTML = '';
    if (!recurringTemplates || recurringTemplates.length === 0) {
        manageRecurringList.innerHTML = "<p class='text-muted' style='text-align: center; padding: 1rem;'>No recurring EMIs or SIPs set up yet. Enable 'Repeat monthly' when adding an EMI or Savings.</p>";
        return;
    }

    recurringTemplates.forEach((tpl) => {
        const div = document.createElement('div');
        div.className = 'setting-item';
        const type = getEntryType(tpl);
        const progress = tpl.totalMonths
            ? `${tpl.monthsLogged || 0}/${tpl.totalMonths} months`
            : `${tpl.monthsLogged || 0} logged • Ongoing`;
        const statusText = tpl.active === false ? 'Completed' : `Day ${tpl.dayOfMonth || 1}`;
        div.innerHTML = `
            <div style="min-width: 0; padding-right: 0.75rem;">
                <div style="font-weight: 600; color: var(--text-main); font-size: 0.92rem;">
                    ${escapeHtml(tpl.Description || tpl.Category)} <span class="entry-type-pill ${type === 'EMI' ? 'emi' : 'savings'}">${type}</span>
                </div>
                <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.15rem;">
                    ${formatCurrency(parseFloat(tpl.Amount) || 0)} • ${escapeHtml(tpl['Paid From'])} • ${statusText} (${progress})
                </div>
            </div>
            <button type="button" class="icon-btn delete-opt-btn delete-recurring-btn" data-id="${tpl.id}" title="Delete Schedule">
                <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
            </button>
        `;
        manageRecurringList.appendChild(div);
    });
};

if (optManageRecurring) {
    optManageRecurring.addEventListener('click', () => {
        settingsModal.classList.remove('show');
        renderRecurringList();
        manageRecurringModal.classList.add('show');
        document.body.style.overflow = 'hidden';
    });
}

if (closeManageRecurringBtn) {
    closeManageRecurringBtn.addEventListener('click', () => {
        manageRecurringModal.classList.remove('show');
        document.body.style.overflow = '';
    });
}

if (manageRecurringList) {
    manageRecurringList.addEventListener('click', async (e) => {
        const delBtn = e.target.closest('.delete-recurring-btn');
        if (!delBtn) return;
        const id = delBtn.getAttribute('data-id');
        if (!confirm("Stop and delete this monthly recurring schedule?")) return;
        showLoading("Removing schedule...");
        try {
            await db.collection("recurring").doc(id).delete();
            recurringTemplates = recurringTemplates.filter(t => t.id !== id);
            renderRecurringList();
            showToast('Recurring schedule removed');
        } catch (err) {
            console.error("Failed to remove recurring schedule:", err);
            alert("Failed to remove schedule.");
        } finally {
            hideLoading();
        }
    });
}

if (optSyncSheets) {
    optSyncSheets.addEventListener('click', async () => {
        settingsModal.classList.remove('show');
        showLoading("Syncing to Google Sheets...");
        try {
            const result = await syncToGoogleSheets();
            document.querySelector('#success-modal h2').innerText = 'Sync Complete';
            document.querySelector('#success-modal p').innerText = `Synced ${result.count ?? expenses.length} expenses to Google Sheets.`;
            successModal.classList.add('show');
        } catch (err) {
            console.error("Manual Google Sheets sync error:", err);
            document.body.style.overflow = '';
            alert("Sync failed: " + err.message);
        } finally {
            hideLoading();
        }
    });
}

closeManageOptionsBtn.addEventListener('click', () => {
    manageOptionsModal.classList.remove('show');
    document.body.style.overflow = '';
});

addOptionForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newVal = newOptionInput.value.trim();
    if (!newVal) return;

    const meta = OPTION_KEY_MAP[currentManagingOption] || OPTION_KEY_MAP.category;
    const key = meta.key;
    appSettings = ensureCategoryDefaults(appSettings);
    if (appSettings[key].includes(newVal)) {
        showToast(`"${newVal}" already exists`);
        return;
    }

    const updatedSettings = {
        ...appSettings,
        [key]: [...appSettings[key], newVal]
    };

    showLoading("Adding Option...");
    try {
        await db.collection("settings").doc(currentProfile).set(updatedSettings, { merge: true });
        appSettings = updatedSettings;
        populateDropdowns();
        renderManageOptions();
        addOptionForm.reset();
        showToast(`Added "${newVal}"`);
        syncToGoogleSheets().catch(err => console.error("Google Sheets sync after option add failed:", err));
    } catch (error) {
        console.error("Add Option Error:", error);
        alert("Failed to add option. Network error.");
    } finally {
        hideLoading();
    }
});

// Event Delegation for Delete Option Button
manageOptionsList.addEventListener('click', async (e) => {
    const deleteBtn = e.target.closest('.delete-opt-btn');
    if (deleteBtn) {
        const val = deleteBtn.getAttribute('data-val');
        if (confirm(`Are you sure you want to delete "${val}"?`)) {
            appSettings = ensureCategoryDefaults(appSettings);
            const meta = OPTION_KEY_MAP[currentManagingOption] || OPTION_KEY_MAP.category;
            const key = meta.key;
            const updatedSettings = {
                ...appSettings,
                [key]: appSettings[key].filter(v => v !== val)
            };

            showLoading("Deleting Option...");
            try {
                await db.collection("settings").doc(currentProfile).set(updatedSettings, { merge: true });
                appSettings = updatedSettings;
                populateDropdowns();
                renderManageOptions();
                showToast(`Removed "${val}"`);
                syncToGoogleSheets().catch(err => console.error("Google Sheets sync after option delete failed:", err));
            } catch (error) {
                console.error("Delete Option Error:", error);
                alert("Failed to delete option. Network error.");
            } finally {
                hideLoading();
            }
        }
    }
});

// ─── Encrypted Password Vault (AES-256-GCM + Firebase Auto-Save) ──────────
const VAULT_APP_SECRET = "exp-app-vault-v1::firebase-e2ee";

const bytesToBase64 = (bytes) => {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
};

const base64ToBytes = (b64) => {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};

const deriveVaultKey = async (pin, saltBytes) => {
    if (!window.crypto || !window.crypto.subtle) {
        throw new Error("Encryption requires HTTPS or localhost.");
    }
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
        "raw",
        enc.encode(`${currentProfile}:${pin}:${VAULT_APP_SECRET}`),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
    );
    return window.crypto.subtle.deriveKey(
        {
            name: "PBKDF2",
            salt: saltBytes,
            iterations: 100000,
            hash: "SHA-256"
        },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    );
};

const encryptPasswordPayload = async (payload, pinOverride = null) => {
    const pinToUse = pinOverride || vaultPin || userPin || localStorage.getItem('appPin') || "0488";
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveVaultKey(pinToUse, salt);
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    const encrypted = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        encoded
    );
    return {
        encVersion: 1,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(encrypted))
    };
};

const decryptPasswordWithPin = async (docData, pin) => {
    const salt = base64ToBytes(docData.salt);
    const iv = base64ToBytes(docData.iv);
    const ciphertext = base64ToBytes(docData.ciphertext);
    const key = await deriveVaultKey(pin, salt);
    const decrypted = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv },
        key,
        ciphertext
    );
    return JSON.parse(new TextDecoder().decode(decrypted));
};

const decryptPasswordRecord = async (docData, pinOverride = null) => {
    if (!docData || !docData.ciphertext || !docData.iv || !docData.salt) {
        return {
            owner: docData?.owner || "Gopi",
            heading: docData?.heading || "Untitled",
            username: docData?.username || "",
            password: docData?.password || "",
            otherDetails: docData?.otherDetails || ""
        };
    }

    const primaryPin = pinOverride || vaultPin || userPin || localStorage.getItem('appPin') || "0488";
    const candidates = [primaryPin];
    if (userPin && !candidates.includes(userPin)) candidates.push(userPin);
    if (!candidates.includes("0488")) candidates.push("0488");

    for (const candidatePin of candidates) {
        try {
            return await decryptPasswordWithPin(docData, candidatePin);
        } catch (err) {
            // Try next candidate PIN
        }
    }
    throw new Error("Unable to decrypt password card");
};

const reencryptAllPasswordsForNewPin = async (oldPin, newPin) => {
    const snapshot = await db.collection("passwords").where("profile", "==", currentProfile).get();
    if (snapshot.empty) return;

    const batch = db.batch();
    for (const doc of snapshot.docs) {
        const data = doc.data();
        let plain;
        try {
            plain = await decryptPasswordRecord(data, oldPin);
        } catch (err) {
            const memEntry = passwords.find(p => p.id === doc.id && !p.decryptError);
            if (!memEntry) continue;
            plain = {
                owner: memEntry.owner || "Gopi",
                heading: memEntry.heading,
                username: memEntry.username,
                password: memEntry.password,
                otherDetails: memEntry.otherDetails || ""
            };
        }
        const reencrypted = await encryptPasswordPayload(plain, newPin);
        batch.update(doc.ref, {
            ...reencrypted,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
    }
    await batch.commit();
};

const setVaultStatus = (text) => {
    if (vaultSyncStatus) vaultSyncStatus.innerText = text;
};

const sortPasswordsList = (list) => {
    return list.sort((a, b) => {
        const aHas = typeof a.sortOrder === 'number';
        const bHas = typeof b.sortOrder === 'number';
        if (aHas && bHas && a.sortOrder !== b.sortOrder) {
            return a.sortOrder - b.sortOrder;
        }
        if (aHas && !bHas) return -1;
        if (!aHas && bHas) return 1;
        return (b.updatedMs || 0) - (a.updatedMs || 0);
    });
};

const persistPasswordOrder = async (orderedIds) => {
    if (!orderedIds || orderedIds.length === 0) return;
    orderedIds.forEach((id, idx) => {
        const item = passwords.find(p => p.id === id);
        if (item) item.sortOrder = idx;
    });
    sortPasswordsList(passwords);

    try {
        setVaultStatus('Saving order...');
        const batch = db.batch();
        orderedIds.forEach((id, idx) => {
            batch.update(db.collection("passwords").doc(id), { sortOrder: idx });
        });
        await batch.commit();
        setVaultStatus('AES-256 Encrypted');
        showToast('Card order saved');
    } catch (err) {
        console.error("Failed to save password order:", err);
        setVaultStatus('Sync Error');
        showToast('Failed to save card order');
    }
};

let activePasswordDragCleanup = null;

const attachPasswordDragHandler = (card) => {
    let longPressTimer = null;
    let isHolding = false;
    let dragActivated = false;

    card.addEventListener('contextmenu', (e) => {
        if (isHolding || dragActivated) {
            e.preventDefault();
        }
    });

    card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        if (e.target.closest('button, a, input, textarea, select')) return;

        if (activePasswordDragCleanup) {
            activePasswordDragCleanup();
        }

        const scrollContainer = document.getElementById('passwords-scroll-container');
        const startX = e.clientX;
        const startY = e.clientY;
        let lastClientY = e.clientY;
        isHolding = true;
        dragActivated = false;

        let floatingCard = null;
        let autoScrollFrame = null;
        let rect = null;
        let initialOrder = null;

        const getOrder = () => [...passwordsListEl.querySelectorAll('.password-card')].map(el => el.dataset.id);

        const repositionPlaceholder = (clientY) => {
            // Move down while pointer passes next sibling's 55% mark
            let next = card.nextElementSibling;
            while (next && next.classList.contains('password-card')) {
                const nextRect = next.getBoundingClientRect();
                if (clientY > nextRect.top + nextRect.height * 0.55) {
                    passwordsListEl.insertBefore(card, next.nextElementSibling);
                    next = card.nextElementSibling;
                } else {
                    break;
                }
            }
            // Move up while pointer passes previous sibling's 45% mark
            let prev = card.previousElementSibling;
            while (prev && prev.classList.contains('password-card')) {
                const prevRect = prev.getBoundingClientRect();
                if (clientY < prevRect.top + prevRect.height * 0.45) {
                    passwordsListEl.insertBefore(card, prev);
                    prev = card.previousElementSibling;
                } else {
                    break;
                }
            }
        };

        const cleanupAll = (commitOrder = true) => {
            clearTimeout(longPressTimer);
            longPressTimer = null;
            isHolding = false;

            window.removeEventListener('pointermove', onPreMove);
            window.removeEventListener('pointerup', onPreEnd);
            window.removeEventListener('pointercancel', onPreEnd);
            window.removeEventListener('touchmove', onPreTouchMove);
            if (scrollContainer) {
                scrollContainer.removeEventListener('scroll', onPreEnd);
                scrollContainer.classList.remove('is-reordering');
            }

            window.removeEventListener('pointermove', onDragMove);
            window.removeEventListener('pointerup', onDragEnd);
            window.removeEventListener('pointercancel', onDragEnd);
            window.removeEventListener('touchmove', onDragTouchMove);
            window.removeEventListener('touchend', onDragEnd);
            window.removeEventListener('touchcancel', onDragEnd);
            window.removeEventListener('blur', onDragEnd);

            document.body.classList.remove('vault-reordering');

            if (autoScrollFrame) {
                cancelAnimationFrame(autoScrollFrame);
                autoScrollFrame = null;
            }
            if (floatingCard) {
                floatingCard.remove();
                floatingCard = null;
            }
            card.classList.remove('password-card-placeholder');

            const wasActive = dragActivated;
            dragActivated = false;
            if (activePasswordDragCleanup === forceCancel) {
                activePasswordDragCleanup = null;
            }

            if (wasActive && commitOrder && initialOrder) {
                const finalOrder = getOrder();
                const changed = finalOrder.some((id, idx) => id !== initialOrder[idx]);
                if (changed) {
                    persistPasswordOrder(finalOrder);
                }
            }
        };

        const forceCancel = () => cleanupAll(false);

        const onPreMove = (moveEvent) => {
            if (dragActivated) return;
            if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 8) {
                cleanupAll(false);
            }
        };

        const onPreTouchMove = (touchEvent) => {
            if (dragActivated || !touchEvent.touches || !touchEvent.touches[0]) return;
            const t = touchEvent.touches[0];
            if (Math.hypot(t.clientX - startX, t.clientY - startY) > 8) {
                cleanupAll(false);
            }
        };

        const onPreEnd = () => cleanupAll(false);

        const updateFloatingPosition = (clientY) => {
            lastClientY = clientY;
            if (floatingCard && rect) {
                floatingCard.style.top = `${rect.top + (clientY - startY)}px`;
            }
            repositionPlaceholder(clientY);
        };

        const onDragMove = (moveEvent) => {
            if (!dragActivated) return;
            if (moveEvent.cancelable) moveEvent.preventDefault();
            updateFloatingPosition(moveEvent.clientY);
        };

        const onDragTouchMove = (touchEvent) => {
            if (!dragActivated) return;
            if (touchEvent.cancelable) touchEvent.preventDefault();
            if (touchEvent.touches && touchEvent.touches[0]) {
                updateFloatingPosition(touchEvent.touches[0].clientY);
            }
        };

        const onDragEnd = () => cleanupAll(true);

        const runAutoScroll = () => {
            if (!dragActivated || !scrollContainer) return;
            const scRect = scrollContainer.getBoundingClientRect();
            const threshold = 50;
            if (lastClientY < scRect.top + threshold) {
                scrollContainer.scrollTop -= 8;
                repositionPlaceholder(lastClientY);
            } else if (lastClientY > scRect.bottom - threshold) {
                scrollContainer.scrollTop += 8;
                repositionPlaceholder(lastClientY);
            }
            autoScrollFrame = requestAnimationFrame(runAutoScroll);
        };

        const activateDrag = () => {
            if (!isHolding || dragActivated) return;
            dragActivated = true;
            isHolding = false;

            window.removeEventListener('pointermove', onPreMove);
            window.removeEventListener('pointerup', onPreEnd);
            window.removeEventListener('pointercancel', onPreEnd);
            window.removeEventListener('touchmove', onPreTouchMove);
            if (scrollContainer) {
                scrollContainer.removeEventListener('scroll', onPreEnd);
                scrollContainer.classList.add('is-reordering');
            }

            if (navigator.vibrate) {
                try { navigator.vibrate(25); } catch (err) {}
            }

            initialOrder = getOrder();
            rect = card.getBoundingClientRect();

            document.body.classList.add('vault-reordering');
            floatingCard = card.cloneNode(true);
            floatingCard.classList.add('password-card-dragging');
            floatingCard.style.top = `${rect.top}px`;
            floatingCard.style.left = `${rect.left}px`;
            floatingCard.style.width = `${rect.width}px`;
            document.body.appendChild(floatingCard);

            card.classList.add('password-card-placeholder');
            activePasswordDragCleanup = forceCancel;

            window.addEventListener('pointermove', onDragMove);
            window.addEventListener('pointerup', onDragEnd);
            window.addEventListener('pointercancel', onDragEnd);
            window.addEventListener('touchmove', onDragTouchMove, { passive: false });
            window.addEventListener('touchend', onDragEnd);
            window.addEventListener('touchcancel', onDragEnd);
            window.addEventListener('blur', onDragEnd);

            autoScrollFrame = requestAnimationFrame(runAutoScroll);
        };

        window.addEventListener('pointermove', onPreMove);
        window.addEventListener('pointerup', onPreEnd);
        window.addEventListener('pointercancel', onPreEnd);
        window.addEventListener('touchmove', onPreTouchMove, { passive: true });
        if (scrollContainer) {
            scrollContainer.addEventListener('scroll', onPreEnd, { passive: true });
        }

        longPressTimer = setTimeout(activateDrag, 380);
    });
};

const setAutoSaveStatus = (text, state = "") => {
    if (!pwdAutosaveStatus) return;
    pwdAutosaveStatus.innerText = text;
    pwdAutosaveStatus.className = `autosave-status${state ? ' ' + state : ''}`;
};

const fetchPasswordsInBackground = async () => {
    if (!passwordsListEl) return;
    try {
        setVaultStatus("Decrypting...");
        const snapshot = await db.collection("passwords").where("profile", "==", currentProfile).get();

        const decryptedItems = await Promise.all(
            snapshot.docs.map(async (doc) => {
                const data = doc.data();
                const updatedMs = getCreatedAtMs({ createdAt: data.updatedAt || data.createdAt });
                try {
                    const plain = await decryptPasswordRecord(data);
                    return {
                        id: doc.id,
                        owner: plain.owner || "Gopi",
                        heading: plain.heading || "",
                        username: plain.username || "",
                        password: plain.password || "",
                        otherDetails: plain.otherDetails || "",
                        sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : null,
                        updatedMs,
                        decryptError: false
                    };
                } catch (err) {
                    console.error("Decrypt error for password doc:", doc.id, err);
                    return {
                        id: doc.id,
                        owner: "Gopi",
                        heading: "Encrypted Entry (Locked)",
                        username: "Unable to decrypt with current PIN",
                        password: "",
                        otherDetails: "",
                        sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : null,
                        updatedMs,
                        decryptError: true
                    };
                }
            })
        );

        sortPasswordsList(decryptedItems);
        passwords = decryptedItems;
        passwordsLoaded = true;
        setVaultStatus("AES-256 Encrypted");
        renderPasswordsList();
    } catch (error) {
        console.error("Failed to fetch passwords:", error);
        setVaultStatus("Vault Offline");
    }
};

const copyTextToClipboard = async (text, label) => {
    if (!text) {
        showToast(`No ${label.toLowerCase()} to copy`);
        return;
    }
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
        } else {
            const temp = document.createElement('textarea');
            temp.value = text;
            temp.style.position = 'fixed';
            temp.style.opacity = '0';
            document.body.appendChild(temp);
            temp.select();
            document.execCommand('copy');
            document.body.removeChild(temp);
        }
        showToast(`${label} copied`);
    } catch (err) {
        console.error("Copy failed:", err);
        showToast(`Failed to copy ${label.toLowerCase()}`);
    }
};

const renderPasswordsList = () => {
    if (!passwordsListEl) return;
    if (activePasswordDragCleanup) {
        activePasswordDragCleanup();
    }

    const ownerPasswords = passwords.filter(item => (item.owner || "Gopi") === activePasswordOwner);
    const query = (passwordSearchInput ? passwordSearchInput.value : "").trim().toLowerCase();
    const filtered = query
        ? ownerPasswords.filter(item =>
            (item.heading || "").toLowerCase().includes(query) ||
            (item.username || "").toLowerCase().includes(query) ||
            (item.otherDetails || "").toLowerCase().includes(query)
        )
        : ownerPasswords;

    if (vaultCountSubtitle) {
        const total = ownerPasswords.length;
        vaultCountSubtitle.innerText = `${total}`;
    }

    passwordsListEl.innerHTML = "";
    if (filtered.length === 0) {
        const emptyCard = document.createElement('div');
        emptyCard.className = 'glass-card vault-empty-card';
        const p = document.createElement('p');
        p.textContent = ownerPasswords.length === 0
            ? `No passwords saved for ${activePasswordOwner} yet. Tap + Add to create your first encrypted card.`
            : `No password cards in ${activePasswordOwner} match your search.`;
        emptyCard.appendChild(p);
        passwordsListEl.appendChild(emptyCard);
        return;
    }

    filtered.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'glass-card password-card';
        card.dataset.id = item.id;
        if (!query && ownerPasswords.length > 1) {
            attachPasswordDragHandler(card);
        }

        // Card Header (Heading + Edit + Delete)
        const header = document.createElement('div');
        header.className = 'password-card-header';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'password-card-title-wrap';

        const badge = document.createElement('div');
        badge.className = 'password-card-badge';
        const headingText = item.heading || "Untitled";
        badge.textContent = headingText.trim().charAt(0).toUpperCase() || "#";

        const headingEl = document.createElement('h4');
        headingEl.className = 'password-card-heading';
        headingEl.textContent = headingText;

        titleWrap.appendChild(badge);
        titleWrap.appendChild(headingEl);

        const cardActions = document.createElement('div');
        cardActions.className = 'password-card-actions';

        if (!item.decryptError) {
            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'icon-btn';
            editBtn.title = 'Edit Password';
            editBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>';
            editBtn.addEventListener('click', () => openPasswordModal(item));
            cardActions.appendChild(editBtn);
        }

        const deleteCardBtn = document.createElement('button');
        deleteCardBtn.type = 'button';
        deleteCardBtn.className = 'icon-btn delete-btn';
        deleteCardBtn.title = 'Delete Password';
        deleteCardBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>';
        deleteCardBtn.addEventListener('click', async () => {
            if (!confirm(`Delete password card "${headingText}"?`)) return;
            showLoading("Deleting...");
            try {
                await db.collection("passwords").doc(item.id).delete();
                passwords = passwords.filter(p => p.id !== item.id);
                renderPasswordsList();
                showToast('Password deleted');
            } catch (err) {
                console.error("Error deleting password:", err);
                alert("Failed to delete password.");
            } finally {
                hideLoading();
            }
        });
        cardActions.appendChild(deleteCardBtn);

        header.appendChild(titleWrap);
        header.appendChild(cardActions);
        card.appendChild(header);

        // Card Body (Username & Password rows)
        const body = document.createElement('div');
        body.className = 'password-card-body';

        // Username row
        const userRow = document.createElement('div');
        userRow.className = 'password-field-row';

        const userInfo = document.createElement('div');
        userInfo.className = 'password-field-info';
        const userLabel = document.createElement('span');
        userLabel.className = 'password-field-label';
        userLabel.textContent = 'Username';
        const userVal = document.createElement('span');
        userVal.className = 'password-field-value';
        userVal.textContent = item.username || '—';
        userInfo.appendChild(userLabel);
        userInfo.appendChild(userVal);

        const userActions = document.createElement('div');
        userActions.className = 'password-field-actions';
        if (!item.decryptError && item.username) {
            const copyUserBtn = document.createElement('button');
            copyUserBtn.type = 'button';
            copyUserBtn.className = 'copy-chip-btn';
            copyUserBtn.textContent = 'Copy';
            copyUserBtn.addEventListener('click', () => copyTextToClipboard(item.username, 'Username'));
            userActions.appendChild(copyUserBtn);
        }

        userRow.appendChild(userInfo);
        userRow.appendChild(userActions);
        body.appendChild(userRow);

        // Password row
        if (!item.decryptError) {
            const passRow = document.createElement('div');
            passRow.className = 'password-field-row';

            const passInfo = document.createElement('div');
            passInfo.className = 'password-field-info';
            const passLabel = document.createElement('span');
            passLabel.className = 'password-field-label';
            passLabel.textContent = 'Password';
            const passVal = document.createElement('span');
            passVal.className = 'password-field-value';
            const maskedValue = item.password ? '••••••••••••' : '—';
            passVal.textContent = maskedValue;
            passInfo.appendChild(passLabel);
            passInfo.appendChild(passVal);

            const passActions = document.createElement('div');
            passActions.className = 'password-field-actions';

            if (item.password) {
                let revealed = false;
                const toggleVisBtn = document.createElement('button');
                toggleVisBtn.type = 'button';
                toggleVisBtn.className = 'icon-btn';
                toggleVisBtn.title = 'Show/Hide Password';
                toggleVisBtn.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
                toggleVisBtn.addEventListener('click', () => {
                    revealed = !revealed;
                    passVal.textContent = revealed ? item.password : maskedValue;
                    toggleVisBtn.title = revealed ? 'Hide Password' : 'Show Password';
                });

                const copyPassBtn = document.createElement('button');
                copyPassBtn.type = 'button';
                copyPassBtn.className = 'copy-chip-btn';
                copyPassBtn.textContent = 'Copy';
                copyPassBtn.addEventListener('click', () => copyTextToClipboard(item.password, 'Password'));

                passActions.appendChild(toggleVisBtn);
                passActions.appendChild(copyPassBtn);
            }

            passRow.appendChild(passInfo);
            passRow.appendChild(passActions);
            body.appendChild(passRow);

            if (item.otherDetails) {
                const otherRow = document.createElement('div');
                otherRow.className = 'password-field-row';

                const otherInfo = document.createElement('div');
                otherInfo.className = 'password-field-info';
                const otherLabel = document.createElement('span');
                otherLabel.className = 'password-field-label';
                otherLabel.textContent = 'Other Details';
                const otherVal = document.createElement('span');
                otherVal.className = 'password-field-value';
                otherVal.style.whiteSpace = 'pre-wrap';
                otherVal.textContent = item.otherDetails;
                otherInfo.appendChild(otherLabel);
                otherInfo.appendChild(otherVal);

                const otherActions = document.createElement('div');
                otherActions.className = 'password-field-actions';
                const copyOtherBtn = document.createElement('button');
                copyOtherBtn.type = 'button';
                copyOtherBtn.className = 'copy-chip-btn';
                copyOtherBtn.textContent = 'Copy';
                copyOtherBtn.addEventListener('click', () => copyTextToClipboard(item.otherDetails, 'Other Details'));
                otherActions.appendChild(copyOtherBtn);

                otherRow.appendChild(otherInfo);
                otherRow.appendChild(otherActions);
                body.appendChild(otherRow);
            }
        }

        card.appendChild(body);
        passwordsListEl.appendChild(card);
    });
};

const openPasswordModal = (item = null) => {
    clearTimeout(passwordAutoSaveTimer);
    editingPasswordId = item ? item.id : null;
    editingPasswordOwner = item ? (item.owner || "Gopi") : activePasswordOwner;
    if (passwordModalTitle) {
        passwordModalTitle.innerText = item ? 'Edit Password' : 'Add Password';
    }
    pwdEntryHeading.value = item ? (item.heading || "") : "";
    pwdEntryUsername.value = item ? (item.username || "") : "";
    pwdEntryValue.value = item ? (item.password || "") : "";
    if (pwdEntryOther) {
        pwdEntryOther.value = item ? (item.otherDetails || "") : "";
    }
    pwdEntryValue.type = 'password';
    setAutoSaveStatus(item ? 'Auto-saves encrypted to Firebase' : 'Type to auto-save encrypted to Firebase');

    passwordModal.classList.add('show');
    document.body.style.overflow = 'hidden';
    setTimeout(() => pwdEntryHeading.focus(), 120);
};

const savePasswordEntryNow = () => {
    const heading = pwdEntryHeading.value.trim();
    const username = pwdEntryUsername.value.trim();
    const password = pwdEntryValue.value;
    const otherDetails = pwdEntryOther ? pwdEntryOther.value.trim() : "";

    if (!heading && !username && !password && !otherDetails && !editingPasswordId) {
        setAutoSaveStatus('Type to auto-save encrypted to Firebase');
        return passwordSaveQueue;
    }

    passwordSaveRevision += 1;
    const targetRevision = passwordSaveRevision;
    setAutoSaveStatus('Encrypting & saving...', 'saving');
    setVaultStatus('Saving...');

    passwordSaveQueue = passwordSaveQueue.then(async () => {
        const plainPayload = { owner: editingPasswordOwner, heading, username, password, otherDetails };
        const encrypted = await encryptPasswordPayload(plainPayload);
        const nowMs = Date.now();

        if (!editingPasswordId) {
            const ownerOrders = passwords
                .filter(p => (p.owner || "Gopi") === editingPasswordOwner && typeof p.sortOrder === 'number')
                .map(p => p.sortOrder);
            const newSortOrder = ownerOrders.length > 0 ? Math.min(...ownerOrders) - 1 : 0;
            const docRef = await db.collection("passwords").add({
                profile: currentProfile,
                sortOrder: newSortOrder,
                ...encrypted,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            editingPasswordId = docRef.id;
            passwords.unshift({
                id: docRef.id,
                owner: editingPasswordOwner,
                heading,
                username,
                password,
                otherDetails,
                sortOrder: newSortOrder,
                updatedMs: nowMs,
                decryptError: false
            });
        } else {
            await db.collection("passwords").doc(editingPasswordId).update({
                ...encrypted,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            const idx = passwords.findIndex(p => p.id === editingPasswordId);
            const existingOrder = idx !== -1 ? passwords[idx].sortOrder : null;
            const updatedEntry = {
                id: editingPasswordId,
                owner: editingPasswordOwner,
                heading,
                username,
                password,
                otherDetails,
                sortOrder: typeof existingOrder === 'number' ? existingOrder : null,
                updatedMs: nowMs,
                decryptError: false
            };
            if (idx !== -1) {
                passwords[idx] = updatedEntry;
            } else {
                passwords.unshift(updatedEntry);
            }
        }

        sortPasswordsList(passwords);
        renderPasswordsList();
        if (targetRevision === passwordSaveRevision) {
            setAutoSaveStatus('Saved encrypted to Firebase', 'saved');
            setVaultStatus('AES-256 Encrypted');
        }
    }).catch((err) => {
        console.error("Auto-save password error:", err);
        setAutoSaveStatus('Save failed: ' + (err.message || 'Network error'), 'error');
        setVaultStatus('Sync Error');
    });

    return passwordSaveQueue;
};

const schedulePasswordAutoSave = () => {
    clearTimeout(passwordAutoSaveTimer);
    const hasContent = pwdEntryHeading.value.trim() || pwdEntryUsername.value.trim() || pwdEntryValue.value || (pwdEntryOther && pwdEntryOther.value.trim());
    if (!hasContent && !editingPasswordId) {
        setAutoSaveStatus('Type to auto-save encrypted to Firebase');
        return;
    }
    setAutoSaveStatus('Saving...', 'saving');
    passwordAutoSaveTimer = setTimeout(() => {
        savePasswordEntryNow();
    }, 350);
};

const closePasswordModalAndFlush = async () => {
    clearTimeout(passwordAutoSaveTimer);
    const hasContent = pwdEntryHeading.value.trim() || pwdEntryUsername.value.trim() || pwdEntryValue.value || (pwdEntryOther && pwdEntryOther.value.trim());
    if (hasContent || editingPasswordId) {
        await savePasswordEntryNow();
    }
    passwordModal.classList.remove('show');
    document.body.style.overflow = '';
};

[pwdEntryHeading, pwdEntryUsername, pwdEntryValue, pwdEntryOther].forEach((inputEl) => {
    if (!inputEl) return;
    inputEl.addEventListener('input', schedulePasswordAutoSave);
    inputEl.addEventListener('change', () => {
        clearTimeout(passwordAutoSaveTimer);
        savePasswordEntryNow();
    });
});

if (togglePwdEntryVisibilityBtn) {
    togglePwdEntryVisibilityBtn.addEventListener('click', () => {
        pwdEntryValue.type = pwdEntryValue.type === 'password' ? 'text' : 'password';
    });
}

if (passwordEntryForm) {
    passwordEntryForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await closePasswordModalAndFlush();
        showToast('Password saved to Firebase');
    });
}

if (closePasswordModalBtn) {
    closePasswordModalBtn.addEventListener('click', closePasswordModalAndFlush);
}

if (addPasswordBtn) {
    addPasswordBtn.addEventListener('click', () => openPasswordModal());
}

if (passwordSearchInput) {
    passwordSearchInput.addEventListener('input', renderPasswordsList);
}

vaultOwnerTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
        const selectedOwner = tab.getAttribute('data-vault-owner');
        if (!selectedOwner || selectedOwner === activePasswordOwner) return;
        activePasswordOwner = selectedOwner;
        vaultOwnerTabs.forEach((btn) => {
            const isActive = btn === tab;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
        renderPasswordsList();
    });
});

const switchSectionView = async (targetView) => {
    if (activePasswordDragCleanup) activePasswordDragCleanup();
    if (targetView === 'passwords') {
        dashboardView.classList.remove('active-view');
        passwordsView.classList.add('active-view');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (!passwordsLoaded) {
            await fetchPasswordsInBackground();
        } else {
            renderPasswordsList();
        }
    } else {
        passwordsView.classList.remove('active-view');
        dashboardView.classList.add('active-view');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
};

if (goPasswordsBtn) {
    goPasswordsBtn.addEventListener('click', () => switchSectionView('passwords'));
}

if (goExpensesBtn) {
    goExpensesBtn.addEventListener('click', () => switchSectionView('expenses'));
}

if (vaultRefreshBtn) {
    vaultRefreshBtn.addEventListener('click', async () => {
        vaultRefreshBtn.classList.add('spinning');
        await fetchPasswordsInBackground();
        vaultRefreshBtn.classList.remove('spinning');
        showToast('Password vault synced');
    });
}

if (vaultLogoutBtn) {
    vaultLogoutBtn.addEventListener('click', handleLogout);
}
