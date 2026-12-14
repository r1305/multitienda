const OrderStatus = {
  tones: { 1: 'info', 2: 'warn', 3: 'warn', 4: 'warn', 5: 'ok', 6: 'danger', 7: 'ok', 8: 'muted', 9: 'danger', 10: 'info', 11: 'info', 12: 'warn', 13: 'ok', 14: 'ok' },
  customerLabels: { 1: 'Recibida', 2: 'Aceptado', 3: 'En camino', 4: 'En camino', 5: 'Entregado', 6: 'Cancelado', 7: 'Listo para recojo', 8: 'Pago pendiente', 9: 'Pago fallido', 10: 'Programado', 11: 'Confirmado', 12: 'En preparación', 13: 'Listo para recojo', 14: 'Pedido recogido' },
  tone(id) { return 'tone-' + (this.tones[id] || 'muted'); },
  customerText(id, readyAt) { if (id === 3 && readyAt) return 'Listo para recojo'; return this.customerLabels[id] || ''; }
};

// Tab Bar
const TabBar = {
  template: `
    <nav class="tab-bar" aria-label="Principal">
      <router-link to="/" class="tab-item" :class="{active: $route.path === '/'}"><i class="fas fa-home"></i><span>Inicio</span></router-link>
      <router-link to="/explore" class="tab-item" :class="{active: $route.path === '/explore'}"><i class="fas fa-search"></i><span>Buscar</span></router-link>
      <router-link to="/cart" class="tab-item" :class="{active: $route.path === '/cart'}">
        <i class="fas fa-shopping-bag"></i><span>Carrito</span>
        <span v-if="cartCount" class="tab-badge">{{cartCount}}</span>
      </router-link>
      <router-link to="/account" class="tab-item" :class="{active: $route.path === '/account'}"><i class="fas fa-user"></i><span>Cuenta</span></router-link>
    </nav>`,
  computed: { cartCount() { return Store.cartCount; } }
};

// App Header
const AppHeader = {
  props: ['title', 'back', 'showLocation'],
  template: `
    <div class="header">
      <button v-if="back" class="icon-btn header-back" aria-label="Volver" @click="goBack"><i class="fas fa-arrow-left"></i></button>
      <div v-if="showLocation && location" class="header-location" role="link" tabindex="0" @click="$router.push('/location')" @keyup.enter="$router.push('/location')">
        <i class="fas fa-map-marker-alt"></i>{{location.address}}
      </div>
      <span v-else class="header-title">{{title}}</span>
      <button class="icon-btn" :aria-label="Store.theme==='dark' ? 'Usar modo claro' : 'Usar modo oscuro'" @click="Store.toggleTheme()">
        <i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i>
      </button>
      <button v-if="showLocation && Store.isLoggedIn" class="icon-btn" aria-label="Notificaciones" @click="$router.push('/notifications')">
        <i class="fas fa-bell"></i>
      </button>
    </div>`,
  computed: { location() { return Store.location; } },
  setup() { return { Store }; },
  methods: { goBack() { if (typeof this.back === 'string') this.$router.push(this.back); else this.$router.back(); } }
};

// Cart Float Button
const CartFloat = {
  template: `
    <div class="cart-float" v-if="Store.cartCount > 0" role="link" tabindex="0" @click="$router.push('/cart')" @keyup.enter="$router.push('/cart')">
      <span class="cart-float-text">{{Store.cartCount}} {{Store.cartCount === 1 ? 'producto' : 'productos'}}</span>
      <span class="cart-float-total">{{Store.formatPrice(Store.cartTotal)}} <i class="fas fa-arrow-right"></i></span>
    </div>`,
  setup() { return { Store }; }
};
