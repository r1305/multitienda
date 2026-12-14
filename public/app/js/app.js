const { createApp } = Vue;
const { createRouter, createWebHistory } = VueRouter;

const routes = [
  { path: '/', component: HomePage },
  { path: '/location', component: LocationPage },
  { path: '/store/:slug', component: StoreDetailPage },
  { path: '/cart', component: CartPage },
  { path: '/explore', component: ExplorePage },
  { path: '/account', component: AccountPage },
  { path: '/login', component: LoginPage },
  { path: '/register', component: RegisterPage },
  { path: '/forgot-password', component: ForgotPasswordPage },
  { path: '/favorites', component: FavoritesPage },
  { path: '/notifications', component: NotificationsPage },
  { path: '/checkout', component: CheckoutPage },
  { path: '/orders', component: OrdersPage },
  { path: '/order/:id', component: OrderDetailPage },
  { path: '/addresses', component: AddressesPage },
  { path: '/wallet', component: WalletPage },
  { path: '/rate/:id', component: RateOrderPage },
  { path: '/delivery', component: DeliveryLoginPage },
  { path: '/delivery/orders', component: DeliveryOrdersPage },
  { path: '/delivery/order/:id', component: DeliveryOrderDetailPage },
  { path: '/delivery/history', component: DeliveryHistoryPage },
  { path: '/delivery/earnings', component: DeliveryEarningsPage },
  { path: '/store-owner', component: StoreOwnerLoginPage },
  { path: '/store-owner/dashboard', component: StoreOwnerDashboardPage },
  { path: '/store-owner/orders', component: StoreOwnerOrdersPage },
  { path: '/store-owner/order/:id', component: StoreOwnerOrderDetailPage },
  { path: '/store-owner/menu', component: StoreOwnerMenuPage },
  { path: '/store-owner/categories', component: StoreOwnerCategoriesPage },
  { path: '/store-owner/addons', component: StoreOwnerAddonsPage },
  { path: '/store-owner/history', component: StoreOwnerHistoryPage },
  { path: '/store-owner/earnings', component: StoreOwnerEarningsPage },
  { path: '/store-owner/reviews', component: StoreOwnerReviewsPage },
  { path: '/store-owner/settings', component: StoreOwnerSettingsPage },
  { path: '/store-owner/coupons', component: StoreOwnerCouponsPage },
];

function getRouterBase() {
  const fromWindow = typeof window !== 'undefined' && window.__APP_BASE_PATH__;
  if (fromWindow) return `${String(fromWindow).replace(/\/$/, '')}/`;
  return '/';
}

const router = createRouter({
  history: createWebHistory(getRouterBase()),
  routes,
  scrollBehavior() { return { top: 0 }; }
});

router.afterEach((to) => {
  if (window.PushNotifications) PushNotifications.registerForContext();
  if (window.StoreOrderAlerts) StoreOrderAlerts.sync(to.path);
});
window.__appRouter = router;

const app = createApp({
  computed: {
    showTabBar() {
      const hide = ['/location', '/login', '/register', '/forgot-password', '/checkout'];
      const p = this.$route.path;
      const base = (window.__APP_BASE_PATH__ || '').replace(/\/$/, '');
      const rel = base && p.startsWith(base) ? p.slice(base.length) || '/' : p;
      return !hide.includes(rel) && !rel.startsWith('/order/') && !rel.startsWith('/rate/') && !rel.startsWith('/delivery') && !rel.startsWith('/store-owner');
    }
  }
});

app.component('tab-bar', TabBar);
app.component('store-closed-modal', {
  data() { return { Store }; },
  template: `
    <div v-if="Store.closedNotice" class="modal-overlay" style="align-items:center;justify-content:center;padding:20px" @click.self="close">
      <div class="modal-content" role="alertdialog" aria-modal="true" aria-labelledby="scm-title" aria-describedby="scm-msg" style="border-radius:16px;max-width:360px;box-sizing:border-box">
        <div class="modal-title" id="scm-title">Tienda cerrada</div>
        <p id="scm-msg" style="margin:0 0 16px">{{Store.closedNotice}}</p>
        <button type="button" class="btn-primary" ref="ok" @click="close">Entendido</button>
      </div>
    </div>`,
  watch: {
    'Store.closedNotice'(v) {
      if (v) { this.$nextTick(() => this.$refs.ok && this.$refs.ok.focus()); document.addEventListener('keydown', this.onKey); }
      else document.removeEventListener('keydown', this.onKey);
    }
  },
  beforeUnmount() { document.removeEventListener('keydown', this.onKey); },
  methods: {
    close() { Store.closedNotice = ''; },
    onKey(e) { if (e.key === 'Escape') this.close(); }
  }
});
app.use(router);
Store.applyTheme();

// Load settings on startup (retry — first request can fail during cold start / wrong API base)
async function loadAppSettings() {
  const delays = [0, 1500, 4000];
  let lastErr = null;
  for (let i = 0; i < delays.length; i++) {
    if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
    try {
      await API.resolveBase(i > 0);
      const settings = await API.getSettings();
      if (Array.isArray(settings)) {
        settings.forEach((s) => { Store.settings[s.key] = s.value; });
        if (Store.settings.currencySymbol) Store.currency = Store.settings.currencySymbol;
        else if (Store.settings.currencyFormat) Store.currency = Store.settings.currencyFormat;
        if (Store.settings.currencySymbolAlign) Store.currencyAlign = Store.settings.currencySymbolAlign;
        window.dispatchEvent(new CustomEvent('app:settings-ready'));
        return settings;
      }
    } catch (e) {
      lastErr = e;
      console.warn('[settings] attempt', i + 1, 'failed:', e.message || e);
    }
  }
  throw lastErr || new Error('Failed to load settings');
}

window.loadAppSettings = loadAppSettings;

(async () => {
  try {
    await loadAppSettings();
    if (window.PushNotifications) {
      await PushNotifications.initSDK();
      PushNotifications.registerForContext();
    }
    // Set dynamic favicon
    if (Store.settings.faviconUrl) {
      const link = document.querySelector('link[rel="icon"]') || document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/png';
      link.href = Store.settings.faviconUrl;
      document.head.appendChild(link);
    }
    // Apply custom primary color
    if (Store.settings.primaryColor) {
      document.documentElement.style.setProperty('--primary', Store.settings.primaryColor);
    }
  } catch(e) { console.warn('Failed to load settings after retries:', e.message || e); }
})();

app.mount('#app');
