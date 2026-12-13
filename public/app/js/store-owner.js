// ==================== STORE OWNER APP PAGES ====================

// Avisa si sube el último id (pedido nuevo, también con autoaceptación) o si sube el número por aceptar (pago confirmado tarde de un pedido con id menor).
function nextOrderAlert(prev, id, count) {
  return { notify: prev !== null && (id > prev.id || count > prev.count), state: { id: Math.max(prev ? prev.id : 0, id), count } };
}

// Pestaña "Nuevos": 1 por aceptar, 10 programado por confirmar, 11 programado confirmado (se libera a preparación a su hora).
const NEW_ORDER_STATUSES = [1, 10, 11];
function isNewOrder(o) { return !!o && NEW_ORDER_STATUSES.includes(o.orderstatus_id); }
function scheduleLabel(o) {
  if (!o || !o.is_scheduled) return '';
  const clean = (v) => (v == null ? '' : String(v).replace(/"/g, '').trim());
  return [clean(o.schedule_date), clean(o.schedule_slot)].filter(Boolean).join(' ');
}

function positive(v) { return parseFloat(v) > 0; }
function fmtDate(d) {
  const t = d ? new Date(d) : null;
  return t && !isNaN(t) ? t.toLocaleString('es-PE', { timeZone: 'America/Lima', dateStyle: 'medium', timeStyle: 'short' }) : '-';
}

// Carga Google Maps una sola vez (clave pública en Store.settings.googleApiKey). Rechaza con un mensaje legible.
let gmapsPromise = null;
function loadGoogleMaps() {
  if (gmapsPromise) return gmapsPromise;
  gmapsPromise = new Promise((resolve, reject) => {
    const start = () => {
      const apiKey = Store.settings.googleApiKey;
      if (!apiKey) { reject(new Error('Mapa no disponible: falta la clave de Google Maps')); return; }
      if (window.google && window.google.maps) { google.maps.importLibrary('marker').then(resolve, reject); return; }
      const s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(apiKey) + '&loading=async&libraries=marker&callback=__soGmapsLoaded';
      s.async = true;
      s.onerror = () => reject(new Error('No se pudo cargar Google Maps'));
      window.gm_authFailure = () => console.error('[Maps] gm_authFailure: clave invalida o referrer no permitido');
      window.__soGmapsLoaded = () => google.maps.importLibrary('marker').then(resolve, reject);
      document.head.appendChild(s);
    };
    if (Object.keys(Store.settings).length) start();
    else window.addEventListener('app:settings-ready', start, { once: true });
  }).catch((e) => { gmapsPromise = null; throw e; });
  return gmapsPromise;
}

function mapDot(map, position, title, color, kind) {
  const paths = {
    store: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 6 0 2.5 2.5 0 0 0 5 0"/><path d="M5 12v8h14v-8"/><path d="M10 20v-4h4v4"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'
  };
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', title);
  el.title = title;
  el.style.cssText = 'width:36px;height:36px;border-radius:50%;border:2px solid #fff;box-sizing:border-box;box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;background:' + color;
  el.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[kind] + '</svg>';
  return Vue.markRaw(new google.maps.marker.AdvancedMarkerElement({ position, map, title, content: el }));
}

// Alerta de pedidos nuevos: sondeo cada 20 s SOLO con la pestaña visible (sin timers en el servidor).
const StoreOrderAlerts = (() => {
  const POLL_MS = 20000;
  const SOUND_KEY = 'storeOwnerSoundOn';
  let timer = null;
  let wanted = false;
  let last = null;
  let audioCtx = null;
  let bound = false;
  let prompt = null;
  let pendingBeep = false;

  function token() { try { return localStorage.getItem('storeOwnerToken'); } catch (e) { return null; } }

  function audioReady() { return !!audioCtx && audioCtx.state === 'running'; }

  // El navegador bloquea el audio hasta que el usuario interactúa: se muestra un aviso que al tocarlo lo habilita.
  function showPrompt(text) {
    if (!document.body) return;
    if (!prompt) {
      prompt = document.createElement('button');
      prompt.type = 'button';
      prompt.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;padding:12px;border:none;border-radius:10px;background:#ff5722;color:#fff;font-weight:600;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.25)';
      document.body.appendChild(prompt);
    }
    prompt.textContent = text;
  }

  function hidePrompt() { if (prompt) { prompt.remove(); prompt = null; } }

  function soundPref() { try { return localStorage.getItem(SOUND_KEY) === '1'; } catch (e) { return false; } }

  function ensureCtx() {
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === 'suspended') return Promise.resolve(audioCtx.resume()).catch(() => {});
    } catch (e) {}
    return Promise.resolve();
  }

  function unlockAudio() {
    if (audioReady() && !pendingBeep && !prompt) return;
    ensureCtx().then(() => {
      if (!audioReady()) { showPrompt('Toca aquí para activar el sonido de pedidos nuevos'); return; }
      try { localStorage.setItem(SOUND_KEY, '1'); } catch (e) {}
      if (pendingBeep) { pendingBeep = false; beep(); }
      hidePrompt();
    });
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  }

  function beep() {
    try {
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      [0, 0.25].forEach((offset) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.3, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.2);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.22);
      });
    } catch (e) {}
  }

  function notify(total) {
    if (audioReady()) beep();
    else { pendingBeep = true; showPrompt('Nuevo pedido por aceptar · toca para activar el sonido'); }
    const body = total > 1 ? `Tienes ${total} pedidos por aceptar` : total === 1 ? 'Tienes un pedido nuevo por aceptar' : 'Tienes un pedido nuevo';
    try {
      if (window.PushNotifications && PushNotifications.showLocal) PushNotifications.showLocal('Nuevo pedido', { body, tag: 'store-new-order' });
      else if ('Notification' in window && Notification.permission === 'granted') new Notification('Nuevo pedido', { body });
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('store-owner:new-orders', { detail: { count: total } }));
  }

  async function poll() {
    const tk = token();
    if (!tk || document.hidden) return;
    try {
      const res = await API.request('/store-owner/new-orders-count', { method: 'GET', headers: { Authorization: 'Bearer ' + tk } });
      const n = Number(res && res.count);
      if (!Number.isFinite(n)) return;
      const id = Number(res && res.latest_id) || 0;
      const r = nextOrderAlert(last, id, n);
      last = r.state;
      if (r.notify) notify(n);
    } catch (e) {}
  }

  function clear() { if (timer) { clearInterval(timer); timer = null; } }

  function arm() {
    clear();
    if (!wanted || document.hidden || !token()) return;
    poll();
    timer = setInterval(poll, POLL_MS);
  }

  function onVisibility() { if (document.hidden) clear(); else arm(); }

  function start() {
    wanted = true;
    if (!bound) {
      document.addEventListener('visibilitychange', onVisibility);
      document.addEventListener('click', unlockAudio);
      document.addEventListener('keydown', unlockAudio);
      bound = true;
    }
    // Con permiso de audio del sitio el contexto arranca solo; si no, y ya se activó antes, se reanuda en el primer clic sin aviso.
    ensureCtx().then(() => { if (wanted && !audioReady() && !soundPref()) showPrompt('Toca aquí para activar el sonido de pedidos nuevos'); });
    arm();
  }

  function stop() {
    wanted = false;
    last = null;
    hidePrompt();
    clear();
    if (bound) {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('keydown', unlockAudio);
      bound = false;
    }
  }

  // Activo en las pantallas del panel de tienda con sesión iniciada; se apaga al salir de ellas.
  function sync(path) {
    const rel = String(path || '');
    const inPanel = /\/store-owner\/[^/]+/.test(rel) && token();
    if (inPanel) { if (!wanted) start(); } else if (wanted) stop();
  }

  return { start, stop, sync };
})();
window.StoreOrderAlerts = StoreOrderAlerts;

const StoreOwnerSession = {
  methods: {
    logout() {
      localStorage.removeItem('storeOwnerUser');
      localStorage.removeItem('storeOwnerToken');
      if (window.PushNotifications) PushNotifications.logout();
      this.$router.push('/store-owner');
    }
  }
};

const StoreOwnerLoginPage = {
  setup() { return { Store }; },
  template: `
    <div class="page" style="background:var(--white);min-height:100vh">
      <div style="padding:40px 16px;text-align:center">
        <i class="fas fa-store" style="font-size:50px;color:var(--primary);margin-bottom:16px"></i>
        <h2 style="font-size:20px;margin-bottom:4px">Mi Tienda</h2>
        <p style="color:var(--muted);font-size:13px;margin-bottom:30px">Panel de administración de tu tienda</p>
      </div>
      <div style="padding:0 16px">
        <div v-if="error" style="background:#ffebee;color:#c62828;padding:10px;border-radius:8px;font-size:13px;margin-bottom:16px">{{error}}</div>
        <form @submit.prevent="doLogin">
          <div style="margin-bottom:14px"><input v-model="email" type="email" placeholder="Email" required style="width:100%;padding:12px;border:1px solid var(--border);border-radius:8px;font-size:15px"></div>
          <div style="margin-bottom:14px"><input v-model="password" type="password" placeholder="Contraseña" required style="width:100%;padding:12px;border:1px solid var(--border);border-radius:8px;font-size:15px"></div>
          <button type="submit" class="btn-primary" :disabled="loading">{{loading ? 'Cargando...' : 'Iniciar Sesión'}}</button>
        </form>
        <div style="text-align:center;margin-top:20px"><router-link to="/" style="color:var(--muted);font-size:13px"><i class="fas fa-arrow-left"></i> Volver a la app</router-link></div>
      </div>
    </div>`,
  data() { return { email: '', password: '', error: '', loading: false }; },
  mounted() { if (localStorage.getItem('storeOwnerUser')) this.$router.push('/store-owner/dashboard'); },
  methods: {
    async doLogin() {
      this.error = ''; this.loading = true;
      try {
        const res = await API.post('/store-owner/login', { email: this.email, password: this.password });
        if (res.success) {
          const userData = { ...res.data, restaurant_id: res.data.restaurant?.id };
          localStorage.setItem('storeOwnerUser', JSON.stringify(userData));
          localStorage.setItem('storeOwnerToken', res.data.auth_token);
          PushNotifications.registerStoreOwner(res.data.id, userData.restaurant_id);
          this.$router.push('/store-owner/dashboard');
        } else this.error = res.message || 'Credenciales incorrectas';
      } catch(e) { this.error = 'Error de conexión'; }
      this.loading = false;
    }
  }
};

const StoreOwnerDashboardPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard" class="active"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar">
          <span class="so-topbar-title">Dashboard</span>
          <span style="font-size:12px;color:var(--muted)">{{store.name}}</span>
        </div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard" class="active"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
            <div><h2 style="font-size:20px;font-weight:700;margin:0">{{store.name || 'Mi Tienda'}}</h2><p style="font-size:13px;color:var(--muted);margin:4px 0 0">{{store.address || ''}}</p></div>
            <button class="so-btn" :class="(store.is_open !== undefined ? store.is_open : store.is_active)?'so-btn-success':'so-btn-danger'" @click="toggleStatus()">{{(store.is_open !== undefined ? store.is_open : store.is_active) ? 'Abierto' : 'Cerrado'}}</button>
          </div>
          <div class="so-stats">
            <div class="so-stat"><div class="so-stat-value" style="color:var(--primary)">{{stats.todayOrders}}</div><div class="so-stat-label">Pedidos hoy</div></div>
            <div class="so-stat"><div class="so-stat-value" style="color:#4caf50">{{Store.formatPrice(stats.todayEarnings)}}</div><div class="so-stat-label">Ganancias hoy</div></div>
            <div class="so-stat"><div class="so-stat-value" style="color:#ff9800">{{stats.pendingOrders}}</div><div class="so-stat-label">Pendientes</div></div>
          </div>
          <div class="so-card">
            <div class="so-card-header">Accesos rapidos</div>
            <div class="so-card-body" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px">
              <router-link to="/store-owner/orders" class="so-btn so-btn-primary" style="justify-content:center"><i class="fas fa-receipt"></i> Pedidos</router-link>
              <router-link to="/store-owner/menu" class="so-btn so-btn-outline" style="justify-content:center"><i class="fas fa-box"></i> Productos</router-link>
              <router-link to="/store-owner/categories" class="so-btn so-btn-outline" style="justify-content:center"><i class="fas fa-list"></i> Categorias</router-link>
              <router-link to="/store-owner/addons" class="so-btn so-btn-outline" style="justify-content:center"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
              <router-link to="/store-owner/earnings" class="so-btn so-btn-outline" style="justify-content:center"><i class="fas fa-chart-line"></i> Ganancias</router-link>
            </div>
          </div>
        </template>
      </div>
    </div>`,
  setup() { return { Store }; },
  data() { return { loading: true, store: {}, stats: { todayOrders: 0, todayEarnings: 0, pendingOrders: 0 } }; },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } PushNotifications.registerForContext(); this.loadDashboard(); },
  methods: {
    async loadDashboard() {
      try {
        const token = localStorage.getItem('storeOwnerToken');
        const res = await API.post('/store-owner/dashboard', { token });
        if (res.store) {
          this.store = res.store;
          const u = JSON.parse(localStorage.getItem('storeOwnerUser') || '{}');
          if (u.id) {
            u.restaurant_id = res.store.id;
            u.restaurant = res.store;
            localStorage.setItem('storeOwnerUser', JSON.stringify(u));
            PushNotifications.registerStoreOwner(u.id, res.store.id);
          }
        }
        if (res.stats) this.stats = res.stats;
      } catch (e) {}
      this.loading = false;
    },
    async toggleStatus(confirmed) { try { const token = localStorage.getItem('storeOwnerToken'); const res = await API.post('/store-owner/toggle-store-status', { token, confirm: confirmed === true }); if (res.success) { this.store.is_active = res.is_active; this.store.is_open = res.is_active; } else if (res.needs_confirm && confirm(res.message)) await this.toggleStatus(true); } catch(e) {} }
  }
};

const StoreOwnerOrdersPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders" class="active"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar">
          <span class="so-topbar-title">Pedidos</span>
        </div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders" class="active"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">
          <button v-for="tab in tabs" :key="tab.id" class="so-btn so-btn-sm" :class="activeTab===tab.id?'so-btn-primary':'so-btn-outline'" @click="activeTab=tab.id">{{tab.label}}</button>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div v-if="!filteredOrders.length" style="text-align:center;padding:40px;color:var(--muted)"><i class="fas fa-receipt" style="font-size:36px;margin-bottom:12px;display:block"></i><p>Sin pedidos</p></div>
          <div class="so-card" v-for="o in filteredOrders" :key="o.id" style="cursor:pointer" @click="$router.push('/store-owner/order/'+o.id)">
            <div class="so-card-body" style="display:flex;justify-content:space-between;align-items:center">
              <div>
                <strong style="font-size:14px">#{{o.unique_order_id}}</strong>
                <div style="font-size:12px;color:var(--muted);margin-top:2px">{{o.orderitems ? o.orderitems.length : 0}} items</div>
                <div v-if="deliveryTypeLabel(o)" style="font-size:12px;color:var(--muted);margin-top:2px"><i :class="o.delivery_type==2?'fas fa-store':'fas fa-motorcycle'"></i> {{deliveryTypeLabel(o)}}</div>
                <div v-if="scheduleLabel(o)" style="font-size:12px;color:#ff9800;margin-top:2px"><i class="fas fa-clock"></i> Programado: {{scheduleLabel(o)}}</div>
              </div>
              <div style="text-align:right">
                <span class="so-badge" :class="statusClass(o.orderstatus_id)">{{statusText(o.orderstatus_id)}}</span>
                <div style="font-size:14px;font-weight:600;margin-top:4px">{{Store.formatPrice(o.total)}}</div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>`,
  setup() { return { Store, scheduleLabel, deliveryTypeLabel }; },
  data() { return { orders: [], pastOrders: [], loading: true, activeTab: 'new', tabs: [{ id: 'new', label: 'Nuevos' }, { id: 'preparing', label: 'Preparando' }, { id: 'all', label: 'Todos' }] }; },
  computed: {
    filteredOrders() {
      if (this.activeTab === 'new') return this.orders.filter(isNewOrder);
      if (this.activeTab === 'preparing') return this.orders.filter(o => [2, 3, 4, 7, 12, 13, 14].includes(o.orderstatus_id));
      return [...this.orders, ...this.pastOrders];
    }
  },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } PushNotifications.registerForContext(); this.loadOrders(); this.interval = setInterval(() => this.loadOrders(), 20000); this._onNewOrders = () => this.loadOrders(); window.addEventListener('store-owner:new-orders', this._onNewOrders); },
  beforeUnmount() { if (this._stopRealtime) this._stopRealtime(); if (this.interval) clearInterval(this.interval); if (this._onNewOrders) window.removeEventListener('store-owner:new-orders', this._onNewOrders); },
  methods: {
    async loadOrders() { try { const token = localStorage.getItem('storeOwnerToken'); const [res, past] = await Promise.all([API.post('/store-owner/get-orders', { token }), API.post('/store-owner/get-past-orders', { token })]); this.orders = Array.isArray(res) ? res : (res.data || []); this.pastOrders = Array.isArray(past) ? past : (past.data || []); } catch(e) {} this.syncRealtime(); this.loading = false; },
    syncRealtime() { if (!window.OrderRealtime) return; const ids = (this.orders || []).map(o => o.unique_order_id).filter(Boolean).sort(); const key = ids.join(','); if (key === this._rtKey) return; this._rtKey = key; if (this._stopRealtime) this._stopRealtime(); this._stopRealtime = OrderRealtime.watch(ids, () => this.loadOrders()); },
    statusText(id) { return {1:'Nuevo',2:'Aceptado',3:'En delivery',4:'En camino',5:'Entregado',6:'Cancelado',7:'Listo para recojo',8:'Pago pendiente',10:'Programado',11:'Confirmado',12:'En preparacion',13:'Listo para recojo',14:'Pedido recogido'}[id] || ''; },
    statusClass(id) { return [5,7,13,14].includes(id)?'so-badge-success':[6].includes(id)?'so-badge-danger':'so-badge-info'; }
  }
};

const StoreOwnerOrderDetailPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders" class="active"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar">
          <button style="background:none;border:none;font-size:18px" @click="$router.back()"><i class="fas fa-arrow-left"></i></button>
          <span class="so-topbar-title">Pedido #{{order ? order.unique_order_id : ''}}</span>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else-if="order">
          <div style="text-align:center;margin-bottom:16px">
            <span class="so-badge" :class="statusClass(order.orderstatus_id)" style="font-size:13px;padding:6px 14px">{{statusText(order.orderstatus_id)}}</span>
            <div v-if="deliveryTypeLabel(order)" style="font-size:13px;color:var(--muted);margin-top:8px"><i :class="order.delivery_type==2?'fas fa-store':'fas fa-motorcycle'"></i> {{deliveryTypeLabel(order)}}</div>
            <div v-if="scheduleLabel(order)" style="font-size:13px;color:#ff9800;margin-top:8px"><i class="fas fa-clock"></i> Programado: {{scheduleLabel(order)}}</div>
          </div>
          <div class="so-card" v-if="order.customer">
            <div class="so-card-header">Cliente</div>
            <div class="so-card-body">
              <div class="so-form-row">
                <div><strong style="font-size:12px;color:var(--muted)">Nombre</strong><p style="margin:4px 0 0;font-size:14px">{{order.customer.name || '-'}}</p></div>
                <div><strong style="font-size:12px;color:var(--muted)">Telefono</strong><p style="margin:4px 0 0;font-size:14px"><a v-if="order.customer.phone" :href="'tel:'+order.customer.phone">{{order.customer.phone}}</a><span v-else>-</span></p></div>
                <div><strong style="font-size:12px;color:var(--muted)">Correo</strong><p style="margin:4px 0 0;font-size:14px;word-break:break-all"><a v-if="order.customer.email" :href="'mailto:'+order.customer.email">{{order.customer.email}}</a><span v-else>-</span></p></div>
                <div><strong style="font-size:12px;color:var(--muted)">Pedidos en tu tienda</strong><p style="margin:4px 0 0;font-size:14px">{{order.customer.total_orders}} ({{order.customer.delivered_orders}} entregados)</p></div>
                <div v-if="order.customer.created_at"><strong style="font-size:12px;color:var(--muted)">Cliente desde</strong><p style="margin:4px 0 0;font-size:14px">{{fmtDate(order.customer.created_at)}}</p></div>
              </div>
            </div>
          </div>
          <div class="so-card">
            <div class="so-card-header">Entrega</div>
            <div class="so-card-body">
              <div class="so-form-row">
                <div><strong style="font-size:12px;color:var(--muted)">Tipo</strong><p style="margin:4px 0 0;font-size:14px">{{deliveryTypeLabel(order) || (order.delivery_type==2?'Recojo en tienda':'Entrega a domicilio')}}</p></div>
                <div><strong style="font-size:12px;color:var(--muted)">Pedido realizado</strong><p style="margin:4px 0 0;font-size:14px">{{fmtDate(order.created_at)}}</p></div>
                <template v-if="order.delivery_address">
                  <div><strong style="font-size:12px;color:var(--muted)">Direccion</strong><p style="margin:4px 0 0;font-size:14px">{{order.delivery_address.address || '-'}}</p></div>
                  <div v-if="order.delivery_address.house||order.delivery_address.tag"><strong style="font-size:12px;color:var(--muted)">Casa / referencia</strong><p style="margin:4px 0 0;font-size:14px">{{[order.delivery_address.tag, order.delivery_address.house].filter(Boolean).join(' - ')}}</p></div>
                  <div v-if="order.distance"><strong style="font-size:12px;color:var(--muted)">Distancia</strong><p style="margin:4px 0 0;font-size:14px">{{order.distance}} km</p></div>
                </template>
              </div>
              <div v-if="order.order_comment" style="margin-top:12px;background:#fff3e0;padding:10px;border-radius:6px;font-size:13px"><i class="fas fa-comment" style="color:#ff9800;margin-right:6px"></i>{{order.order_comment}}</div>
            </div>
          </div>
          <div class="so-card" v-if="order.delivery_address">
            <div class="so-card-header">Repartidor</div>
            <div class="so-card-body">
              <template v-if="order.delivery_guy">
                <div class="so-form-row">
                  <div><strong style="font-size:12px;color:var(--muted)">Nombre</strong><p style="margin:4px 0 0;font-size:14px">{{order.delivery_guy.name || '-'}}</p></div>
                  <div><strong style="font-size:12px;color:var(--muted)">Telefono</strong><p style="margin:4px 0 0;font-size:14px"><a v-if="order.delivery_guy.phone" :href="'tel:'+order.delivery_guy.phone">{{order.delivery_guy.phone}}</a><span v-else>-</span></p></div>
                  <div v-if="order.delivery_guy.vehicle_type||order.delivery_guy.vehicle_number"><strong style="font-size:12px;color:var(--muted)">Vehiculo</strong><p style="margin:4px 0 0;font-size:14px">{{[order.delivery_guy.vehicle_type, order.delivery_guy.vehicle_number].filter(Boolean).join(' - ')}}</p></div>
                  <div v-if="[3,4].includes(order.orderstatus_id)"><strong style="font-size:12px;color:var(--muted)">Ubicacion</strong><p style="margin:4px 0 0;font-size:14px">{{driverSeenText}}</p></div>
                </div>
              </template>
              <p v-else style="margin:0;font-size:14px;color:var(--muted)">Aun no hay repartidor asignado.</p>
              <div v-if="mapEnabled" style="margin-top:14px">
                <div id="storeOrderMap" style="width:100%;height:300px;border-radius:10px;background:var(--bg)"></div>
                <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-top:8px"><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#4caf50;margin-right:4px"></span>Tienda</span><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#2196f3;margin-right:4px"></span>Entrega</span><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#ff5722;margin-right:4px"></span>Repartidor</span></div>
                <div v-if="mapMsg" style="font-size:12px;color:var(--muted);margin-top:6px">{{mapMsg}}</div>
              </div>
            </div>
          </div>
          <div class="so-card">
            <div class="so-card-header">Items del pedido</div>
            <div class="so-card-body" style="padding:0">
              <table class="so-table">
                <thead><tr><th>Item</th><th>Cant</th><th>Precio</th></tr></thead>
                <tbody>
                  <tr v-for="item in order.orderitems" :key="item.id"><td>{{item.name}}<div v-for="a in (item.order_item_addons||[])" :key="a.id" style="font-size:12px;color:var(--muted)">+ {{a.addon_category_name ? a.addon_category_name + ': ' : ''}}{{a.addon_name}}</div></td><td>{{item.quantity}}</td><td>{{Store.formatPrice(item.price * item.quantity)}}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="so-card">
            <div class="so-card-header">Pago</div>
            <div class="so-card-body">
              <table class="so-table">
                <tbody>
                  <tr v-if="positive(order.sub_total)"><td>Subtotal</td><td style="text-align:right">{{Store.formatPrice(order.sub_total)}}</td></tr>
                  <tr v-if="positive(order.delivery_charge)"><td>Envio</td><td style="text-align:right">{{Store.formatPrice(order.delivery_charge)}}</td></tr>
                  <tr v-if="positive(order.restaurant_charge)"><td>Cargo de la tienda</td><td style="text-align:right">{{Store.formatPrice(order.restaurant_charge)}}</td></tr>
                  <tr v-if="positive(order.coupon_amount)"><td>Cupon {{order.coupon_name}}</td><td style="text-align:right">-{{Store.formatPrice(order.coupon_amount)}}</td></tr>
                  <tr v-if="positive(order.tip_amount)"><td>Propina</td><td style="text-align:right">{{Store.formatPrice(order.tip_amount)}}</td></tr>
                  <tr v-if="positive(order.wallet_amount)"><td>Pagado con billetera</td><td style="text-align:right">{{Store.formatPrice(order.wallet_amount)}}</td></tr>
                  <tr><td style="font-weight:600">Total</td><td style="text-align:right;font-weight:600">{{Store.formatPrice(order.total)}}</td></tr>
                  <tr><td>Metodo de pago</td><td style="text-align:right">{{order.payment_mode || 'COD'}}</td></tr>
                  <tr v-if="positive(order.cash_change_amount)"><td>Cliente paga con</td><td style="text-align:right">{{Store.formatPrice(order.cash_change_amount)}}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button v-if="order.orderstatus_id===1" class="so-btn so-btn-success" style="flex:1" @click="acceptOrder" :disabled="actionLoading"><i class="fas fa-check"></i> Aceptar</button>
            <button v-if="order.orderstatus_id===10" class="so-btn so-btn-success" style="flex:1" @click="confirmScheduled" :disabled="actionLoading"><i class="fas fa-check"></i> Confirmar programado</button>
            <button v-if="order.orderstatus_id===2" class="so-btn so-btn-primary" style="flex:1" @click="markPreparing" :disabled="actionLoading"><i class="fas fa-fire"></i> En preparacion</button>
            <button v-if="(order.orderstatus_id===2||order.orderstatus_id===12)&&order.delivery_type===2" class="so-btn so-btn-primary" style="flex:1" @click="markReady" :disabled="actionLoading"><i class="fas fa-box"></i> Listo para Recoger</button>
            <button v-if="order.orderstatus_id===7&&order.delivery_type===2" class="so-btn so-btn-success" style="flex:1" @click="markPickedUp" :disabled="actionLoading"><i class="fas fa-hand-holding"></i> Pedido recogido</button>
            <button v-if="order.orderstatus_id===14&&order.delivery_type===2" class="so-btn so-btn-success" style="flex:1" @click="markCompleted" :disabled="actionLoading"><i class="fas fa-check-double"></i> Pedido entregado</button>
            <button v-if="[2,3,12].includes(order.orderstatus_id)&&order.delivery_type===1&&!order.ready_at" class="so-btn so-btn-primary" style="flex:1" @click="markDeliveryReady" :disabled="actionLoading"><i class="fas fa-box"></i> Listo para recojo</button>
            <button v-if="[1,2,10,11,12].includes(order.orderstatus_id)&&!order.ready_at" class="so-btn so-btn-danger" style="flex:1" @click="showCancelModal=true" :disabled="actionLoading"><i class="fas fa-times"></i> {{[1,10,11].includes(order.orderstatus_id)?'Rechazar':'Cancelar'}}</button>
          </div>
          <div v-if="showCancelModal" class="so-modal" @click.self="closeCancelModal">
            <div class="so-modal-content" role="dialog" aria-modal="true">
              <div class="so-modal-title">{{[1,10,11].includes(order.orderstatus_id)?'Rechazar pedido':'Cancelar pedido'}}</div>
              <p style="font-size:14px;margin-bottom:16px">{{[1,10,11].includes(order.orderstatus_id)?'Seguro que quieres rechazar este pedido?':'Seguro que quieres cancelar este pedido?'}} Esta accion no se puede deshacer.</p>
              <div style="display:flex;gap:10px;flex-wrap:wrap">
                <button class="so-btn so-btn-danger" style="flex:1;justify-content:center" @click="cancelOrder" :disabled="actionLoading"><i class="fas fa-times"></i> {{actionLoading?'Procesando...':([1,10,11].includes(order.orderstatus_id)?'Si, rechazar':'Si, cancelar')}}</button>
                <button class="so-btn so-btn-outline" style="flex:1;justify-content:center" @click="closeCancelModal" :disabled="actionLoading">Volver</button>
              </div>
            </div>
          </div>
          <div v-if="successMsg" style="margin-top:12px;background:#e8f5e9;color:#2e7d32;padding:10px;border-radius:8px;font-size:13px;text-align:center">{{successMsg}}</div>
          <div v-if="errorMsg" style="margin-top:12px;background:#ffebee;color:#c62828;padding:10px;border-radius:8px;font-size:13px;text-align:center">{{errorMsg}}</div>
        </template>
      </div>
    </div>`,
  setup() { return { Store, scheduleLabel, deliveryTypeLabel, positive, fmtDate }; },
  data() { return { order: null, loading: true, actionLoading: false, showCancelModal: false, successMsg: '', errorMsg: '', mapMsg: '' }; },
  computed: {
    mapEnabled() { const o = this.order; return !!(o && o.delivery_address && (o.delivery_address.lat !== null || (o.store_location && o.store_location.lat !== null))); },
    driverSeenText() {
      const g = this.order && this.order.delivery_guy;
      if (!g || g.lat === null) return 'Sin ubicacion reciente';
      const min = g.updated_at ? Math.max(0, Math.round((Date.now() - g.updated_at) / 60000)) : null;
      return min === null ? 'Ubicacion disponible' : (min < 1 ? 'Actualizada hace instantes' : 'Actualizada hace ' + min + ' min');
    },
    trackable() { const o = this.order; return !!(o && o.delivery_address && o.delivery_guy && [3, 4].includes(o.orderstatus_id)); }
  },
  async mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } await this.loadOrder(); if (window.OrderRealtime && this.order && this.order.unique_order_id) this._stopRealtime = OrderRealtime.watch([this.order.unique_order_id], () => this.loadOrder()); },
  beforeUnmount() { if (this._stopRealtime) this._stopRealtime(); this.stopTracking(); this._unmounted = true; },
  methods: {
    async loadOrder() { try { const token = localStorage.getItem('storeOwnerToken'); this.order = await API.post('/store-owner/get-single-order', { token, order_id: this.$route.params.id }); } catch(e) {} this.loading = false; this.syncTracking(); this.$nextTick(() => this.drawMap()); },
    syncTracking() {
      if (this.trackable && !this._trackTimer) this._trackTimer = setInterval(() => { if (!document.hidden) this.loadOrder(); }, 20000);
      else if (!this.trackable) this.stopTracking();
    },
    stopTracking() { if (this._trackTimer) { clearInterval(this._trackTimer); this._trackTimer = null; } },
    async drawMap() {
      const el = this.mapEnabled ? document.getElementById('storeOrderMap') : null;
      if (!el) { this._map = null; return; }
      try { await loadGoogleMaps(); } catch (e) { this.mapMsg = e.message; return; }
      if (this._unmounted || document.getElementById('storeOrderMap') !== el) return;
      this.mapMsg = '';
      const o = this.order, loc = o.delivery_address, st = o.store_location, g = o.delivery_guy;
      const ok = (p) => p && p.lat !== null && p.lng !== null;
      if (!this._map || this._mapEl !== el) {
        this._mapEl = el;
        this._map = Vue.markRaw(new google.maps.Map(el, { zoom: 14, center: ok(loc) ? { lat: loc.lat, lng: loc.lng } : { lat: st.lat, lng: st.lng }, mapId: Store.settings.googleMapId || 'DEMO_MAP_ID', disableDefaultUI: true, zoomControl: true }));
        this._markers = {};
        this._fitted = false;
        this._fittedDriver = false;
      }
      const put = (key, p, title, color, kind) => {
        if (!ok(p)) { if (this._markers[key]) { this._markers[key].map = null; delete this._markers[key]; } return; }
        const pos = { lat: p.lat, lng: p.lng };
        if (this._markers[key]) this._markers[key].position = pos;
        else this._markers[key] = key === 'driver'
          ? Vue.markRaw(new google.maps.marker.AdvancedMarkerElement({ position: pos, map: this._map, title, content: window.motoIcon(color, title) }))
          : mapDot(this._map, pos, title, color, kind);
      };
      put('store', st, 'Tienda', '#4caf50', 'store');
      put('home', loc, 'Direccion de entrega', '#2196f3', 'home');
      put('driver', g, 'Repartidor', '#ff5722', 'driver');
      if (!this._fitted || (ok(g) && !this._fittedDriver)) {
        const pts = [st, loc, g].filter(ok);
        if (pts.length === 1) { this._map.setCenter({ lat: pts[0].lat, lng: pts[0].lng }); this._map.setZoom(15); }
        else if (pts.length > 1) {
          const b = new google.maps.LatLngBounds();
          pts.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
          this._map.fitBounds(b, 50);
          google.maps.event.addListenerOnce(this._map, 'idle', () => { if (this._map && this._map.getZoom() > 16) this._map.setZoom(16); });
        }
        this._fitted = true;
        if (ok(g)) this._fittedDriver = true;
      }
    },
    async acceptOrder() { this.actionLoading = true; this.errorMsg = ''; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/accept-order', { token, order_id: this.order.id }); this.order.orderstatus_id = 2; this.successMsg = 'Pedido aceptado!'; } catch(e) { this.errorMsg = e.message || 'No se pudo aceptar el pedido'; await this.loadOrder(); } this.actionLoading = false; },
    async confirmScheduled() { this.actionLoading = true; this.errorMsg = ''; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/confirm-scheduled-order', { token, order_id: this.order.id }); await this.loadOrder(); this.successMsg = 'Pedido programado confirmado'; } catch(e) { this.errorMsg = e.message || 'No se pudo confirmar el pedido'; await this.loadOrder(); } this.actionLoading = false; },
    async markPreparing() { this.actionLoading = true; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/mark-order-preparing', { token, order_id: this.order.id }); this.order.orderstatus_id = 12; this.successMsg = 'Pedido en preparacion'; } catch(e) {} this.actionLoading = false; },
    async markReady() { this.actionLoading = true; this.errorMsg = ''; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/mark-selfpickup-order-ready', { token, order_id: this.order.id }); this.order.orderstatus_id = 7; this.successMsg = 'Marcado como listo!'; } catch(e) { this.errorMsg = e.message || 'No se pudo marcar como listo'; await this.loadOrder(); } this.actionLoading = false; },
    async markPickedUp() { this.actionLoading = true; this.successMsg = ''; this.errorMsg = ''; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/mark-selfpickup-order-picked-up', { token, order_id: this.order.id }); this.order.orderstatus_id = 14; this.successMsg = 'Pedido recogido. Avisamos al cliente'; } catch(e) { this.errorMsg = e.message || 'No se pudo marcar como recogido'; await this.loadOrder(); } this.actionLoading = false; },
    async markCompleted() { this.actionLoading = true; this.successMsg = ''; this.errorMsg = ''; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/mark-selfpickup-order-completed', { token, order_id: this.order.id }); this.order.orderstatus_id = 5; this.successMsg = 'Pedido entregado. Avisamos al cliente'; } catch(e) { this.errorMsg = e.message || 'No se pudo marcar como entregado'; await this.loadOrder(); } this.actionLoading = false; },
    async markDeliveryReady() { this.actionLoading = true; this.successMsg = ''; this.errorMsg = ''; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/mark-order-ready', { token, order_id: this.order.id }); if (this.order.orderstatus_id !== 3) this.order.orderstatus_id = 13; this.order.ready_at = new Date().toISOString(); this.successMsg = 'Avisamos al cliente y al repartidor'; } catch(e) { this.errorMsg = e.message || 'No se pudo marcar como listo'; await this.loadOrder(); } this.actionLoading = false; },
    closeCancelModal() { if (!this.actionLoading) this.showCancelModal = false; },
    async cancelOrder() { this.actionLoading = true; this.errorMsg = ''; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/cancel-order', { token, order_id: this.order.id }); this.order.orderstatus_id = 6; this.successMsg = 'Pedido rechazado'; } catch(e) { this.errorMsg = e.message || 'No se pudo rechazar el pedido'; await this.loadOrder(); } this.actionLoading = false; this.showCancelModal = false; },
    statusText(id) { return {1:'Nuevo',2:'Aceptado',3:'En delivery',4:'En camino',5:'Entregado',6:'Cancelado',7:'Listo para recojo',8:'Pago pendiente',10:'Programado',11:'Confirmado',12:'En preparacion',13:'Listo para recojo',14:'Pedido recogido'}[id] || ''; },
    statusClass(id) { return [5,7,13,14].includes(id)?'so-badge-success':[6].includes(id)?'so-badge-danger':'so-badge-info'; }
  }
};

const StoreOwnerHistoryPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history" class="active"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar"><span class="so-topbar-title">Historial</span></div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div v-if="!orders.length" style="text-align:center;padding:40px;color:var(--muted)"><i class="fas fa-history" style="font-size:36px;margin-bottom:12px;display:block"></i><p>Sin pedidos completados</p></div>
          <div class="so-card" v-for="o in orders" :key="o.id" style="cursor:pointer" @click="$router.push('/store-owner/order/'+o.id)">
            <div class="so-card-body" style="display:flex;justify-content:space-between;align-items:center">
              <div>
                <strong style="font-size:14px">#{{o.unique_order_id}}</strong>
                <div style="font-size:12px;color:var(--muted);margin-top:2px">{{formatDate(o.created_at)}}</div>
              </div>
              <div style="text-align:right">
                <span class="so-badge" :class="o.orderstatus_id===5?'so-badge-success':'so-badge-danger'">{{o.orderstatus_id===5?'Entregado':'Cancelado'}}</span>
                <div style="font-size:14px;font-weight:600;margin-top:4px">{{Store.formatPrice(o.total)}}</div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>`,
  setup() { return { Store }; },
  data() { return { orders: [], loading: true }; },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } this.load(); },
  methods: {
    async load() { try { const token = localStorage.getItem('storeOwnerToken'); const res = await API.post('/store-owner/get-past-orders', { token }); this.orders = Array.isArray(res) ? res : (res.data || []); } catch(e) {} this.loading = false; },
    formatDate(d) { if (!d) return ''; return new Date(d).toLocaleDateString('es', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); }
  }
};

const StoreOwnerReviewsPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews" class="active"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar"><span class="so-topbar-title">Valoraciones</span></div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div v-if="loading" class="loading" role="status" aria-label="Cargando valoraciones"><div class="spinner"></div></div>
        <div v-else-if="loadError" class="so-card"><div class="so-card-body so-empty" role="alert">
          <i class="fas fa-exclamation-circle" aria-hidden="true"></i>
          <p>No se pudieron cargar las valoraciones.</p>
          <button type="button" class="so-btn so-btn-outline" @click="reload"><i class="fas fa-redo" aria-hidden="true"></i> Reintentar</button>
        </div></div>
        <template v-else>
          <div class="so-stats">
            <div class="so-stat"><div class="so-stat-value">{{total}}</div><div class="so-stat-label">Valoraciones</div></div>
            <div class="so-stat">
              <div class="so-stat-value"><i class="fas fa-star so-star" aria-hidden="true"></i> {{average}}</div>
              <div class="so-stat-label">Promedio de 5</div>
            </div>
          </div>
          <div v-if="!reviews.length" class="so-card"><div class="so-card-body so-empty">
            <i class="far fa-star" aria-hidden="true"></i>
            <p><strong>Aún no tienes valoraciones</strong></p>
            <p>Cuando tus clientes califiquen sus pedidos entregados, aparecerán aquí y podrás responderles.</p>
          </div></div>
          <article class="so-card so-review" v-for="r in reviews" :key="r.id" :aria-labelledby="'rev-name-'+r.id">
            <div class="so-card-body">
              <div class="so-review-head">
                <div>
                  <strong :id="'rev-name-'+r.id">{{r.customer_name}}</strong>
                  <div class="so-review-date"><time :datetime="r.created_at">{{formatDate(r.created_at)}}</time></div>
                </div>
                <span class="so-review-stars" role="img" :aria-label="r.rating+' de 5 estrellas'">
                  <i v-for="n in 5" :key="n" :class="n <= r.rating ? 'fas fa-star' : 'far fa-star'" aria-hidden="true"></i>
                  <span class="so-review-score" aria-hidden="true">{{r.rating}}/5</span>
                </span>
              </div>
              <p class="so-review-comment" :class="{ 'so-review-empty': !r.comment }">{{r.comment || 'Sin comentario'}}</p>
              <div v-if="r.reply && editing !== r.id" class="so-review-reply">
                <div class="so-review-reply-label"><i class="fas fa-reply" aria-hidden="true"></i> Tu respuesta</div>
                <p>{{r.reply}}</p>
              </div>
              <form v-if="editing === r.id" class="so-review-form" @submit.prevent="saveReply(r)">
                <div class="so-form-group">
                  <label :for="'rev-reply-'+r.id">{{r.reply ? 'Editar respuesta' : 'Responder a ' + r.customer_name}}</label>
                  <textarea :id="'rev-reply-'+r.id" v-model="draft" rows="3" maxlength="500" required :aria-describedby="'rev-help-'+r.id" :aria-invalid="replyError ? 'true' : 'false'"></textarea>
                  <div :id="'rev-help-'+r.id" class="so-review-help">{{draft.length}}/500 · El cliente verá tu respuesta junto a su valoración.</div>
                </div>
                <div v-if="replyError" class="so-review-error" role="alert">{{replyError}}</div>
                <div class="so-review-actions">
                  <button type="button" class="so-btn so-btn-outline" @click="cancelReply" :disabled="saving">Cancelar</button>
                  <button type="submit" class="so-btn so-btn-primary" :disabled="saving || !draft.trim()"><i class="fas fa-paper-plane" aria-hidden="true"></i> {{saving ? 'Guardando...' : 'Publicar respuesta'}}</button>
                </div>
              </form>
              <div v-else class="so-review-actions">
                <button type="button" class="so-btn so-btn-outline so-btn-sm" @click="startReply(r)" :disabled="saving">
                  <i :class="r.reply ? 'fas fa-pen' : 'fas fa-reply'" aria-hidden="true"></i> {{r.reply ? 'Editar respuesta' : 'Responder'}}
                </button>
              </div>
            </div>
          </article>
        </template>
      </div>
    </div>`,
  setup() { return { Store }; },
  data() { return { reviews: [], total: 0, average: '0', loading: true, loadError: false, editing: null, draft: '', saving: false, replyError: '' }; },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } this.load(); },
  methods: {
    async load() { this.loadError = false; try { const token = localStorage.getItem('storeOwnerToken'); const res = await API.post('/store-owner/get-ratings', { token }); this.reviews = res.reviews || []; this.total = res.total || 0; this.average = res.average || '0'; } catch(e) { this.loadError = true; } this.loading = false; },
    reload() { this.loading = true; this.load(); },
    startReply(r) { this.editing = r.id; this.draft = r.reply || ''; this.replyError = ''; this.$nextTick(() => { const el = document.getElementById('rev-reply-' + r.id); if (el) el.focus(); }); },
    cancelReply() { this.editing = null; this.draft = ''; this.replyError = ''; },
    async saveReply(r) {
      const reply = this.draft.trim();
      if (!reply) { this.replyError = 'Escribe una respuesta'; return; }
      this.saving = true; this.replyError = '';
      try {
        const token = localStorage.getItem('storeOwnerToken');
        await API.post('/store-owner/reply-rating', { token, rating_id: r.id, reply });
        r.reply = reply.slice(0, 500);
        this.cancelReply();
      } catch (e) {
        this.replyError = e && e.status ? (e.message || 'No se pudo guardar la respuesta') : 'No se pudo guardar la respuesta. Solo se responden valoraciones de pedidos entregados; inténtalo de nuevo.';
      }
      this.saving = false;
    },
    formatDate(d) { if (!d) return ''; return new Date(d).toLocaleDateString('es', { day:'numeric', month:'short', year:'numeric' }); }
  }
};

const StoreOwnerEarningsPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings" class="active"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar"><span class="so-topbar-title">Ganancias</span></div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings" class="active"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div class="so-stats">
            <div class="so-stat"><div class="so-stat-value" style="color:#4caf50">{{Store.formatPrice(total)}}</div><div class="so-stat-label">Total del periodo</div></div>
            <div class="so-stat"><div class="so-stat-value" style="color:var(--primary)">{{orderCount}}</div><div class="so-stat-label">Pedidos</div></div>
          </div>
          <div v-if="balance" class="so-card">
            <div class="so-card-header"><span>Mi saldo</span></div>
            <div class="so-card-body">
              <div class="so-stats" style="margin-bottom:12px">
                <div class="so-stat"><div class="so-stat-value" style="color:#4caf50">{{Store.formatPrice(balance.available)}}</div><div class="so-stat-label">Disponible</div></div>
                <div class="so-stat"><div class="so-stat-value" style="color:#ff9800">{{Store.formatPrice(balance.requested)}}</div><div class="so-stat-label">Solicitado</div></div>
                <div class="so-stat"><div class="so-stat-value">{{Store.formatPrice(balance.paid)}}</div><div class="so-stat-label">Pagado</div></div>
              </div>
              <div style="font-size:12px;color:var(--muted);margin-bottom:10px">Recibes el subtotal de tus productos menos la comisión de la plataforma ({{commissionRate}}%). El envío y la propina no pagan comisión.</div>
              <button class="so-btn so-btn-success" :disabled="requesting || !(balance.available > 0)" @click="requestPayout"><i class="fas fa-hand-holding-usd"></i> {{requesting ? 'Enviando...' : 'Solicitar pago de ' + Store.formatPrice(balance.available)}}</button>
              <div v-if="payoutMsg" style="margin-top:8px;font-size:13px" :style="{color: payoutOk ? '#2e7d32' : '#c62828'}">{{payoutMsg}}</div>
              <div v-if="payouts.length" style="margin-top:16px">
                <div style="font-size:13px;font-weight:600;margin-bottom:6px">Historial de solicitudes</div>
                <div v-for="p in payouts" :key="p.id" style="padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">
                  <div style="display:flex;justify-content:space-between"><span>{{formatDay(p.created_at)}} &middot; {{Store.formatPrice(p.amount)}}</span><strong :style="{color: p.status==='paid' ? '#4caf50' : p.status==='rejected' ? '#9e9e9e' : '#ff9800'}">{{payoutStatus(p.status)}}</strong></div>
                  <div v-if="p.status==='paid'" style="font-size:12px;color:var(--muted)">Depositado {{Store.formatPrice(p.paid_amount)}} el {{formatDay(p.paid_at)}} &middot; Ref. {{p.reference}}<span v-if="Number(p.difference) !== 0"> &middot; Diferencia {{Store.formatPrice(p.difference)}}</span></div>
                  <div v-else-if="p.status==='rejected' && p.notes" style="font-size:12px;color:var(--muted)">{{p.notes}}</div>
                </div>
              </div>
            </div>
          </div>
          <div class="so-card">
            <div class="so-card-header">
              <span>Ganancias</span>
              <div style="display:flex;gap:6px">
                <button v-for="f in filters" :key="f.id" class="so-btn so-btn-sm" :class="activeFilter===f.id?'so-btn-primary':'so-btn-outline'" @click="setFilter(f.id)">{{f.label}}</button>
              </div>
            </div>
            <div class="so-card-body">
              <div v-if="activeFilter==='custom'" style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
                <input type="date" v-model="dateFrom" class="so-btn so-btn-outline" style="padding:6px 10px">
                <span style="color:var(--muted)">a</span>
                <input type="date" v-model="dateTo" class="so-btn so-btn-outline" style="padding:6px 10px">
                <button class="so-btn so-btn-primary so-btn-sm" @click="loadData"><i class="fas fa-search"></i></button>
              </div>
              <div style="position:relative;height:220px"><canvas id="earningsChart"></canvas></div>
            </div>
          </div>
        </template>
      </div>
    </div>`,
  setup() { return { Store }; },
  data() {
    const today = new Date().toISOString().split('T')[0];
    return { balance: null, payouts: [], commissionRate: 0, requesting: false, payoutMsg: '', payoutOk: false, loading: true, total: 0, orderCount: 0, chartData: { labels: [], values: [] }, activeFilter: 'week', dateFrom: today, dateTo: today, chart: null, filters: [{ id: 'week', label: '7d' }, { id: 'month', label: '30d' }, { id: 'custom', label: 'Rango' }] };
  },
  async mounted() {
    if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; }
    await this.loadData(); this.loadChart();
  },
  methods: {
    setFilter(f) { this.activeFilter = f; if (f !== 'custom') this.loadData(); },
    async loadData() {
      this.loading = !this.chart;
      try {
        const token = localStorage.getItem('storeOwnerToken');
        let url = '/store-owner/get-earnings?filter=' + this.activeFilter;
        if (this.activeFilter === 'custom') url += '&from=' + this.dateFrom + '&to=' + this.dateTo;
        const res = await API.post(url, { token });
        this.total = res.total || 0; this.orderCount = res.orderCount || 0;
        this.balance = res.balance || null; this.payouts = res.payouts || []; this.commissionRate = res.commission_rate || 0;
        this.chartData = { labels: res.labels || [], values: res.values || [] };
        this.$nextTick(() => this.loadChart());
      } catch(e) {}
      this.loading = false;
    },
    payoutStatus(s) { return { requested: 'Solicitado', pending: 'Solicitado', paid: 'Pagado', rejected: 'Rechazado' }[s] || s; },
    formatDay(d) { return d ? new Date(d).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Lima' }) : ''; },
    async requestPayout() {
      if (this.requesting) return;
      if (!confirm('Solicitar el pago de tu saldo disponible?')) return;
      this.requesting = true; this.payoutMsg = '';
      try {
        const token = localStorage.getItem('storeOwnerToken');
        const res = await API.post('/store-owner/send-payout-request', { token });
        this.payoutOk = !!(res && res.success);
        this.payoutMsg = (res && res.message) || (this.payoutOk ? 'Solicitud enviada' : 'No se pudo enviar la solicitud');
        if (this.payoutOk) await this.loadData();
      } catch(e) { this.payoutOk = false; this.payoutMsg = 'No se pudo enviar la solicitud, intenta de nuevo'; }
      this.requesting = false;
    },
    loadChart() {
      const canvas = document.getElementById('earningsChart');
      if (!canvas || !window.Chart) { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4'; s.onload = () => this.renderChart(); document.head.appendChild(s); return; }
      this.renderChart();
    },
    renderChart() {
      const canvas = document.getElementById('earningsChart');
      if (!canvas || !window.Chart) return;
      if (this.chart) { this.chart.destroy(); this.chart = null; }
      this.chart = new Chart(canvas.getContext('2d'), {
        type: 'bar', data: { labels: this.chartData.labels, datasets: [{ label: 'Ganancias', data: this.chartData.values, backgroundColor: 'rgba(76,175,80,.7)', borderColor: '#4caf50', borderWidth: 1, borderRadius: 4 }] },
        options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { callback: v => Store.currency + v } }, x: { grid: { display: false } } } }
      });
    }
  }
};

const StoreOwnerMenuPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu" class="active"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar">
          <span class="so-topbar-title">Productos</span>
          <button class="so-btn so-btn-primary so-btn-sm" @click="openNew"><i class="fas fa-plus"></i> Nuevo</button>
        </div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu" class="active"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div style="margin-bottom:12px"><input v-model="search" placeholder="Buscar producto..." style="width:100%;padding:10px 14px;border:1px solid #e0e0e0;border-radius:8px;font-size:14px"></div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div v-if="!filteredItems.length" style="text-align:center;padding:40px;color:var(--muted)"><i class="fas fa-box" style="font-size:36px;margin-bottom:12px;display:block"></i><p>Sin productos</p></div>
          <div class="so-card" v-for="item in filteredItems" :key="item.id">
            <div class="so-card-body" style="display:flex;gap:12px;align-items:center">
              <img v-if="item.image" :src="Store.imageUrl(item.image)" style="width:50px;height:50px;border-radius:8px;object-fit:cover">
              <div style="flex:1;min-width:0">
                <strong style="font-size:14px">{{item.name}}</strong>
                <div style="font-size:12px;color:var(--muted);margin-top:2px">{{Store.formatPrice(item.price)}} <span v-if="item.old_price>0" style="text-decoration:line-through">{{Store.formatPrice(item.old_price)}}</span></div>
              </div>
              <div style="display:flex;gap:4px;align-items:center">
                <button class="so-btn so-btn-sm" :class="item.is_active?'so-btn-success':'so-btn-outline'" @click="toggleStatus(item)" style="font-size:11px">{{item.is_active?'ON':'OFF'}}</button>
                <button class="so-btn so-btn-outline so-btn-sm" @click="startEdit(item)"><i class="fas fa-edit"></i></button>
                <button class="so-btn so-btn-sm" style="background:#ffebee;color:#c62828" @click="deleteItem(item)"><i class="fas fa-trash"></i></button>
              </div>
            </div>
          </div>
        </template>
      </div>
      <div v-if="showForm" class="so-modal" @click.self="showForm=false">
        <div class="so-modal-content" style="max-height:90vh;overflow-y:auto">
          <div class="so-modal-title">{{editItem ? 'Editar' : 'Nuevo'}} Producto</div>
          <div class="so-form-group"><label>Nombre *</label><input v-model="form.name" placeholder="Nombre del producto"></div>
          <div class="so-form-row">
            <div class="so-form-group"><label>Precio *</label><input v-model="form.price" type="number" step="0.01"></div>
            <div class="so-form-group"><label>Precio anterior</label><input v-model="form.old_price" type="number" step="0.01" placeholder="0"></div>
          </div>
          <div class="so-form-group"><label>Descripcion</label><textarea v-model="form.description" rows="2" style="width:100%;padding:8px;border:1px solid #e0e0e0;border-radius:6px;resize:vertical"></textarea></div>
          <div class="so-form-group"><label>Categoria</label><select v-model="form.item_category_id" style="width:100%;padding:8px;border:1px solid #e0e0e0;border-radius:6px"><option :value="null">-- Sin categoria --</option><option v-for="c in categories" :key="c.id" :value="c.id">{{c.name}}</option></select></div>
          <div class="so-form-group"><label>Addon Categories</label><div v-for="ac in addonCats" :key="ac.id" style="margin-bottom:4px"><label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer"><input type="checkbox" :value="ac.id" v-model="form.addon_category_ids"> {{ac.name}}</label></div></div>
          <div class="so-form-group"><label>Imagen</label><input type="file" accept="image/*" @change="onFile" style="font-size:13px"></div>
          <div class="so-form-group"><label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" v-model="form.is_recommended"> Recomendado</label></div>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button class="so-btn so-btn-primary" style="flex:1" @click="save" :disabled="saving">{{saving?'Guardando...':'Guardar'}}</button>
            <button class="so-btn so-btn-outline" style="flex:1" @click="showForm=false">Cancelar</button>
          </div>
        </div>
      </div>
    </div>`,
  setup() { return { Store }; },
  data() { return { items: [], categories: [], addonCats: [], loading: true, search: '', showForm: false, editItem: null, saving: false, imageFile: null, form: { name: '', price: '', old_price: '', description: '', item_category_id: null, addon_category_ids: [], is_recommended: false } }; },
  computed: {
    filteredItems() { if (!this.search) return this.items; const q = this.search.toLowerCase(); return this.items.filter(i => i.name.toLowerCase().includes(q)); }
  },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } this.load(); },
  methods: {
    async load() {
      this.loading = true;
      try {
        const token = localStorage.getItem('storeOwnerToken');
        const [items, cats, addons] = await Promise.all([
          API.post('/store-owner/get-menu', { token }),
          API.post('/store-owner/get-categories', { token }),
          API.post('/store-owner/get-addons', { token })
        ]);
        this.items = Array.isArray(items) ? items : [];
        this.categories = Array.isArray(cats) ? cats : [];
        this.addonCats = Array.isArray(addons) ? addons : [];
      } catch(e) {}
      this.loading = false;
    },
    openNew() { this.editItem = null; this.imageFile = null; this.form = { name: '', price: '', old_price: '', description: '', item_category_id: null, addon_category_ids: [], is_recommended: false }; this.showForm = true; },
    startEdit(item) { this.editItem = item; this.imageFile = null; this.form = { name: item.name, price: item.price, old_price: item.old_price || '', description: item.description || '', item_category_id: item.item_category_id || null, addon_category_ids: item.addon_category_ids || [], is_recommended: !!item.is_recommended }; this.showForm = true; },
    onFile(e) { this.imageFile = e.target.files[0] || null; },
    async save() {
      if (!this.form.name || this.form.price === '' || this.form.price == null) return;
      this.saving = true;
      try {
        const token = localStorage.getItem('storeOwnerToken');
        const fd = new FormData();
        fd.append('token', token);
        fd.append('name', this.form.name);
        fd.append('price', this.form.price);
        fd.append('old_price', this.form.old_price || 0);
        fd.append('description', this.form.description || '');
        fd.append('item_category_id', this.form.item_category_id || '');
        fd.append('addon_category_ids', JSON.stringify(this.form.addon_category_ids));
        fd.append('is_recommended', this.form.is_recommended ? 1 : 0);
        if (this.imageFile) fd.append('image', this.imageFile);
        if (this.editItem) {
          fd.append('item_id', this.editItem.id);
          await fetch(`${API.publicApiBase()}/store-owner/update-item`, { method: 'POST', headers: { 'Authorization': 'Bearer ' + token }, body: fd }).then(r => r.json());
        } else {
          await fetch(`${API.publicApiBase()}/store-owner/create-item`, { method: 'POST', headers: { 'Authorization': 'Bearer ' + token }, body: fd }).then(r => r.json());
        }
        this.showForm = false;
        await this.load();
      } catch(e) { console.error(e); }
      this.saving = false;
    },
    async toggleStatus(item) { try { const token = localStorage.getItem('storeOwnerToken'); const res = await API.post('/store-owner/toggle-item-status', { token, item_id: item.id }); if (res.success) item.is_active = res.is_active; } catch(e) {} },
    async deleteItem(item) { if (!confirm('Eliminar ' + item.name + '?')) return; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/delete-item', { token, item_id: item.id }); this.items = this.items.filter(i => i.id !== item.id); } catch(e) {} }
  }
};

const StoreOwnerCategoriesPage = {
  mixins: [StoreOwnerSession],
  setup() { return { Store }; },
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories" class="active"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar">
          <span class="so-topbar-title">Categorias</span>
          <button class="so-btn so-btn-primary so-btn-sm" @click="showForm=true;editCat=null;form={name:''}"><i class="fas fa-plus"></i> Nueva</button>
        </div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div v-if="!categories.length" style="text-align:center;padding:40px;color:var(--muted)"><i class="fas fa-list" style="font-size:36px;margin-bottom:12px;display:block"></i><p>Sin categorias</p></div>
          <div class="so-card">
            <div class="so-card-body" style="padding:0">
              <table class="so-table">
                <thead><tr><th>Nombre</th><th>Acciones</th></tr></thead>
                <tbody>
                  <tr v-for="cat in categories" :key="cat.id">
                    <td><strong>{{cat.name}}</strong></td>
                    <td><button class="so-btn so-btn-outline so-btn-sm" @click="startEdit(cat)"><i class="fas fa-edit"></i></button> <button class="so-btn so-btn-sm" style="background:#ffebee;color:#c62828" @click="deleteCat(cat)"><i class="fas fa-trash"></i></button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>
      </div>
      <div v-if="showForm" class="so-modal" @click.self="showForm=false">
        <div class="so-modal-content">
          <div class="so-modal-title">{{editCat ? 'Editar Categoria' : 'Nueva Categoria'}}</div>
          <div class="so-form-group"><label>Nombre *</label><input v-model="form.name" placeholder="Nombre de la categoria"></div>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button class="so-btn so-btn-primary" style="flex:1" @click="saveCat" :disabled="saving">{{saving?'Guardando...':'Guardar'}}</button>
            <button class="so-btn so-btn-outline" style="flex:1" @click="showForm=false">Cancelar</button>
          </div>
        </div>
      </div>
    </div>`,
  data() { return { categories: [], loading: true, showForm: false, editCat: null, saving: false, form: { name: '' } }; },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } this.load(); },
  methods: {
    async load() { this.loading = true; try { const token = localStorage.getItem('storeOwnerToken'); const res = await API.post('/store-owner/get-categories', { token }); this.categories = Array.isArray(res) ? res : []; } catch(e) {} this.loading = false; },
    startEdit(cat) { this.editCat = cat; this.form = { name: cat.name }; this.showForm = true; },
    async saveCat() {
      if (!this.form.name) return;
      this.saving = true;
      try {
        const token = localStorage.getItem('storeOwnerToken');
        let res;
        if (this.editCat) { res = await API.post('/store-owner/update-category', { token, category_id: this.editCat.id, name: this.form.name }); }
        else { res = await API.post('/store-owner/create-category', { token, name: this.form.name }); }
        if (res.success !== false) { this.showForm = false; await this.load(); }
      } catch(e) { console.error(e); }
      this.saving = false;
    },
    async deleteCat(cat) {
      if (!confirm('Eliminar ' + cat.name + '?')) return;
      try { const token = localStorage.getItem('storeOwnerToken'); const res = await API.post('/store-owner/delete-category', { token, category_id: cat.id }); if (res.success !== false) this.categories = this.categories.filter(c => c.id !== cat.id); } catch(e) { console.error(e); }
    }
  }
};

const StoreOwnerAddonsPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons" class="active"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar">
          <span class="so-topbar-title">Addons</span>
          <button class="so-btn so-btn-primary so-btn-sm" @click="showCatForm=true;editCat=null;catForm={name:'',type:'SINGLE'}"><i class="fas fa-plus"></i> Nueva</button>
        </div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div v-if="!addonCats.length" style="text-align:center;padding:40px;color:var(--muted)"><i class="fas fa-puzzle-piece" style="font-size:36px;margin-bottom:12px;display:block"></i><p>Sin addon categories</p></div>
          <div class="so-card" v-for="cat in addonCats" :key="cat.id">
            <div class="so-card-header">
              <div><strong>{{cat.name}}</strong> <span class="so-badge so-badge-info">{{cat.type==='SINGLE'?'Single':'Multiple'}}</span></div>
              <div style="display:flex;gap:4px">
                <button class="so-btn so-btn-outline so-btn-sm" @click="startEditCat(cat)"><i class="fas fa-edit"></i></button>
                <button class="so-btn so-btn-sm" style="background:#ffebee;color:#c62828" @click="deleteCat(cat)"><i class="fas fa-trash"></i></button>
              </div>
            </div>
            <div class="so-card-body" style="padding:0">
              <table class="so-table">
                <tbody>
                  <tr v-for="addon in cat.items" :key="addon.id">
                    <td>{{addon.name}}</td>
                    <td style="font-weight:600">{{Store.formatPrice(addon.price)}}</td>
                    <td style="width:80px"><button class="so-btn so-btn-outline so-btn-sm" @click="startEditAddon(cat,addon)"><i class="fas fa-edit"></i></button> <button class="so-btn so-btn-sm" style="background:#ffebee;color:#c62828" @click="deleteAddon(cat,addon)"><i class="fas fa-trash"></i></button></td>
                  </tr>
                  <tr v-if="!cat.items||!cat.items.length"><td colspan="3" style="color:var(--muted);font-size:12px">Sin opciones</td></tr>
                </tbody>
              </table>
              <div style="padding:8px 12px"><button class="so-btn so-btn-outline so-btn-sm" @click="showAddonForm=true;addonCatId=cat.id;editAddon=null;addonForm={name:'',price:''}"><i class="fas fa-plus"></i> Agregar opcion</button></div>
            </div>
          </div>
        </template>
      </div>
      <div v-if="showCatForm" class="so-modal" @click.self="showCatForm=false">
        <div class="so-modal-content">
          <div class="so-modal-title">{{editCat?'Editar':'Nueva'}} Categoria de Addon</div>
          <div class="so-form-group"><label>Nombre *</label><input v-model="catForm.name" placeholder="Ej: Tamano, Toppings"></div>
          <div class="so-form-group"><label>Tipo</label><select v-model="catForm.type"><option value="SINGLE">Single (elige 1)</option><option value="MULTIPLE">Multiple (varias)</option></select></div>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button class="so-btn so-btn-primary" style="flex:1" @click="saveCat">Guardar</button>
            <button class="so-btn so-btn-outline" style="flex:1" @click="showCatForm=false">Cancelar</button>
          </div>
        </div>
      </div>
      <div v-if="showAddonForm" class="so-modal" @click.self="showAddonForm=false">
        <div class="so-modal-content">
          <div class="so-modal-title">{{editAddon?'Editar':'Nueva'}} Opcion</div>
          <div class="so-form-group"><label>Nombre *</label><input v-model="addonForm.name" placeholder="Ej: Grande, Queso extra"></div>
          <div class="so-form-group"><label>Precio</label><input v-model="addonForm.price" type="number" step="0.01" placeholder="0.00"></div>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button class="so-btn so-btn-primary" style="flex:1" @click="saveAddon">Guardar</button>
            <button class="so-btn so-btn-outline" style="flex:1" @click="showAddonForm=false">Cancelar</button>
          </div>
        </div>
      </div>
    </div>`,
  setup() { return { Store }; },
  data() { return { addonCats: [], loading: true, showCatForm: false, editCat: null, catForm: { name: '', type: 'SINGLE' }, showAddonForm: false, editAddon: null, addonCatId: null, addonForm: { name: '', price: '' } }; },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } this.load(); },
  methods: {
    async load() {
      this.loading = true;
      try {
        const token = localStorage.getItem('storeOwnerToken');
        const cats = await API.post('/store-owner/get-addons', { token });
        const list = Array.isArray(cats) ? cats : [];
        for (let cat of list) { const items = await API.post('/store-owner/get-addon-items', { token, addon_category_id: cat.id }); cat.items = Array.isArray(items) ? items : []; }
        this.addonCats = list;
      } catch(e) { console.error(e); }
      this.loading = false;
    },
    startEditCat(cat) { this.editCat = cat; this.catForm = { name: cat.name, type: cat.type || 'SINGLE' }; this.showCatForm = true; },
    async saveCat() {
      if (!this.catForm.name) return;
      try {
        const token = localStorage.getItem('storeOwnerToken');
        if (this.editCat) { await API.post('/store-owner/update-addon', { token, addon_id: this.editCat.id, name: this.catForm.name, type: this.catForm.type }); }
        else { await API.post('/store-owner/create-addon', { token, name: this.catForm.name, type: this.catForm.type }); }
        this.showCatForm = false; await this.load();
      } catch(e) { console.error(e); }
    },
    async deleteCat(cat) {
      if (!confirm('Eliminar ' + cat.name + '?')) return;
      try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/delete-addon', { token, addon_id: cat.id }); this.addonCats = this.addonCats.filter(c => c.id !== cat.id); } catch(e) { console.error(e); }
    },
    startEditAddon(cat, addon) { this.editAddon = addon; this.addonCatId = cat.id; this.addonForm = { name: addon.name, price: addon.price }; this.showAddonForm = true; },
    async saveAddon() {
      if (!this.addonForm.name) return;
      try {
        const token = localStorage.getItem('storeOwnerToken');
        if (this.editAddon) { await API.post('/store-owner/update-addon-item', { token, addon_id: this.editAddon.id, name: this.addonForm.name, price: this.addonForm.price || 0 }); }
        else { await API.post('/store-owner/create-addon-item', { token, addon_category_id: this.addonCatId, name: this.addonForm.name, price: this.addonForm.price || 0 }); }
        this.showAddonForm = false; await this.load();
      } catch(e) { console.error(e); }
    },
    async deleteAddon(cat, addon) {
      if (!confirm('Eliminar ' + addon.name + '?')) return;
      try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/delete-addon-item', { token, addon_id: addon.id }); cat.items = cat.items.filter(a => a.id !== addon.id); } catch(e) { console.error(e); }
    }
  }
};

const StoreOwnerSettingsPage = {
  mixins: [StoreOwnerSession],
  setup() { return { Store }; },
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings" class="active"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar"><span class="so-topbar-title">Settings</span></div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/settings" class="active"><i class="fas fa-cog"></i><span>Settings</span></router-link>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div class="so-card">
            <div class="so-card-header">Informacion de la Tienda</div>
            <div class="so-card-body">
              <div class="so-form-group"><label>Nombre *</label><input v-model="form.name" placeholder="Nombre de la tienda"></div>
              <div class="so-form-group"><label>Descripcion</label><textarea v-model="form.description" rows="2" style="width:100%;padding:8px;border:1px solid #e0e0e0;border-radius:6px;resize:vertical"></textarea></div>
              <div class="so-form-group"><label>Direccion</label><input v-model="form.address" placeholder="Direccion completa"></div>
              <div class="so-form-group"><label>Rubro</label>
                <select v-model="form.business_type_id" style="width:100%;padding:8px;border:1px solid #e0e0e0;border-radius:6px">
                  <option value="">Restaurante (por defecto)</option>
                  <option v-for="t in businessTypes" :key="t.id" :value="t.id">{{t.name}}</option>
                </select>
              </div>
              <div class="so-form-row">
                <div class="so-form-group"><label>Latitud</label><input v-model="form.latitude" type="number" step="any"></div>
                <div class="so-form-group"><label>Longitud</label><input v-model="form.longitude" type="number" step="any"></div>
              </div>
              <div class="so-form-row">
                <div class="so-form-group"><label>Tiempo de entrega</label><input v-model="form.delivery_time" placeholder="Ej: 30-45 min"></div>
                <div class="so-form-group"><label>Tiempo de preparacion (min, 0-180)</label><input v-model.number="form.prep_minutes" type="number" min="0" max="180" step="1"></div>
                <div class="so-form-group"><label>Rango de precios</label><input v-model="form.price_range" placeholder="Ej: $$"></div>
              </div>
              <div class="so-form-group"><label>Imagen</label><input type="file" accept="image/*" @change="onFile" style="font-size:13px"></div>
              <div v-if="store.image" style="margin-top:8px"><img :src="Store.imageUrl(store.image)" style="width:80px;height:80px;border-radius:8px;object-fit:cover"></div>
            </div>
          </div>
          <div class="so-card">
            <div class="so-card-header">Cargos y Delivery</div>
            <div class="so-card-body">
              <div class="so-form-row">
                <div class="so-form-group"><label>Cargo del comercio</label><input v-model="form.restaurant_charges" type="number" step="0.01"></div>
                <div class="so-form-group"><label>Cargo de delivery</label><input v-model="form.delivery_charges" type="number" step="0.01"></div>
              </div>
              <div class="so-form-group"><label>Tipo de cargo delivery</label><select v-model="form.delivery_charge_type" style="width:100%;padding:8px;border:1px solid #e0e0e0;border-radius:6px"><option value="FIXED">Fijo</option><option value="DYNAMIC">Dinamico (por distancia)</option></select></div>
              <div v-if="form.delivery_charge_type==='DYNAMIC'" style="margin-top:8px">
                <div class="so-form-row">
                  <div class="so-form-group"><label>Cargo base</label><input v-model="form.base_delivery_charge" type="number" step="0.01"></div>
                  <div class="so-form-group"><label>Distancia base (km)</label><input v-model="form.base_delivery_distance" type="number" step="0.1"></div>
                </div>
                <div class="so-form-row">
                  <div class="so-form-group"><label>Cargo extra</label><input v-model="form.extra_delivery_charge" type="number" step="0.01"></div>
                  <div class="so-form-group"><label>Distancia extra (km)</label><input v-model="form.extra_delivery_distance" type="number" step="0.1"></div>
                </div>
              </div>
              <div class="so-form-row">
                <div class="so-form-group"><label>Radio de delivery (km)</label><input v-model="form.delivery_radius" type="number" step="0.1"></div>
                <div class="so-form-group"><label>Pedido minimo</label><input v-model="form.min_order_price" type="number" step="0.01"></div>
              </div>
              <div class="so-form-group"><label>Subtotal para delivery gratis (0 = desactivado)</label><input v-model="form.free_delivery_subtotal" type="number" step="0.01"></div>
              <div class="so-form-group"><label>Tipo de entrega</label><select v-model="form.delivery_type" style="width:100%;padding:8px;border:1px solid #e0e0e0;border-radius:6px"><option value="1">Delivery</option><option value="2">Self Pickup</option><option value="3">Ambos</option></select></div>
            </div>
          </div>
          <div class="so-card">
            <div class="so-card-header">Opciones</div>
            <div class="so-card-body" style="display:flex;flex-direction:column;gap:12px">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:14px"><input type="checkbox" v-model="form.auto_acceptable"> Aceptar pedidos automaticamente</label>
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:14px"><input type="checkbox" v-model="form.is_schedulable"> Permitir pedidos programados</label>
            </div>
          </div>
          <div class="so-card">
            <div class="so-card-header">Horario de atención</div>
            <div class="so-card-body" style="display:flex;flex-direction:column;gap:8px">
              <div style="font-size:12px;color:#757575">Hora de Lima. Los pedidos programados se ofrecen en rangos de 1 hora dentro de este horario. Cierre 00:00 = medianoche.</div>
              <div v-for="h in hours" :key="h.day" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px">
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;width:110px"><input type="checkbox" v-model="h.enabled"> {{h.label}}</label>
                <input type="time" v-model="h.open" :disabled="!h.enabled" style="padding:6px;border:1px solid #e0e0e0;border-radius:6px">
                <span>a</span>
                <input type="time" v-model="h.close" :disabled="!h.enabled" style="padding:6px;border:1px solid #e0e0e0;border-radius:6px">
              </div>
            </div>
          </div>
          <div style="padding:16px 0 20px">
            <button class="so-btn so-btn-primary" style="width:100%;justify-content:center;padding:14px" @click="save" :disabled="saving"><i class="fas fa-save"></i> {{saving?'Guardando...':'Guardar Cambios'}}</button>
          </div>
          <div v-if="successMsg" style="background:#e8f5e9;color:#2e7d32;padding:10px;border-radius:8px;font-size:13px;text-align:center;margin-bottom:16px">{{successMsg}}</div>
          <div v-if="errorMsg" style="background:#ffebee;color:#c62828;padding:10px;border-radius:8px;font-size:13px;text-align:center;margin-bottom:16px">{{errorMsg}}</div>
        </template>
      </div>
    </div>`,
  data() { return { store: {}, form: {}, hours: [], businessTypes: [], loading: true, saving: false, imageFile: null, successMsg: '', errorMsg: '' }; },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } this.load(); },
  methods: {
    async load() {
      try {
        const token = localStorage.getItem('storeOwnerToken');
        const res = await API.post('/store-owner/get-store-page', { token });
        if (res.success && res.restaurant) {
          this.store = res.restaurant;
          this.businessTypes = Array.isArray(res.business_types) ? res.business_types : [];
          this.form = {
            business_type_id: res.restaurant.business_type_id || '',
            name: res.restaurant.name || '', description: res.restaurant.description || '', address: res.restaurant.address || '',
            latitude: res.restaurant.latitude || '', longitude: res.restaurant.longitude || '',
            delivery_time: res.restaurant.delivery_time || '', price_range: res.restaurant.price_range || '',
            restaurant_charges: res.restaurant.restaurant_charges || 0, delivery_charges: res.restaurant.delivery_charges || 0,
            delivery_charge_type: res.restaurant.delivery_charge_type || 'FIXED',
            base_delivery_charge: res.restaurant.base_delivery_charge || 0, base_delivery_distance: res.restaurant.base_delivery_distance || 0,
            extra_delivery_charge: res.restaurant.extra_delivery_charge || 0, extra_delivery_distance: res.restaurant.extra_delivery_distance || 0,
            delivery_radius: res.restaurant.delivery_radius || 0, min_order_price: res.restaurant.min_order_price || 0,
            free_delivery_subtotal: res.restaurant.free_delivery_subtotal || 0, delivery_type: res.restaurant.delivery_type || 1,
            auto_acceptable: !!res.restaurant.auto_acceptable, is_schedulable: !!res.restaurant.is_schedulable,
            prep_minutes: res.restaurant.prep_minutes === null || res.restaurant.prep_minutes === undefined ? 20 : res.restaurant.prep_minutes
          };
          let sched = {};
          try { sched = JSON.parse(res.restaurant.schedule_data || '{}') || {}; } catch(e) {}
          this.hours = [['monday','Lunes'],['tuesday','Martes'],['wednesday','Miércoles'],['thursday','Jueves'],['friday','Viernes'],['saturday','Sábado'],['sunday','Domingo']].map(([day, label]) => {
            const r = Array.isArray(sched[day]) && sched[day][0];
            return { day, label, enabled: !!r, open: (r && r.open) || '09:00', close: (r && r.close) || '22:00' };
          });
        }
      } catch(e) { console.error(e); }
      this.loading = false;
    },
    onFile(e) { this.imageFile = e.target.files[0] || null; },
    async save() {
      this.saving = true; this.successMsg = ''; this.errorMsg = '';
      try {
        const token = localStorage.getItem('storeOwnerToken');
        const fd = new FormData();
        fd.append('token', token);
        Object.keys(this.form).forEach(k => { fd.append(k, this.form[k]); });
        if (this.hours.length) fd.append('schedule_data', JSON.stringify(Object.fromEntries(this.hours.filter(h => h.enabled).map(h => [h.day, [{ open: h.open, close: h.close }]]))));
        if (this.imageFile) fd.append('image', this.imageFile);
        const res = await fetch(`${API.publicApiBase()}/store-owner/update-store`, { method: 'POST', headers: { 'Authorization': 'Bearer ' + token }, body: fd }).then(r => r.json());
        if (res.success) this.successMsg = 'Cambios guardados!';
        else if (res.message) this.errorMsg = res.message;
      } catch(e) { console.error(e); }
      this.saving = false;
    }
  }
};

const StoreOwnerCouponsPage = {
  mixins: [StoreOwnerSession],
  template: `
    <div class="so-layout">
      <nav class="so-sidebar">
        <div class="so-sidebar-brand"><i class="fas fa-store"></i> Mi Tienda</div>
        <router-link to="/store-owner/dashboard"><i class="fas fa-tachometer-alt"></i> Dashboard</router-link>
        <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i> Pedidos</router-link>
        <router-link to="/store-owner/menu"><i class="fas fa-box"></i> Productos</router-link>
        <router-link to="/store-owner/categories"><i class="fas fa-list"></i> Categorias</router-link>
        <router-link to="/store-owner/addons"><i class="fas fa-puzzle-piece"></i> Addons</router-link>
        <router-link to="/store-owner/coupons" class="active"><i class="fas fa-ticket-alt"></i> Cupones</router-link>
        <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i> Ganancias</router-link>
        <router-link to="/store-owner/reviews"><i class="fas fa-star"></i> Valoraciones</router-link>
        <router-link to="/store-owner/history"><i class="fas fa-history"></i> Historial</router-link>
        <router-link to="/store-owner/settings"><i class="fas fa-cog"></i> Settings</router-link>
        <a @click="logout" style="cursor:pointer"><i class="fas fa-sign-out-alt"></i> Salir</a>
        <a @click="Store.toggleTheme()" style="cursor:pointer"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i> {{Store.theme==='dark'?'Modo Claro':'Modo Oscuro'}}</a>
      </nav>
      <div class="so-main">
        <div class="so-topbar">
          <span class="so-topbar-title">Cupones</span>
          <button class="so-btn so-btn-primary so-btn-sm" @click="openNew"><i class="fas fa-plus"></i> Nuevo</button>
        </div>
        <div class="so-bottom-nav">
          <router-link to="/store-owner/dashboard"><i class="fas fa-home"></i><span>Inicio</span></router-link>
          <router-link to="/store-owner/orders"><i class="fas fa-receipt"></i><span>Pedidos</span></router-link>
          <router-link to="/store-owner/menu"><i class="fas fa-box"></i><span>Productos</span></router-link>
          <router-link to="/store-owner/earnings"><i class="fas fa-chart-line"></i><span>Ganancias</span></router-link>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div v-if="!coupons.length" style="text-align:center;padding:40px;color:var(--muted)"><i class="fas fa-ticket-alt" style="font-size:36px;margin-bottom:12px;display:block"></i><p>Sin cupones</p></div>
          <div class="so-card" v-for="c in coupons" :key="c.id">
            <div class="so-card-body" style="display:flex;justify-content:space-between;align-items:center">
              <div>
                <strong style="font-size:14px">{{c.code}}</strong>
                <div style="font-size:12px;color:var(--muted);margin-top:2px">{{c.discount_type==='PERCENTAGE' ? parseFloat(c.discount)+'%' : Store.formatPrice(c.discount)}} off</div>
                <div style="font-size:11px;color:var(--muted)">Usado: {{c.used_count || 0}} veces</div>
              </div>
              <div style="display:flex;gap:4px">
                <button class="so-btn so-btn-outline so-btn-sm" @click="startEdit(c)"><i class="fas fa-edit"></i></button>
                <button class="so-btn so-btn-sm" style="background:#ffebee;color:#c62828" @click="deleteCoupon(c)"><i class="fas fa-trash"></i></button>
              </div>
            </div>
          </div>
        </template>
      </div>
      <div v-if="showForm" class="so-modal" @click.self="showForm=false">
        <div class="so-modal-content" style="max-height:90vh;overflow-y:auto">
          <div class="so-modal-title">{{editCoupon ? 'Editar' : 'Nuevo'}} Cupon</div>
          <div class="so-form-group"><label>Nombre</label><input v-model="form.name" placeholder="Ej: Descuento verano"></div>
          <div class="so-form-group"><label>Codigo *</label><input v-model="form.code" placeholder="Ej: VERANO20" style="text-transform:uppercase"></div>
          <div class="so-form-group"><label>Tipo de descuento</label><select v-model="form.discount_type" style="width:100%;padding:8px;border:1px solid #e0e0e0;border-radius:6px"><option value="FIXED">Monto fijo</option><option value="PERCENTAGE">Porcentaje</option></select></div>
          <div class="so-form-group"><label>Descuento *</label><input v-model="form.discount" type="number" step="0.01" placeholder="0"></div>
          <div class="so-form-row">
            <div class="so-form-group"><label>Descuento maximo</label><input v-model="form.max_discount" type="number" step="0.01" placeholder="0"></div>
            <div class="so-form-group"><label>Pedido minimo</label><input v-model="form.min_sub_total" type="number" step="0.01" placeholder="0"></div>
          </div>
          <div class="so-form-row">
            <div class="so-form-group"><label>Usos maximos</label><input v-model="form.max_count" type="number" placeholder="0 = ilimitado"></div>
            <div class="so-form-group"><label>Max por usuario</label><input v-model="form.max_count_per_user" type="number" placeholder="0 = ilimitado"></div>
          </div>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button class="so-btn so-btn-primary" style="flex:1" @click="save" :disabled="saving">{{saving?'Guardando...':'Guardar'}}</button>
            <button class="so-btn so-btn-outline" style="flex:1" @click="showForm=false">Cancelar</button>
          </div>
        </div>
      </div>
    </div>`,
  setup() { return { Store }; },
  data() { return { coupons: [], loading: true, showForm: false, editCoupon: null, saving: false, form: { name: '', code: '', discount_type: 'FIXED', discount: '', max_discount: '', min_sub_total: '', max_count: '', max_count_per_user: '' } }; },
  mounted() { if (!localStorage.getItem('storeOwnerToken')) { this.$router.push('/store-owner'); return; } this.load(); },
  methods: {
    async load() { this.loading = true; try { const token = localStorage.getItem('storeOwnerToken'); const res = await API.post('/store-owner/get-coupons', { token }); this.coupons = Array.isArray(res) ? res : []; } catch(e) {} this.loading = false; },
    openNew() { this.editCoupon = null; this.form = { name: '', code: '', discount_type: 'FIXED', discount: '', max_discount: '', min_sub_total: '', max_count: '', max_count_per_user: '' }; this.showForm = true; },
    startEdit(c) { this.editCoupon = c; this.form = { name: c.name || '', code: c.code, discount_type: c.discount_type || 'FIXED', discount: c.discount, max_discount: c.max_discount || '', min_sub_total: c.min_sub_total || '', max_count: c.max_count || '', max_count_per_user: c.max_count_per_user || '' }; this.showForm = true; },
    async save() {
      if (!this.form.code || !this.form.discount) return;
      this.saving = true;
      try {
        const token = localStorage.getItem('storeOwnerToken');
        if (this.editCoupon) { await API.post('/store-owner/update-coupon', { token, coupon_id: this.editCoupon.id, ...this.form }); }
        else { await API.post('/store-owner/create-coupon', { token, ...this.form }); }
        this.showForm = false; await this.load();
      } catch(e) { console.error(e); }
      this.saving = false;
    },
    async deleteCoupon(c) { if (!confirm('Eliminar cupon ' + c.code + '?')) return; try { const token = localStorage.getItem('storeOwnerToken'); await API.post('/store-owner/delete-coupon', { token, coupon_id: c.id }); this.coupons = this.coupons.filter(x => x.id !== c.id); } catch(e) {} }
  }
};
