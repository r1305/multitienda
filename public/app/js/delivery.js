// ==================== DELIVERY APP PAGES ====================

const DeliveryLoginPage = {
  setup() { return { Store }; },
  template: `
    <div class="page dl-page">
      <div class="dl-login-theme">
        <button class="icon-btn" :aria-label="Store.theme==='dark' ? 'Usar modo claro' : 'Usar modo oscuro'" @click="Store.toggleTheme()"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i></button>
      </div>
      <div class="dl-login-brand">
        <h2>{{Store.settings.storeName || 'Multitienda'}}</h2>
        <p>Inicia sesión como repartidor</p>
      </div>
      <div class="pad-x">
        <div v-if="error" role="alert" class="notice notice-danger">{{error}}</div>
        <div v-if="success" role="status" class="notice notice-ok">{{success}}</div>
        <form v-if="!showRegister" @submit.prevent="doLogin">
          <div class="field"><input v-model="phone" type="tel" placeholder="Teléfono" aria-label="Teléfono" autocomplete="tel" required class="input"></div>
          <div class="field"><input v-model="password" type="password" placeholder="Contraseña" aria-label="Contraseña" autocomplete="current-password" required class="input"></div>
          <button type="submit" class="btn-primary" :disabled="loading">{{loading ? 'Cargando…' : 'Iniciar sesión'}}</button>
        </form>
        <form v-else @submit.prevent="doRegister">
          <div class="field"><input v-model="regName" type="text" placeholder="Nombre completo" aria-label="Nombre completo" autocomplete="name" required class="input"></div>
          <div class="field"><input v-model="regEmail" type="email" placeholder="Email" aria-label="Email" autocomplete="email" required class="input"></div>
          <div class="field"><input v-model="regPhone" type="tel" placeholder="Teléfono" aria-label="Teléfono" autocomplete="tel" required class="input"></div>
          <div class="field"><input v-model="regPassword" type="password" placeholder="Contraseña" aria-label="Contraseña" autocomplete="new-password" required class="input"></div>
          <div class="field"><input v-model="regVehicle" type="text" placeholder="Número de vehículo (moto/bici)" aria-label="Número de vehículo" class="input"></div>
          <button type="submit" class="btn-primary" :disabled="loading">{{loading ? 'Enviando' : 'Solicitar registro'}}</button>
        </form>
        <div class="form-foot">
          <button v-if="!showRegister" class="btn-link" @click="showRegister=true;error='';success=''">¿Quieres ser repartidor? Regístrate</button>
          <button v-else class="btn-link" @click="showRegister=false;error='';success=''">Ya tengo cuenta, iniciar sesión</button>
        </div>
        <div class="form-foot"><router-link to="/" class="btn-link"><i class="fas fa-arrow-left"></i> Volver a la app</router-link></div>
      </div>
    </div>`,
  data() { return { phone: '', password: '', error: '', success: '', loading: false, showRegister: false, regName: '', regEmail: '', regPhone: '', regPassword: '', regVehicle: '' }; },
  mounted() {
    if (this.deliveryUser) this.$router.push('/delivery/orders');
    else if (window.PushNotifications) PushNotifications.logoutWhenReady();
  },
  computed: { deliveryUser() { return JSON.parse(localStorage.getItem('deliveryUser') || 'null'); } },
  methods: {
    async doLogin() {
      this.error = ''; this.loading = true;
      try {
        const res = await API.post('/delivery/login', { phone: this.phone, password: this.password });
        if (res.success) {
          localStorage.setItem('deliveryUser', JSON.stringify(res.data));
          localStorage.setItem('deliveryToken', res.data.auth_token);
          if (
            window.PushNotifications &&
            PushNotifications.getBrowserPermission() === 'granted'
          ) {
            PushNotifications.registerDelivery(res.data.id);
          }
          this.$router.push('/delivery/orders');
        } else this.error = res.data === 'DONOTMATCH' ? 'Credenciales incorrectas' : (res.message || 'Error al iniciar sesión');
      } catch(e) { this.error = 'Error de conexión'; }
      this.loading = false;
    },
    async doRegister() {
      this.error = ''; this.success = ''; this.loading = true;
      try {
        const res = await API.post('/delivery/register', { name: this.regName, email: this.regEmail, phone: this.regPhone, password: this.regPassword, vehicle_number: this.regVehicle });
        if (res.success) { this.success = 'Solicitud enviada. El administrador revisará tu registro y te notificará cuando seas aprobado.'; this.showRegister = false; }
        else this.error = res.message || 'Error al registrar';
      } catch(e) { this.error = 'Error de conexión'; }
      this.loading = false;
    }
  }
};

const DeliveryOrdersPage = {
  template: `
    <div class="page dl-page">
      <div class="header">
        <span class="header-title">Mis pedidos</span>
        <button class="icon-btn" :aria-label="Store.theme==='dark' ? 'Usar modo claro' : 'Usar modo oscuro'" @click="Store.toggleTheme()"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i></button>
        <button class="icon-btn" aria-label="Actualizar pedidos" @click="refresh"><i class="fas fa-sync-alt"></i></button>
      </div>
      <div class="dl-head">
        <div class="li-title">{{user.name}}</div>
        <div class="dl-head-actions">
          <router-link to="/delivery/earnings" class="btn-link"><i class="fas fa-chart-line"></i> Ganancias</router-link>
          <button class="btn-link dl-logout" @click="logout"><i class="fas fa-sign-out-alt"></i> Salir</button>
        </div>
      </div>
      <div class="dl-tabs">
        <button v-for="tab in tabs" :key="tab.id" class="chip" :class="{active: activeTab===tab.id}" @click="activeTab=tab.id">{{tab.label}} <span v-if="tabCount(tab.id)" class="num">({{tabCount(tab.id)}})</span></button>
      </div>
      <div v-if="showPushBanner" class="notice notice-info dl-banner center">
        <p v-if="pushState === 'denied'">Las notificaciones están bloqueadas. Permítelas en los permisos de este sitio para recibir pedidos.</p>
        <p v-else>{{ pushError || 'Activa las notificaciones para recibir pedidos asignados al instante.' }}</p>
        <p v-if="pushSuccess" class="mt-8"><i class="fas fa-check-circle"></i> Notificaciones activadas en este dispositivo</p>
        <button v-if="pushState !== 'denied' && !pushSuccess" type="button" class="btn-primary btn-sm btn-inline" :disabled="pushLoading" @click="enablePush">{{ pushLoading ? 'Activando' : (pushState === 'granted' ? 'Sincronizar notificaciones' : 'Activar notificaciones') }}</button>
      </div>
      <div v-if="!gpsReady || gpsError" role="alert" class="notice notice-warn dl-banner center">
        <p>{{ gpsError || 'Necesitamos tu ubicación para mostrarte pedidos cercanos' }}</p>
        <button class="btn-primary btn-sm btn-inline" @click="getLocation">Activar GPS</button>
      </div>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else-if="gpsReady">
        <div v-if="!filteredOrders.length" class="empty-state"><div class="empty-title">{{emptyMsg}}</div><button v-if="activeTab==='available'" class="btn-primary btn-inline" @click="refresh">Actualizar</button></div>
        <div class="pad-x mt-12">
          <div v-for="o in filteredOrders" :key="o.id" class="dl-card">
            <div class="dl-card-top">
              <span class="dl-card-id">#{{o.unique_order_id}}</span>
              <span class="status" :class="statusTone(o.orderstatus_id)">{{statusLabel(o.orderstatus_id)}}</span>
            </div>
            <div class="dl-card-body">
              <div class="dl-route">
                <div class="dl-stop"><div class="dl-stop-label">Recoger en</div><div class="dl-stop-name">{{o.restaurant ? o.restaurant.name : 'Comercio'}}</div></div>
                <div class="dl-stop end"><div class="dl-stop-label">Entregar en</div><div class="dl-stop-name">{{o.address || 'Sin dirección'}}</div></div>
              </div>
            </div>
            <div class="dl-money"><span class="dl-money-label">Total del pedido</span><span class="dl-money-amount">{{Store.formatPrice(o.total)}}</span></div>
            <div class="dl-card-actions">
              <button class="btn-primary" @click="$router.push('/delivery/order/'+o.id)">Ver detalle</button>
              <button v-if="activeTab==='available'" class="icon-btn" aria-label="Ignorar pedido" @click="ignoreOrder(o.id)"><i class="fas fa-times"></i></button>
            </div>
          </div>
        </div>
      </template>
    </div>`,
  setup() { return { Store }; },
  data() { return { allOrders: [], myOrders: [], loading: false, gpsReady: false, lat: null, lng: null, activeTab: 'available', tabs: [{ id: 'available', label: 'Disponibles' }, { id: 'active', label: 'Activos' }, { id: 'completed', label: 'Completados' }], pushState: 'default', pushLoading: false, settingsReady: false, gpsError: '', pushError: '', pushSuccess: false, _pushRegistered: false }; },
  computed: {
    showPushBanner() {
      if (typeof Notification === 'undefined') return false;
      if (this.pushState === 'unsupported') return false;
      if (this.pushSuccess) return false;
      if (this.settingsReady && window.PushNotifications && !PushNotifications.isConfigured()) return false;
      if (this.pushState === 'granted' && this.pushTokenSaved) return false;
      return true;
    },
    pushTokenSaved() {
      if (!this.deliveryUserId || !window.PushNotifications) return false;
      return PushNotifications.hasSavedTokenForUser(this.deliveryUserId, 'delivery');
    },
    user() { return JSON.parse(localStorage.getItem('deliveryUser') || '{}'); },
    deliveryUserId() {
      const u = this.user;
      return u.id || u.user_id || null;
    },
    filteredOrders() {
      if (this.activeTab === 'available') return this.allOrders;
      if (this.activeTab === 'active') return this.myOrders.filter(o => [3, 4].includes(o.orderstatus_id));
      return this.myOrders.filter(o => [5, 6].includes(o.orderstatus_id));
    },
    emptyMsg() { return { available: 'No hay pedidos disponibles en tu zona', active: 'No tienes pedidos activos', completed: 'Sin entregas completadas' }[this.activeTab]; }
  },
  mounted() {
    if (!localStorage.getItem('deliveryToken')) { this.$router.push('/delivery'); return; }
    this.syncPushState();
    this._onPushReady = () => {
      this.settingsReady = true;
      this.syncPushState();
      this.tryRegisterPush();
    };
    window.addEventListener('app:push-ready', this._onPushReady);
    window.addEventListener('app:settings-ready', this._onPushReady);
    if (Store.settings && Object.keys(Store.settings).length) this.settingsReady = true;
    this.tryRegisterPush();
    this._onPushForeground = (ev) => {
      const data = ev.detail?.data || {};
      if (data.type === 'delivery_assigned' || data.type === 'delivery_order' || data.type === 'delivery_order_ready') this.refresh();
    };
    window.addEventListener('app:push-foreground', this._onPushForeground);
    this.getLocation();
    this.interval = setInterval(() => { if (this.gpsReady) this.refresh(); }, 45000);
  },
  beforeUnmount() {
    if (this._stopRealtime) this._stopRealtime();
    if (this.interval) clearInterval(this.interval);
    if (this._onPushReady) {
      window.removeEventListener('app:push-ready', this._onPushReady);
      window.removeEventListener('app:settings-ready', this._onPushReady);
    }
    if (this._onPushForeground) window.removeEventListener('app:push-foreground', this._onPushForeground);
  },
  methods: {
    syncPushState() {
      if (!PushNotifications) return;
      this.pushState = PushNotifications.getBrowserPermission();
      if (Store.settings && Object.keys(Store.settings).length) this.settingsReady = true;
    },
    async tryRegisterPush() {
      if (this._pushRegistering) return;
      if (this.pushState !== 'granted' || !this.deliveryUserId || !PushNotifications?.isReady()) return;
      if (PushNotifications.hasSavedTokenForUser(this.deliveryUserId, 'delivery')) {
        this.pushSuccess = true;
        this._pushRegistered = true;
      }
      this._pushRegistering = true;
      try {
        const ok = await PushNotifications.registerDelivery(this.deliveryUserId);
        if (ok) {
          this.pushSuccess = true;
          this.pushError = '';
          this._pushRegistered = true;
        } else if (!PushNotifications.isVapidConfigured()) {
          this.pushSuccess = false;
          this.pushError = 'Las notificaciones aún no están listas en el servidor. Avisa a la tienda para que las active.';
        } else {
          this.pushSuccess = false;
          this.pushError = 'Permiso concedido pero el token no se guardó. Pulsa «Sincronizar notificaciones».';
        }
      } catch (e) {
        this.pushSuccess = false;
        this.pushError = 'No se pudo registrar este dispositivo. Pulsa «Sincronizar notificaciones».';
      } finally {
        this._pushRegistering = false;
      }
    },
    async enablePush() {
      if (!PushNotifications) {
        this.pushError = 'El módulo de notificaciones no cargó. Recarga la página.';
        return;
      }
      if (!this.deliveryUserId) {
        this.pushError = 'Sesión no válida. Vuelve a iniciar sesión.';
        return;
      }
      this.pushLoading = true;
      this.pushError = '';
      this.pushSuccess = false;
      try {
        const result = await PushNotifications.enableDeliveryPush(this.deliveryUserId);
        this.syncPushState();
        if (result.ok) {
          this.pushSuccess = true;
          this.pushError = '';
          this._pushRegistered = true;
        } else if (result.reason === 'denied') {
          this.pushError = 'Permiso bloqueado. Abre los permisos de este sitio en tu navegador, elige Notificaciones y pulsa Permitir.';
        } else if (result.reason === 'dismissed') {
          this.pushError = 'Debes aceptar el permiso cuando el navegador lo solicite.';
        } else if (result.reason === 'not_configured') {
          this.pushError = 'Las notificaciones aún no están activas en el servidor. Avisa a la tienda.';
        } else if (result.reason === 'vapid_missing') {
          this.pushError = 'Las notificaciones aún no están listas en el servidor. Avisa a la tienda para que las active.';
        } else if (result.reason === 'token_save_failed') {
          this.pushError = 'No se pudo registrar este dispositivo. Cierra sesión, vuelve a entrar y pulsa de nuevo.';
        } else if (result.reason === 'init_failed') {
          this.pushError = 'No se pudo iniciar el servicio de notificaciones. Recarga la página e inténtalo de nuevo.';
        } else {
          this.pushError = 'No se pudo completar la activación. Inténtalo de nuevo.';
        }
      } catch (e) {
        this.pushError = 'Error al activar notificaciones.';
        console.warn('enablePush', e);
      }
      this.pushLoading = false;
    },
    async getLocation() { this.gpsError = ''; try { const c = await window.obtenerPosicion(); this.lat = c.latitude; this.lng = c.longitude; } catch (e) { console.error('GPS', e); const m = String((e && e.message) || e || ''); this.gpsError = m === 'PLUGIN_GEOLOCATION_NO_DISPONIBLE' ? 'La función de ubicación no está disponible en esta versión de la app.' : `No se pudo obtener la ubicación (${e?.message || e})`; } this.gpsReady = true; this.refresh(); },
    async refresh() {
      this.loading = !this.allOrders.length && !this.myOrders.length;
      try {
        const token = localStorage.getItem('deliveryToken');
        const res = await API.post('/delivery/get-delivery-orders', { token, latitude: this.lat, longitude: this.lng });
        this.allOrders = Array.isArray(res) ? res : [];
        const res2 = await API.post('/delivery/get-completed-orders', { token });
        const activeRes = await API.post('/delivery/get-active-orders', { token });
        this.myOrders = [...(Array.isArray(activeRes) ? activeRes : []), ...(Array.isArray(res2) ? res2 : [])];
      } catch(e) {}
      this.syncRealtime();
      this.loading = false;
    },
    syncRealtime() {
      if (!window.OrderRealtime) return;
      const ids = [...this.allOrders, ...this.myOrders.filter(o => [3, 4].includes(o.orderstatus_id))].map(o => o.unique_order_id).filter(Boolean).sort();
      const key = ids.join(',');
      if (key === this._rtKey) return;
      this._rtKey = key;
      if (this._stopRealtime) this._stopRealtime();
      this._stopRealtime = OrderRealtime.watch(ids, () => this.refresh());
    },
    async ignoreOrder(orderId) { try { const token = localStorage.getItem('deliveryToken'); await API.post('/delivery/ignore-order', { token, order_id: orderId }); this.allOrders = this.allOrders.filter(o => o.id !== orderId); } catch(e) {} },
    tabCount(tab) { if (tab === 'available') return this.allOrders.length; if (tab === 'active') return this.myOrders.filter(o => [3,4].includes(o.orderstatus_id)).length; return this.myOrders.filter(o => [5,6].includes(o.orderstatus_id)).length; },
    statusLabel(id) { return {2:'Disponible',12:'Disponible',13:'Listo para recojo',3:'Aceptado',4:'En camino',5:'Entregado',6:'Cancelado'}[id] || ''; },
    statusTone(id) { return OrderStatus.tone(id); },
    logout() {
      localStorage.removeItem('deliveryUser');
      localStorage.removeItem('deliveryToken');
      if (window.PushNotifications) PushNotifications.logout();
      this.$router.push('/delivery');
    }
  }
};

const DeliveryOrderDetailPage = {
  template: `
    <div class="page dl-page">
      <app-header :title="'Pedido #'+(order ? order.unique_order_id : '')" :back="true"></app-header>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else-if="order">
        <div class="pad"><span class="status lg" :class="statusTone">{{statusText}}</span></div>
        <div class="pad-x">
          <div class="info-box">
            <div class="dl-route">
              <div class="dl-stop">
                <div class="dl-stop-label">Comercio</div>
                <div class="dl-stop-name">{{order.restaurant ? order.restaurant.name : '-'}}</div>
                <div v-if="order.restaurant && order.restaurant.address" class="dl-stop-addr">{{order.restaurant.address}}</div>
                <div v-if="order.restaurant" class="dl-nav">
                  <a :href="'https://www.google.com/maps/dir/?api=1&destination='+order.restaurant.latitude+','+order.restaurant.longitude" target="_blank" rel="noopener"><i class="fas fa-map-marked-alt"></i> Maps</a>
                  <a :href="'https://waze.com/ul?ll='+order.restaurant.latitude+','+order.restaurant.longitude+'&navigate=yes'" target="_blank" rel="noopener"><i class="fas fa-location-arrow"></i> Waze</a>
                </div>
              </div>
              <div class="dl-stop end">
                <div class="dl-stop-label">Cliente</div>
                <div class="dl-stop-name">{{order.address || 'Sin dirección'}}</div>
                <div v-if="customerCoords" class="dl-nav">
                  <a :href="'https://www.google.com/maps/dir/?api=1&destination='+customerCoords.lat+','+customerCoords.lng" target="_blank" rel="noopener"><i class="fas fa-map-marked-alt"></i> Maps</a>
                  <a :href="'https://waze.com/ul?ll='+customerCoords.lat+','+customerCoords.lng+'&navigate=yes'" target="_blank" rel="noopener"><i class="fas fa-location-arrow"></i> Waze</a>
                </div>
              </div>
            </div>
          </div>
          <div class="bill mx-0">
            <div v-if="order.orderitems" v-for="item in order.orderitems" :key="item.id">
              <div class="bill-row"><span>{{item.quantity}}x {{item.name}}</span><span>{{Store.formatPrice(item.price * item.quantity)}}</span></div>
              <div v-if="item.order_item_addons && item.order_item_addons.length"><div v-for="a in item.order_item_addons" :key="a.id" class="bill-row sub"><span>+ {{a.addon_name}}</span><span>{{Store.formatPrice(a.addon_price)}}</span></div></div>
            </div>
            <div class="bill-row plain"><span>Subtotal</span><span>{{Store.formatPrice(order.sub_total || order.total)}}</span></div>
            <div class="bill-row"><span>Envío</span><span>{{Store.formatPrice(order.delivery_charge || 0)}}</span></div>
            <div v-if="order.restaurant_charge > 0" class="bill-row"><span>Cargo servicio</span><span>{{Store.formatPrice(order.restaurant_charge)}}</span></div>
            <div v-if="order.coupon_amount > 0" class="bill-row"><span>Cupón</span><span class="neg">-{{Store.formatPrice(order.coupon_amount)}}</span></div>
            <div v-if="order.tip_amount > 0" class="bill-row"><span>Propina (100% para ti)</span><span>{{Store.formatPrice(order.tip_amount)}}</span></div>
            <div class="bill-row total"><span>Total</span><span>{{Store.formatPrice(order.total)}}</span></div>
            <div class="bill-row mt-12 mb-0"><span>Pago</span><span>{{order.payment_mode || 'COD'}}</span></div>
          </div>
          <div v-if="cashToCollect > 0" class="dl-cash">
            <div class="dl-cash-label">A cobrar en efectivo</div>
            <div class="dl-cash-amount">{{Store.formatPrice(cashToCollect)}}</div>
            <div class="dl-cash-note">Este efectivo se entrega a la plataforma en el cierre de caja</div>
          </div>
          <div v-if="order.order_comment" class="dl-comment"><i class="fas fa-comment"></i><span>{{order.order_comment}}</span></div>
        </div>
        <div class="dl-actions">
          <button v-if="[2, 12, 13].includes(order.orderstatus_id)" class="btn-primary" @click="acceptOrder" :disabled="actionLoading">{{actionLoading ? 'Procesando' : 'Aceptar pedido'}}</button>
          <button v-else-if="order.orderstatus_id === 3" class="btn-primary btn-ink" @click="pickupOrder" :disabled="actionLoading">{{actionLoading ? 'Procesando' : 'Recogido del comercio'}}</button>
          <button v-else-if="order.orderstatus_id === 4" class="btn-primary btn-ok" @click="requestDeliver" :disabled="actionLoading">{{actionLoading ? 'Procesando' : 'Marcar como entregado'}}</button>
          <div v-else-if="order.orderstatus_id === 5" class="dl-done"><i class="fas fa-check-circle"></i><p>Pedido entregado</p></div>
        </div>
        <div v-if="successMsg" role="status" class="notice notice-ok tight center">{{successMsg}}</div>
        <div v-if="errorMsg && !pinOpen" role="alert" class="notice notice-danger tight center">{{errorMsg}}</div>
        <div v-if="pinOpen" class="modal-overlay modal-overlay-center" @click.self="pinOpen = false">
          <div class="modal-dialog" role="dialog" aria-modal="true">
            <div class="modal-title">PIN de entrega</div>
            <div class="modal-text">Pide al cliente el PIN de entrega.</div>
            <input v-model="pin" inputmode="numeric" maxlength="8" autocomplete="one-time-code" aria-label="PIN de entrega" @input="pin = pin.replace(/\\D/g, '')" @keyup.enter="pin && deliverOrder()" class="input dl-pin-input">
            <div v-if="errorMsg" role="alert" class="notice notice-danger mt-12 mb-0">{{errorMsg}}</div>
            <div class="btn-row mt-16">
              <button class="btn-secondary" :disabled="actionLoading" @click="pinOpen = false">Cancelar</button>
              <button class="btn-primary btn-ok" :disabled="actionLoading || !pin" @click="deliverOrder">{{actionLoading ? 'Procesando' : 'Confirmar entrega'}}</button>
            </div>
          </div>
        </div>
        <div v-if="[3,4].includes(order.orderstatus_id)" class="pad-x mb-16">
          <div class="chat-title"><i class="fas fa-comments"></i> Chat con el cliente</div>
          <div ref="chatBox" class="chat-box">
            <div v-if="!messages.length" class="chat-empty">Aún no hay mensajes</div>
            <div v-for="m in messages" :key="m.id" class="chat-msg" :class="{mine: m.sender_id==myId}">
              <div class="chat-bubble">{{m.message}}<div class="chat-time">{{formatTime(m.created_at)}}</div></div>
            </div>
          </div>
          <div class="chat-form">
            <input v-model="chatMsg" @keyup.enter="sendMessage" placeholder="Escribe un mensaje" aria-label="Mensaje" class="input">
            <button class="icon-btn" aria-label="Enviar mensaje" @click="sendMessage"><i class="fas fa-paper-plane"></i></button>
          </div>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { order: null, loading: true, actionLoading: false, successMsg: '', gpsInterval: null, gpsWatcherId: null, gpsWatcherPending: false, gpsWatcherCancel: false, messages: [], chatMsg: '', chatInterval: null, errorMsg: '', pinOpen: false, pin: '' }; },
  computed: {
    statusText() { return {2:'Esperando repartidor',12:'Esperando repartidor',13:'Listo para recojo',3:'Asignado',4:'En camino',5:'Entregado'}[this.order?.orderstatus_id] || ''; },
    statusTone() { return OrderStatus.tone(this.order?.orderstatus_id); },
    myId() { const u = JSON.parse(localStorage.getItem('deliveryUser') || '{}'); return u.id; },
    cashToCollect() { const o = this.order; if (!o) return 0; const cash = String(o.payment_mode || '').trim().toUpperCase() === 'COD'; const p = parseFloat(o.payable) || 0; return cash && p > 0 ? p : 0; },
    customerCoords() { if (!this.order || !this.order.location) return null; try { return JSON.parse(this.order.location); } catch(e) { return null; } }
  },
  async mounted() {
    if (!localStorage.getItem('deliveryToken')) { this.$router.push('/delivery'); return; }
    await this.loadOrder();
    if (window.OrderRealtime && this.order && this.order.unique_order_id) this._stopRealtime = OrderRealtime.watch([this.order.unique_order_id], () => this.loadOrder());
    if (this.order && [3,4].includes(this.order.orderstatus_id)) { this.startGpsTracking(); this.loadMessages(); this.chatInterval = setInterval(() => this.loadMessages(), 20000); this.startChatRealtime(); }
    this._onPushForeground = (ev) => {
      const d = (ev.detail && ev.detail.data) || {};
      if (d.type === 'chat' && this.order && String(d.order_id) === String(this.order.id)) this.loadMessages();
    };
    window.addEventListener('app:push-foreground', this._onPushForeground);
  },
  beforeUnmount() { this.stopChatRealtime(); if (this._stopRealtime) this._stopRealtime(); this.stopGpsTracking(); if (this.chatInterval) clearInterval(this.chatInterval); if (this._onPushForeground) window.removeEventListener('app:push-foreground', this._onPushForeground); },
  methods: {
    async loadOrder() { try { const token = localStorage.getItem('deliveryToken'); const res = await API.post('/delivery/get-single-delivery-order', { token, order_id: this.$route.params.id }); this.order = res; } catch(e) {} this.loading = false; },
    async acceptOrder() { this.actionLoading = true; try { const token = localStorage.getItem('deliveryToken'); await API.post('/delivery/accept-to-deliver', { token, order_id: this.order.id }); this.order.orderstatus_id = 3; this.successMsg = 'Pedido aceptado'; this.startGpsTracking(); this.loadMessages(); this.chatInterval = setInterval(() => this.loadMessages(), 20000); this.startChatRealtime(); } catch(e) {} this.actionLoading = false; },
    async pickupOrder() { this.actionLoading = true; try { const token = localStorage.getItem('deliveryToken'); await API.post('/delivery/pickedup-order', { token, order_id: this.order.id }); this.order.orderstatus_id = 4; this.successMsg = 'Pedido recogido'; } catch(e) {} this.actionLoading = false; },
    requestDeliver() { this.errorMsg = ''; if (String(Store.settings.enableDeliveryPin) === 'true') { this.pin = ''; this.pinOpen = true; } else this.deliverOrder(); },
    async deliverOrder() { if (this.actionLoading) return; this.actionLoading = true; this.errorMsg = ''; try { const token = localStorage.getItem('deliveryToken'); await API.post('/delivery/deliver-order', { token, order_id: this.order.id, delivery_pin: this.pin.trim() || undefined }); this.pinOpen = false; this.order.orderstatus_id = 5; this.successMsg = 'Pedido entregado'; this.stopGpsTracking(); this.stopChatRealtime(); if (this.chatInterval) { clearInterval(this.chatInterval); this.chatInterval = null; } } catch(e) { this.errorMsg = (e && e.message) || 'No se pudo marcar como entregado'; if (/PIN/i.test(this.errorMsg)) this.pinOpen = true; else { this.pinOpen = false; await this.loadOrder(); } } this.actionLoading = false; },
    nativeBgGeo() { const C = window.Capacitor; if (!(C && C.isNativePlatform && C.isNativePlatform())) return null; return (C.Plugins && C.Plugins.BackgroundGeolocation) || (C.registerPlugin ? C.registerPlugin('BackgroundGeolocation') : null) || null; },
    startNativeWatcher() {
      const bg = this.nativeBgGeo(); if (!bg || typeof bg.addWatcher !== 'function') return false;
      this.gpsWatcherPending = true; this.gpsWatcherCancel = false;
      try {
        bg.addWatcher({ backgroundMessage: 'Compartiendo ubicación para tu entrega', backgroundTitle: 'Entrega en curso', requestPermissions: true, stale: false, distanceFilter: 20 }, (location) => { if (location) this.sendNativeGps(location); })
          .then((id) => { this.gpsWatcherPending = false; if (this.gpsWatcherCancel) { this.gpsWatcherCancel = false; try { bg.removeWatcher({ id }); } catch (e) {} } else { this.gpsWatcherId = id; } })
          .catch((e) => { this.gpsWatcherPending = false; console.warn('GPS nativo: no se pudo iniciar', e); });
      } catch (e) { this.gpsWatcherPending = false; return false; }
      return true;
    },
    stopNativeWatcher() {
      if (this.gpsWatcherId) { const bg = this.nativeBgGeo(); const id = this.gpsWatcherId; this.gpsWatcherId = null; try { if (bg) bg.removeWatcher({ id }); } catch (e) {} }
      else if (this.gpsWatcherPending) this.gpsWatcherCancel = true;
    },
    async sendNativeGps(location) {
      try {
        const token = localStorage.getItem('deliveryToken'); if (!token) return;
        const http = (window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp) || window.CapacitorHttp;
        if (!http) return;
        await API.resolveBase();
        const url = new URL(API._base + '/delivery/set-delivery-guy-gps-location', window.location.href).href;
        await http.post({ url, headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + token }, data: { token, latitude: location.latitude, longitude: location.longitude, heading: location.bearing || 0 } });
      } catch (e) { console.warn('GPS nativo: no se pudo enviar la ubicación', e); }
    },
    startGpsTracking() { if (this.gpsInterval || this.gpsWatcherId || this.gpsWatcherPending) return; if (this.startNativeWatcher()) return; this.sendGps(); this.gpsInterval = setInterval(() => this.sendGps(), 30000); },
    stopGpsTracking() { this.stopNativeWatcher(); if (this.gpsInterval) { clearInterval(this.gpsInterval); this.gpsInterval = null; } },
    async sendGps() { try { const c = await window.obtenerPosicion({ timeout: 8000 }); const token = localStorage.getItem('deliveryToken'); await API.post('/delivery/set-delivery-guy-gps-location', { token, latitude: c.latitude, longitude: c.longitude, heading: c.heading || 0 }); } catch (e) { console.error('GPS', e); } },
    startChatRealtime() { if (this._stopChatRt || !window.ChatRealtime || !this.order || !this.order.unique_order_id) return; this._stopChatRt = ChatRealtime.watch({ orderKey: this.order.unique_order_id, role: 'delivery', userId: this.myId, token: localStorage.getItem('deliveryToken'), onMessage: (m) => this.addMessage(m) }); },
    stopChatRealtime() { if (this._stopChatRt) { this._stopChatRt(); this._stopChatRt = null; } },
    addMessage(m) { if (!m || this.messages.some((x) => String(x.id) === String(m.id))) return; this.messages = [...this.messages, m].sort((a, b) => Number(a.id) - Number(b.id)); this.$nextTick(() => { if (this.$refs.chatBox) this.$refs.chatBox.scrollTop = this.$refs.chatBox.scrollHeight; }); },
    async loadMessages() { try { const token = localStorage.getItem('deliveryToken'); const res = await API.post('/conversation/chat', { token, order_id: this.order.id }); this.messages = Array.isArray(res) ? res : []; this.$nextTick(() => { if (this.$refs.chatBox) this.$refs.chatBox.scrollTop = this.$refs.chatBox.scrollHeight; }); } catch(e) {} },
    async sendMessage() { if (!this.chatMsg.trim()) return; try { const token = localStorage.getItem('deliveryToken'); await API.post('/conversation/send', { token, order_id: this.order.id, message: this.chatMsg.trim() }); this.chatMsg = ''; await this.loadMessages(); } catch(e) {} },
    formatTime(d) { if (!d) return ''; return new Date(d).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }); }
  }
};

const DeliveryHistoryPage = {
  template: `
    <div class="page dl-page">
      <app-header title="Historial de entregas" :back="true"></app-header>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else>
        <div v-if="!orders.length" class="empty-state"><div class="empty-title">Aún no tienes entregas completadas</div><p>Tus entregas terminadas aparecerán aquí.</p></div>
        <div class="pad-x">
          <div v-for="o in orders" :key="o.id" class="card">
            <div class="card-body">
              <div class="row-between">
                <span class="mono">#{{o.unique_order_id}}</span>
                <span class="num">{{Store.formatPrice(o.total)}}</span>
              </div>
              <div class="order-meta mt-8"><i class="fas fa-store"></i> {{o.restaurant ? o.restaurant.name : '-'}}</div>
              <div class="order-meta"><i class="fas fa-calendar"></i> {{formatDate(o.created_at)}}</div>
            </div>
          </div>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { orders: [], loading: false }; },
  async mounted() { if (!localStorage.getItem('deliveryToken')) { this.$router.push('/delivery'); return; } this.loading = true; try { const token = localStorage.getItem('deliveryToken'); const res = await API.post('/delivery/get-completed-orders', { token }); this.orders = Array.isArray(res) ? res : []; } catch(e) {} this.loading = false; },
  methods: { formatDate(d) { if (!d) return ''; return new Date(d).toLocaleDateString('es', { day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }); } }
};

const DeliveryEarningsPage = {
  template: `
    <div class="page dl-page">
      <app-header title="Mis ganancias" :back="true"></app-header>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else>
        <div class="dl-hero">
          <div class="dl-hero-label">Ganancias totales</div>
          <div class="dl-hero-amount">{{Store.formatPrice(totalEarnings)}}</div>
          <div class="dl-hero-note">{{totalDeliveries}} {{totalDeliveries === 1 ? 'entrega completada' : 'entregas completadas'}}</div>
        </div>
        <div class="dl-stats">
          <div class="dl-stat">
            <div class="dl-stat-value">{{Store.formatPrice(todayEarnings)}}</div>
            <div class="dl-stat-label">Hoy</div>
          </div>
          <div class="dl-stat">
            <div class="dl-stat-value">{{Store.formatPrice(weekEarnings)}}</div>
            <div class="dl-stat-label">Esta semana</div>
          </div>
        </div>
        <div v-if="rating" class="dl-block">
          <div class="dl-stat">
            <div class="dl-stat-label">Mi valoración</div>
            <div v-if="rating.reviews_count" class="dl-rating">{{rating.average}} <i class="fas fa-star"></i></div>
            <div v-else class="muted mt-4">Sin valoraciones</div>
            <div v-if="rating.reviews_count" class="dl-stat-label">{{rating.reviews_count}} {{rating.reviews_count === 1 ? 'valoración' : 'valoraciones'}}</div>
          </div>
        </div>
        <div v-if="balance" class="dl-block">
          <div class="section-title flush">Mi saldo</div>
          <div class="dl-cash left">
            <div class="dl-line"><span>Efectivo por entregar</span><strong>{{Store.formatPrice(balance.cash_pending)}}</strong></div>
            <div class="dl-line faint">{{balance.cash_pending_orders}} {{balance.cash_pending_orders === 1 ? 'pedido sin cierre de caja' : 'pedidos sin cierre de caja'}}</div>
            <div class="dl-line"><span>Efectivo entregado</span><strong>{{Store.formatPrice(balance.cash_delivered)}}</strong></div>
          </div>
          <div class="info-box">
            <div class="dl-line"><span>Ganancias acumuladas</span><strong>{{Store.formatPrice(balance.earnings_total)}}</strong></div>
            <div class="dl-line faint"><span>Incluye propinas</span><span>{{Store.formatPrice(balance.earnings_tips)}}</span></div>
            <div class="dl-line"><span>Pendiente de pago</span><strong>{{Store.formatPrice(balance.earnings_pending)}}</strong></div>
            <div class="dl-line"><span>Pagado</span><strong>{{Store.formatPrice(balance.earnings_paid)}}</strong></div>
          </div>
          <div v-if="closings.length" class="mt-12">
            <div class="dl-list-title">Últimos cierres de caja</div>
            <div v-for="c in closings.slice(0,5)" :key="c.id" class="dl-list-row"><span>{{formatDate(c.created_at)}}</span><span>{{Store.formatPrice(c.received_amount)}}</span></div>
          </div>
          <div v-if="payouts.length" class="mt-12">
            <div class="dl-list-title">Últimos pagos recibidos</div>
            <div v-for="p in payouts.slice(0,5)" :key="p.id" class="dl-list-row"><span>{{formatDate(p.created_at)}} &middot; {{p.reference}}</span><span>{{Store.formatPrice(p.amount)}}</span></div>
          </div>
        </div>
        <div class="section-title">Últimas entregas</div>
        <div v-if="!orders.length" class="empty-state compact"><p>Aún no tienes entregas</p></div>
        <div class="pad-x">
          <div v-for="o in orders.slice(0,20)" :key="o.id" class="dl-earn-row">
            <div>
              <div class="mono">#{{o.unique_order_id}}</div>
              <div class="li-sub">{{formatDate(o.order_date || o.created_at)}} &middot; {{o.commission_type === 'percentage' ? 'Porcentual' : 'Fijo'}}</div>
            </div>
            <div class="dl-earn-amount">+{{Store.formatPrice(o.amount)}}</div>
          </div>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { rating: null, balance: null, closings: [], payouts: [], orders: [], loading: true, totalEarnings: 0, todayEarnings: 0, weekEarnings: 0, totalDeliveries: 0 }; },
  async mounted() {
    if (!localStorage.getItem('deliveryToken')) { this.$router.push('/delivery'); return; }
    try {
      const token = localStorage.getItem('deliveryToken');
      const res = await API.post('/delivery/get-earnings', { token });
      this.orders = res.earnings || [];
      this.totalEarnings = res.totalEarnings || 0;
      this.todayEarnings = res.todayEarnings || 0;
      this.weekEarnings = res.weekEarnings || 0;
      this.totalDeliveries = res.totalDeliveries || 0;
    } catch(e) {}
    try {
      const token = localStorage.getItem('deliveryToken');
      const r = await API.post('/delivery/get-rating', { token });
      if (r && r.success) this.rating = { average: r.average, reviews_count: r.reviews_count };
    } catch(e) {}
    try {
      const token = localStorage.getItem('deliveryToken');
      const b = await API.post('/delivery/get-balance', { token });
      if (b && b.success) { this.balance = b.balance; this.closings = b.closings || []; this.payouts = b.payouts || []; }
    } catch(e) {}
    this.loading = false;
  },
  methods: { formatDate(d) { if (!d) return ''; return new Date(d).toLocaleDateString('es', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); } }
};
