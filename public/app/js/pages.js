// ==================== 1. HOME ====================
// promo_sliders.position_id: 0 Main (arriba), 1 Top (antes de la lista), 2 Bottom (después). size: 0 Default, 1 Small, 2 Large.
function sliderPosition(s) { const p = Number(s && s.position_id); return p === 1 || p === 2 ? p : 0; }
function sliderSizeClass(s) { const z = Number(s && s.size); return z === 1 ? 'is-small' : (z === 2 ? 'is-large' : ''); }

const PromoSliderRow = {
  props: { items: { type: Array, default: () => [] } },
  emits: ['open'],
  setup() { return { Store }; },
  methods: { sliderSizeClass },
  template: `<div v-if="items.length" class="slider"><div v-for="(s, i) in items" :key="'sl' + i" class="slider-item" :class="[sliderSizeClass(s), {'is-link': s.url}]" @click="$emit('open', s)"><img :src="Store.imageUrl(s.image)" :alt="s.name || ''"></div></div>`
};

const HomePage = {
  template: `
    <div class="page">
      <app-header :showLocation="true"></app-header>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else>
        <div v-if="!Store.location" class="empty-state">
          <div class="empty-title">Elige dónde recibir tu pedido</div>
          <p>Con tu ubicación te mostramos los comercios que reparten cerca.</p>
          <button class="btn-primary btn-inline" @click="$router.push('/location')"><i class="fas fa-map-marker-alt"></i> Seleccionar ubicación</button>
        </div>
        <template v-else>
          <promo-slider-row :items="slidersAt(0)" @open="openSlider"></promo-slider-row>
          <div class="delivery-toggle">
            <button :class="{active: mode==='delivery'}" @click="setMode('delivery')">Delivery</button>
            <button :class="{active: mode==='pickup'}" @click="setMode('pickup')">Recoger</button>
          </div>
          <div v-if="businessTypes.length" class="chip-row">
            <button class="chip" :class="{active: !businessTypeId}" @click="selectBusinessType(null)">Todos</button>
            <button v-for="t in businessTypes" :key="t.id" class="chip" :class="{active: businessTypeId === t.id}" @click="selectBusinessType(t.id)">{{t.name}}</button>
          </div>
          <promo-slider-row :items="slidersAt(1)" @open="openSlider"></promo-slider-row>
          <div class="section-title" v-if="stores.length">{{stores.length}} {{stores.length === 1 ? 'comercio' : 'comercios'}}</div>
          <div class="pad-x">
            <div v-for="s in sortedStores" :key="s.id" class="store-card" :class="{'store-closed':!s.is_active}">
              <div class="store-card-link" @click="$router.push('/store/'+s.slug)">
                <img :src="Store.imageUrl(s.image)" class="store-card-img" alt="">
                <div class="store-card-info">
                  <div class="store-card-name">{{s.name}}</div>
                  <div class="store-card-desc">{{s.description}}</div>
                  <span v-if="s.is_featured" class="tag">Destacado</span> <span v-if="s.is_pureveg" class="tag tag-ok"><i class="fas fa-leaf"></i> Vegetariano</span>
                  <div class="store-card-meta">
                    <span><i class="fas fa-star"></i> {{s.avgRating || s.rating || '-'}}<template v-if="s.ratings_count"> ({{Store.formatCount(s.ratings_count)}})</template></span>
                    <span><i class="fas fa-clock"></i> {{s.delivery_time || '?'}} min</span>
                    <span v-if="s.price_range"><i class="fas fa-wallet"></i> {{s.price_range}}</span>
                  </div>
                </div>
              </div>
              <button class="icon-btn" :class="{'is-fav': isFav(s.id)}" :aria-label="isFav(s.id) ? 'Quitar de favoritos' : 'Guardar en favoritos'" :aria-pressed="isFav(s.id)" @click.stop="toggleFav(s)">
                <i :class="isFav(s.id) ? 'fas' : 'far'" class="fa-heart"></i>
              </button>
            </div>
          </div>
          <promo-slider-row :items="slidersAt(2)" @open="openSlider"></promo-slider-row>
          <div v-if="!stores.length && !loading" class="empty-state">
            <div class="empty-title">Aún no hay comercios en tu zona</div>
            <p>Prueba con otra dirección o cambia entre delivery y recoger.</p>
            <button class="btn-primary btn-inline" @click="$router.push('/location')">Cambiar ubicación</button>
          </div>
        </template>
      </template>
      <cart-float></cart-float>
    </div>`,
  components: { AppHeader, CartFloat, PromoSliderRow },
  data() { return { loading: false, stores: [], sliders: [], businessTypes: [], businessTypeId: null, mode: appDeliveryMode(), favorites: JSON.parse(localStorage.getItem('appFavorites') || '[]') }; },
  setup() { return { Store }; },
  computed: {
    sortedStores() {
      const favIds = this.favorites;
      return [...this.stores].sort((a, b) => {
        const aFav = favIds.includes(a.id) ? 1 : 0;
        const bFav = favIds.includes(b.id) ? 1 : 0;
        return bFav - aFav;
      });
    }
  },
  async mounted() { if (Store.location) { await this.loadBusinessTypes(); await this.loadStores(); await this.loadSliders(); } },
  methods: {
    slidersAt(pos) { return this.sliders.filter((s) => sliderPosition(s) === pos); },
    async loadSliders() {
      try { const res = await API.getPromoSliders(Store.location.lat, Store.location.lng); this.sliders = Array.isArray(res) ? res.filter(s => s.image) : []; } catch(e) {}
    },
    openSlider(s) {
      const url = String((s && s.url) || '').trim();
      if (/^https?:\/\//i.test(url)) { window.location.href = url; return; }
      if (!url.startsWith('/') || url.startsWith('//')) return;
      const base = (window.__APP_BASE_PATH__ || '').replace(/\/$/, '');
      this.$router.push(base && url.startsWith(base + '/') ? url.slice(base.length) : url);
    },
    async loadBusinessTypes() {
      try { const res = await API.getBusinessTypes(); this.businessTypes = Array.isArray(res) ? res : []; } catch(e) { this.businessTypes = []; }
    },
    selectBusinessType(id) { this.businessTypeId = id; this.loadStores(); },
    setMode(m) { this.mode = m; try { localStorage.setItem('appDeliveryMode', m); } catch (e) {} this.loadStores(); },
    async loadStores() {
      this.loading = true;
      const { lat, lng } = Store.location;
      try {
        if (this.mode === 'delivery') this.stores = await API.getDeliveryRestaurants(lat, lng, this.businessTypeId);
        else this.stores = await API.getSelfpickupRestaurants(lat, lng, this.businessTypeId);
      } catch(e) { this.stores = []; }
      this.loading = false;
    },
    isFav(id) { return this.favorites.includes(id); },
    async toggleFav(store) {
      const idx = this.favorites.indexOf(store.id);
      if (idx > -1) this.favorites.splice(idx, 1);
      else this.favorites.push(store.id);
      localStorage.setItem('appFavorites', JSON.stringify(this.favorites));
      if (Store.isLoggedIn) {
        try { await API.toggleFavorite(Store.user.auth_token, store.id); } catch(e) {}
      }
    }
  }
};

// ==================== 2. LOCATION ====================
const LocationPage = {
  template: `
    <div class="page">
      <app-header title="Seleccionar ubicación" :back="true"></app-header>
      <div v-if="gpsError" role="alert" class="notice notice-danger tight">{{gpsError}}</div>
      <button type="button" class="gps-btn" @click="useGPS">
        <i class="fas fa-crosshairs"></i>
        <span>Usar mi ubicación actual</span>
      </button>
      <template v-if="Store.isLoggedIn">
        <div v-if="addresses.length" class="section-title">Mis direcciones</div>
        <div v-for="a in addresses" :key="a.id" class="location-item" role="button" tabindex="0" @click="selectAddress(a)" @keyup.enter="selectAddress(a)">
          <i class="fas fa-home"></i>
          <div class="grow">
            <div class="li-title">{{a.tag || a.house || 'Dirección'}}</div>
            <div class="li-sub">{{a.address}}</div>
          </div>
        </div>
        <div v-if="!addresses.length && !gpsLoading" class="empty-state compact"><p>Aún no tienes direcciones guardadas. Usa tu GPS o agrega una desde tu cuenta.</p></div>
      </template>
      <template v-else>
        <div class="empty-state compact"><p>Permite el acceso a tu ubicación para mostrarte comercios cercanos.</p><router-link to="/login" class="btn-link">Inicia sesión para ver tus direcciones guardadas</router-link></div>
      </template>
      <div v-if="gpsLoading" class="loading"><div class="spinner"></div></div>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { addresses: [], gpsLoading: false, gpsError: '' }; },
  async mounted() {
    if (Store.isLoggedIn) {
      try { this.addresses = await API.getAddresses(Store.user.id, Store.user.auth_token) || []; } catch(e) {}
    }
  },
  methods: {
    selectAddress(a) {
      Store.setLocation({ lat: parseFloat(a.latitude), lng: parseFloat(a.longitude), address: a.address, house: a.house, tag: a.tag });
      this.$router.push('/');
    },
    async useGPS() {
      this.gpsLoading = true;
      this.gpsError = '';
      try {
        const { latitude, longitude } = await window.obtenerPosicion();
        let address = latitude.toFixed(4) + ', ' + longitude.toFixed(4);
        try { const res = await API.coordinateToAddress(latitude, longitude); if (res) address = res; } catch(e) {}
        Store.setLocation({ lat: latitude, lng: longitude, address });
        this.gpsLoading = false;
        this.$router.push('/');
      } catch (e) {
        this.gpsLoading = false;
        console.error('GPS', e);
        const msg = String((e && e.message) || e || '');
        if (msg === 'PLUGIN_GEOLOCATION_NO_DISPONIBLE') this.gpsError = 'La función de ubicación no está disponible en esta versión de la app.';
        else if (msg === 'PERMISO_DENEGADO') this.gpsError = 'Activa el permiso de ubicación para Multitienda en los ajustes del teléfono.';
        else if (/location services|servicios de ubicaci/i.test(msg)) this.gpsError = 'Los servicios de ubicación están desactivados. Enciende el GPS e inténtalo de nuevo.';
        else this.gpsError = `No se pudo obtener la ubicación (${e?.message || e})`;
      }
    }
  }
};

// ==================== 3. STORE LIST (reuses Home, but separate route possible) ====================
// Already handled in HomePage with delivery/pickup toggle

// ==================== 4. STORE DETAIL ====================
const StoreDetailPage = {
  template: `
    <div class="page">
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else-if="restaurant">
        <div class="store-hero">
          <app-header :title="restaurant.name" :back="true"></app-header>
          <img :src="Store.imageUrl(restaurant.image)" class="store-hero-img" alt="">
          <div class="store-hero-info">
            <div class="store-hero-name">{{restaurant.name}}</div>
            <div class="store-hero-desc">{{restaurant.description}}</div>
            <div v-if="restaurant.is_featured || restaurant.is_pureveg"><span v-if="restaurant.is_featured" class="tag">Destacado</span> <span v-if="restaurant.is_pureveg" class="tag tag-ok"><i class="fas fa-leaf"></i> Vegetariano</span></div>
            <div class="store-hero-meta">
              <span><i class="fas fa-star"></i> {{restaurant.avgRating || restaurant.rating || '-'}}<template v-if="restaurant.ratings_count"> ({{Store.formatCount(restaurant.ratings_count)}})</template></span>
              <span><i class="fas fa-clock"></i> {{restaurant.delivery_time}} min</span>
              <span><i class="fas fa-motorcycle"></i> {{Store.formatPrice(restaurant.delivery_charges || 0)}}</span>
            </div>
          </div>
        </div>
        <div class="cat-tabs" v-if="categories.length > 1">
          <div v-for="cat in categories" :key="cat" class="cat-tab" :class="{active: activeCat===cat}" role="button" tabindex="0" @click="activeCat=cat" @keyup.enter="activeCat=cat">{{cat}}</div>
        </div>
        <div class="pad-x">
          <div v-for="cat in filteredCategories" :key="cat">
            <div class="section-title flush">{{cat}}</div>
            <div v-for="item in items[cat]" :key="item.id" class="item-card">
              <div class="item-card-info">
                <div class="item-card-name">{{item.name}}</div>
                <div class="item-card-desc">{{item.description}}</div>
                <div v-if="Store.hasPrice(item.price)" class="item-card-price">
                  {{Store.formatPrice(item.price)}}
                  <span v-if="item.old_price > 0" class="item-card-old-price">{{Store.formatPrice(item.old_price)}}</span>
                </div>
                <div v-if="!item.image" class="mt-8">
                  <div v-if="getQty(item.id)" class="qty-control">
                    <button type="button" class="qty-btn" aria-label="Quitar uno" @click="removeFromCart(item)"><i class="fas fa-minus"></i></button>
                    <span class="qty-val">{{getQty(item.id)}}</span>
                    <button type="button" class="qty-btn" aria-label="Agregar uno" @click="addToCart(item)"><i class="fas fa-plus"></i></button>
                  </div>
                  <button v-else type="button" class="btn-add-no-img" :aria-label="'Agregar ' + item.name" @click="addToCart(item)"><i class="fas fa-plus"></i></button>
                </div>
              </div>
              <div v-if="item.image" class="item-card-img">
                <img :src="Store.imageUrl(item.image)" alt="">
                <div v-if="getQty(item.id)" class="qty-control item-qty">
                  <button type="button" class="qty-btn" aria-label="Quitar uno" @click="removeFromCart(item)"><i class="fas fa-minus"></i></button>
                  <span class="qty-val">{{getQty(item.id)}}</span>
                  <button type="button" class="qty-btn" aria-label="Agregar uno" @click="addToCart(item)"><i class="fas fa-plus"></i></button>
                </div>
                <button v-else type="button" class="btn-add" :aria-label="'Agregar ' + item.name" @click="addToCart(item)"><i class="fas fa-plus"></i></button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <div v-if="showAddonModal" class="modal-overlay" @click.self="showAddonModal=false">
        <div class="modal-content" role="dialog" aria-modal="true">
          <div class="modal-title">{{selectedItem ? selectedItem.name : ''}}</div>
          <div v-if="selectedItem" v-for="cat in selectedItem.addon_categories" :key="cat.id" class="addon-group">
            <div class="addon-group-title">{{cat.name}} <small>({{cat.type==='SINGLE'?'elige 1':'elige varios'}})</small></div>
            <div v-for="addon in cat.addons" :key="addon.id" class="addon-row" :class="{'is-selected': isAddonSelected(addon)}" role="button" tabindex="0" @click="toggleAddon(cat,addon)" @keyup.enter="toggleAddon(cat,addon)">
              <i :class="isAddonSelected(addon)?'fas fa-check-circle':'far fa-circle'"></i>
              <span class="grow">{{addon.name}}</span>
              <span class="num">+{{Store.formatPrice(addon.price)}}</span>
            </div>
          </div>
          <button class="btn-primary" @click="confirmAddons">Agregar al carrito</button>
        </div>
      </div>
      <cart-float></cart-float>
    </div>`,
  components: { AppHeader, CartFloat },
  data() { return { loading: true, restaurant: null, items: {}, recommended: [], activeCat: null, showAddonModal: false, selectedItem: null, selectedAddons: [] }; },
  setup() { return { Store }; },
  computed: {
    categories() { return Object.keys(this.items); },
    filteredCategories() { return this.activeCat ? [this.activeCat] : this.categories; }
  },
  async mounted() {
    const slug = this.$route.params.slug;
    try {
      const [info, itemsData] = await Promise.all([API.getRestaurantInfo(slug), API.getRestaurantItems(slug)]);
      this.restaurant = info;
      this.items = itemsData.items || {};
      this.recommended = itemsData.recommended || [];
      if (this.categories.length) this.activeCat = null;
    } catch(e) { console.error(e); }
    this.loading = false;
  },
  methods: {
    getQty(id) { return Store.getItemQty(id); },
    async addToCart(item) {
      if (!(await Store.ensureStoreOpen(item.restaurant_id))) return;
      if (item.addon_categories && item.addon_categories.length) {
        this.selectedItem = item;
        this.selectedAddons = [];
        this.showAddonModal = true;
      } else {
        Store.addItem({ id: item.id, name: item.name, price: parseFloat(item.price), image: item.image, restaurant_id: item.restaurant_id, selectedaddons: [] });
      }
    },
    async confirmAddons() {
      if (!(await Store.ensureStoreOpen(this.selectedItem.restaurant_id))) { this.showAddonModal = false; return; }
      const addonTotal = parseFloat(this.selectedItem.price) + this.selectedAddons.reduce((s, a) => s + parseFloat(a.price), 0);
      Store.addItem({ id: this.selectedItem.id, name: this.selectedItem.name, price: parseFloat(this.selectedItem.price), image: this.selectedItem.image, restaurant_id: this.selectedItem.restaurant_id, selectedaddons: this.selectedAddons, addonTotal });
      this.showAddonModal = false;
    },
    toggleAddon(cat, addon) {
      if (cat.type === 'SINGLE' || (!cat.type && cat.addonlimit === 1)) {
        this.selectedAddons = this.selectedAddons.filter(a => a.addon_category_id !== addon.addon_category_id);
        this.selectedAddons.push(addon);
      } else {
        const idx = this.selectedAddons.findIndex(a => a.id === addon.id);
        if (idx > -1) this.selectedAddons.splice(idx, 1);
        else this.selectedAddons.push(addon);
      }
    },
    isAddonSelected(addon) { return this.selectedAddons.some(a => a.id === addon.id); },
    removeFromCart(item) { Store.removeItem(item.id); }
  }
};

// ==================== 5. CART ====================
const CartPage = {
  template: `
    <div class="page">
      <app-header title="Carrito" :back="true"></app-header>
      <div v-if="!cart.length" class="empty-state">
        <div class="empty-title">Tu carrito está vacío</div>
        <p>Agrega productos de un comercio cercano para empezar tu pedido.</p>
        <button class="btn-primary btn-inline" @click="$router.push('/')">Ver comercios</button>
      </div>
      <template v-else>
        <div class="pad-x">
          <div v-for="(item, idx) in cart" :key="idx" class="cart-item">
            <img :src="Store.imageUrl(item.image)" class="cart-item-img" alt="">
            <div class="cart-item-info">
              <div class="cart-item-name">{{item.name}}</div>
              <div v-if="item.selectedaddons && item.selectedaddons.length" class="li-sub">{{item.selectedaddons.map(a => a.name).join(', ')}}</div>
              <div class="cart-item-price">{{Store.formatPrice(item.addonTotal || item.price)}}</div>
            </div>
            <div class="qty-control">
              <button type="button" class="qty-btn" :aria-label="item.quantity === 1 ? 'Eliminar' : 'Quitar uno'" @click="remove(item, idx)">
                <i :class="item.quantity === 1 ? 'fas fa-trash' : 'fas fa-minus'"></i>
              </button>
              <span class="qty-val">{{item.quantity}}</span>
              <button type="button" class="qty-btn" aria-label="Agregar uno" @click="add(item)"><i class="fas fa-plus"></i></button>
            </div>
          </div>
        </div>
        <div class="coupon-input">
          <input v-model="couponCode" placeholder="Código de cupón" aria-label="Código de cupón">
          <button @click="applyCoupon()">Aplicar</button>
        </div>
        <div v-if="couponMsg" class="coupon-msg" :class="couponOk ? 'ok' : 'err'">{{couponMsg}}</div>
        <div class="bill">
          <div class="bill-row"><span>Subtotal</span><span>{{Store.formatPrice(subtotal)}}</span></div>
          <div v-if="discount > 0" class="bill-row"><span>Descuento</span><span class="neg">-{{Store.formatPrice(discount)}}</span></div>
          <div class="bill-row total"><span>Total</span><span>{{Store.formatPrice(total)}}</span></div>
        </div>
        <div class="pad">
          <button class="btn-primary" @click="checkout">Proceder al pago</button>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  data() { return { couponCode: '', couponMsg: '', couponOk: false, discount: 0 }; },
  setup() { return { Store }; },
  computed: {
    cart() { return Store.cart; },
    subtotal() { return Store.cartTotal; },
    total() { return Math.max(0, this.subtotal - this.discount); }
  },
  watch: {
    subtotal() { if (Store.appliedCoupon && Store.cart.length) this.applyCoupon(Store.appliedCoupon.code); }
  },
  mounted() {
    if (Store.appliedCoupon && Store.cart.length) { this.couponCode = Store.appliedCoupon.code; this.applyCoupon(); }
  },
  methods: {
    async add(item) { if (await Store.ensureStoreOpen(item.restaurant_id)) Store.addItem(item); },
    remove(item, idx) { Store.removeItemByIndex(idx); },
    async applyCoupon(code = this.couponCode) {
      if (!code) return;
      try {
        const r = await fetchCouponDiscount(code, this.subtotal);
        this.couponOk = r.ok; this.discount = r.amount;
        this.couponMsg = r.ok ? 'Cupón aplicado' : r.message;
        Store.appliedCoupon = r.ok ? { code: r.code } : null; Store.saveCart();
      } catch(e) { this.couponMsg = 'Error aplicando cupón'; }
    },
    async checkout() { if (await Store.ensureStoreOpen(Store.cart[0] && Store.cart[0].restaurant_id, true)) this.$router.push('/checkout'); }
  }
};

// Placeholder pages
const ExplorePage = {
  template: `
    <div class="page">
      <app-header title="Buscar"></app-header>
      <div class="search-box">
        <i class="fas fa-search"></i>
        <input v-model="query" @input="onSearch" placeholder="Buscar comercios o productos" aria-label="Buscar comercios o productos">
        <button v-if="query" class="icon-btn" aria-label="Borrar búsqueda" @click="query='';results=null"><i class="fas fa-times"></i></button>
      </div>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else-if="results">
        <div v-if="results.restaurants && results.restaurants.length">
          <div class="section-title">Comercios</div>
          <div class="pad-x">
            <div v-for="r in results.restaurants" :key="r.id" class="store-card" @click="$router.push('/store/'+r.slug)">
              <img :src="Store.imageUrl(r.image)" class="store-card-img" alt="">
              <div class="store-card-info"><div class="store-card-name">{{r.name}}</div><div class="store-card-desc">{{r.description}}</div>
                <span v-if="r.is_featured" class="tag">Destacado</span> <span v-if="r.is_pureveg" class="tag tag-ok"><i class="fas fa-leaf"></i> Vegetariano</span></div>
            </div>
          </div>
        </div>
        <div v-if="results.items && results.items.length">
          <div class="section-title">Productos</div>
          <div class="pad-x">
            <div v-for="item in results.items" :key="item.id" class="item-card" @click="$router.push('/store/'+item.restaurant.slug)">
              <div class="item-card-info"><div class="item-card-name">{{item.name}}</div><div class="item-card-desc">{{item.restaurant.name}}</div><div v-if="Store.hasPrice(item.price)" class="item-card-price">{{Store.formatPrice(item.price)}}</div></div>
              <div v-if="item.image" class="item-card-img"><img :src="Store.imageUrl(item.image)" alt=""></div>
            </div>
          </div>
        </div>
        <div v-if="(!results.restaurants || !results.restaurants.length) && (!results.items || !results.items.length)" class="empty-state"><div class="empty-title">Sin resultados para «{{query}}»</div><p>Prueba con otro nombre o revisa la ortografía.</p></div>
      </template>
      <div v-else class="empty-state"><div class="empty-title">Busca comercios y productos</div><p>Escribe al menos 3 caracteres.</p></div>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { query: '', results: null, loading: false, timer: null }; },
  methods: {
    onSearch() {
      clearTimeout(this.timer);
      if (this.query.length < 3) { this.results = null; return; }
      this.timer = setTimeout(async () => {
        this.loading = true;
        const loc = Store.location || { lat: 0, lng: 0 };
        try { this.results = await API.searchRestaurants(loc.lat, loc.lng, this.query, appDeliveryMode()); } catch(e) { this.results = null; }
        this.loading = false;
      }, 400);
    }
  }
};

// ==================== 6. LOGIN ====================
const LoginPage = {
  template: `
    <div class="page">
      <app-header title="Iniciar sesión" :back="true"></app-header>
      <div class="form-pad">
        <p class="form-lead">Entra con tu email y contraseña para ver tus pedidos y direcciones.</p>
        <div v-if="error" role="alert" class="notice notice-danger">{{error}}</div>
        <form @submit.prevent="doLogin">
          <div class="field"><input v-model="email" type="email" placeholder="Email" aria-label="Email" autocomplete="email" required class="input"></div>
          <div class="field"><input v-model="password" type="password" placeholder="Contraseña" aria-label="Contraseña" autocomplete="current-password" required class="input"></div>
          <button type="submit" class="btn-primary" :disabled="loading">{{loading ? 'Cargando…' : 'Iniciar sesión'}}</button>
        </form>
        <div class="form-foot">
          <router-link to="/forgot-password" class="btn-link">Olvidé mi contraseña</router-link>
        </div>
        <div class="form-foot">¿No tienes cuenta? <router-link to="/register">Regístrate</router-link></div>
      </div>
    </div>`,
  components: { AppHeader },
  data() { return { email: '', password: '', error: '', loading: false }; },
  methods: {
    async doLogin() {
      this.error = ''; this.loading = true;
      try {
        const res = await API.login(this.email, this.password);
        if (res.success) {
          API.setToken(res.data.auth_token); Store.setUser(res.data);
          PushNotifications.register(res.data.id, res.data.role || 'customer');
          this.$router.push('/account');
        }
        else this.error = 'Credenciales incorrectas';
      } catch(e) { this.error = 'Error de conexión'; }
      this.loading = false;
    }
  }
};

// ==================== 7. REGISTER ====================
const RegisterPage = {
  template: `
    <div class="page">
      <app-header title="Crear cuenta" :back="true"></app-header>
      <div class="form-pad">
        <div v-if="error" role="alert" class="notice notice-danger">{{error}}</div>
        <form @submit.prevent="doRegister">
          <div class="field"><input v-model="name" type="text" placeholder="Nombre" aria-label="Nombre" autocomplete="name" required class="input"></div>
          <div class="field"><input v-model="email" type="email" placeholder="Email" aria-label="Email" autocomplete="email" required class="input"></div>
          <div class="field"><input v-model="phone" type="tel" placeholder="Teléfono" aria-label="Teléfono" autocomplete="tel" required class="input"></div>
          <div class="field"><input v-model="password" type="password" placeholder="Contraseña" aria-label="Contraseña" autocomplete="new-password" required class="input"></div>
          <button type="submit" class="btn-primary" :disabled="loading">{{loading ? 'Creando' : 'Crear cuenta'}}</button>
        </form>
        <div class="form-foot">¿Ya tienes cuenta? <router-link to="/login">Inicia sesión</router-link></div>
      </div>
    </div>`,
  components: { AppHeader },
  data() { return { name: '', email: '', phone: '', password: '', error: '', loading: false }; },
  methods: {
    async doRegister() {
      this.error = ''; this.loading = true;
      try {
        const res = await API.register(this.name, this.email, this.phone, this.password);
        if (res.success) {
          API.setToken(res.data.auth_token); Store.setUser(res.data);
          PushNotifications.register(res.data.id, res.data.role || 'customer');
          this.$router.push('/');
        }
        else this.error = res.message || 'Error al registrar';
      } catch(e) { this.error = 'Error de conexión'; }
      this.loading = false;
    }
  }
};

// ==================== 8. FAVORITES ====================
const FavoritesPage = {
  template: `
    <div class="page">
      <app-header title="Mis favoritos" :back="true"></app-header>
      <div v-if="!Store.isLoggedIn" class="empty-state"><div class="empty-title">Inicia sesión para ver tus favoritos</div><p>Guarda los comercios que más pides.</p><button class="btn-primary btn-inline" @click="$router.push('/login')">Iniciar sesión</button></div>
      <div v-else-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else>
        <div v-if="!stores.length" class="empty-state"><div class="empty-title">Aún no tienes favoritos</div><p>Toca el corazón en un comercio para guardarlo aquí.</p><button class="btn-primary btn-inline" @click="$router.push('/')">Ver comercios</button></div>
        <div class="pad-x">
          <div v-for="s in stores" :key="s.id" class="store-card" @click="$router.push('/store/'+s.slug)">
            <img :src="Store.imageUrl(s.image)" class="store-card-img" alt="">
            <div class="store-card-info"><div class="store-card-name">{{s.name}}</div><div class="store-card-desc">{{s.description}}</div>
              <span v-if="s.is_featured" class="tag">Destacado</span> <span v-if="s.is_pureveg" class="tag tag-ok"><i class="fas fa-leaf"></i> Vegetariano</span>
              <div class="store-card-meta"><span><i class="fas fa-star"></i> {{s.avgRating || s.rating || '-'}}<template v-if="s.ratings_count"> ({{Store.formatCount(s.ratings_count)}})</template></span><span><i class="fas fa-clock"></i> {{s.delivery_time}} min</span></div>
            </div>
          </div>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { stores: [], loading: false }; },
  async mounted() {
    if (!Store.isLoggedIn) return;
    this.loading = true;
    const loc = Store.location || { lat: 0, lng: 0 };
    try { this.stores = await API.getFavoriteStores(Store.user.auth_token, loc.lat, loc.lng) || []; } catch(e) {}
    this.loading = false;
  }
};

// ==================== 9. NOTIFICATIONS ====================
const NotificationsPage = {
  template: `
    <div class="page">
      <app-header title="Notificaciones" :back="true"></app-header>
      <div v-if="!Store.isLoggedIn" class="empty-state"><div class="empty-title">Inicia sesión para ver tus notificaciones</div><p>Aquí verás el estado de tus pedidos.</p><button class="btn-primary btn-inline" @click="$router.push('/login')">Iniciar sesión</button></div>
      <div v-else-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else>
        <div v-if="!notifications.length" class="empty-state"><div class="empty-title">No tienes notificaciones</div><p>Aquí verás el estado de tus pedidos.</p></div>
        <div v-else>
          <div class="pad-x right"><button class="btn-link small" @click="markAll">Marcar todas como leídas</button></div>
          <div v-for="n in notifications" :key="n.id" class="location-item" :class="{unread: !n.read_at}" role="button" tabindex="0" @click="goToOrder(n)" @keyup.enter="goToOrder(n)">
            <i class="fas fa-bell"></i>
            <div class="grow">
              <div class="li-title">{{n.data && n.data.title ? n.data.title : 'Notificación'}}</div>
              <div class="li-sub">{{n.data && n.data.message ? n.data.message : ''}}</div>
              <div class="li-sub mt">{{formatDate(n.created_at)}}</div>
            </div>
            <i class="fas fa-chevron-right"></i>
          </div>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { notifications: [], loading: false }; },
  async mounted() {
    if (!Store.isLoggedIn) return;
    this.loading = true;
    try {
      const res = await API.getNotifications(Store.user.id, Store.user.auth_token);
      this.notifications = Array.isArray(res) ? res.map(n => ({ ...n, data: typeof n.data === 'string' ? JSON.parse(n.data || '{}') : (n.data || {}) })) : [];
    } catch(e) {}
    this.loading = false;
  },
  methods: {
    formatDate(d) { if (!d) return ''; return new Date(d).toLocaleDateString('es', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); },
    async markAll() { try { await API.markAllRead(Store.user.id, Store.user.auth_token); this.notifications.forEach(n => n.read_at = new Date()); } catch(e) {} },
    goToOrder(n) {
      if (n.data && n.data.unique_order_id) this.$router.push('/order/' + n.data.unique_order_id);
      else if (n.data && n.data.order_id) this.$router.push('/orders');
    }
  }
};

// ==================== 10. EXPLORE/SEARCH ====================
// Already defined above as ExplorePage

// ==================== 11. FORGOT PASSWORD ====================
const ForgotPasswordPage = {
  template: `
    <div class="page">
      <app-header title="Recuperar contraseña" :back="true"></app-header>
      <div class="form-pad">
        <template v-if="step===1">
          <p class="form-lead">Ingresa tu email y te enviaremos un código para restablecer tu contraseña.</p>
          <div v-if="error" role="alert" class="notice notice-danger">{{error}}</div>
          <form @submit.prevent="sendCode">
            <div class="field"><input v-model="email" type="email" placeholder="Email" aria-label="Email" autocomplete="email" required class="input"></div>
            <button type="submit" class="btn-primary" :disabled="loading">{{loading ? 'Enviando' : 'Enviar código'}}</button>
          </form>
        </template>
        <template v-else-if="step===2">
          <p class="form-lead">Ingresa el código enviado a {{email}}</p>
          <div v-if="error" role="alert" class="notice notice-danger">{{error}}</div>
          <form @submit.prevent="verifyCode">
            <div class="field"><input v-model="code" type="text" placeholder="Código" aria-label="Código" required class="input input-code"></div>
            <button type="submit" class="btn-primary" :disabled="loading">{{loading ? 'Verificando' : 'Verificar'}}</button>
          </form>
        </template>
        <template v-else>
          <p class="form-lead">Ingresa tu nueva contraseña</p>
          <div v-if="error" role="alert" class="notice notice-danger">{{error}}</div>
          <div v-if="success" role="status" class="notice notice-ok">{{success}}</div>
          <form @submit.prevent="resetPassword">
            <div class="field"><input v-model="password" type="password" placeholder="Nueva contraseña" aria-label="Nueva contraseña" autocomplete="new-password" required class="input"></div>
            <button type="submit" class="btn-primary" :disabled="loading">{{loading ? 'Guardando' : 'Cambiar contraseña'}}</button>
          </form>
        </template>
      </div>
    </div>`,
  components: { AppHeader },
  data() { return { step: 1, email: '', code: '', password: '', error: '', success: '', loading: false }; },
  methods: {
    async sendCode() {
      this.error = ''; this.loading = true;
      try { const res = await API.forgotPassword(this.email); if (res.success) this.step = 2; else this.error = 'No se pudo enviar el código'; } catch(e) { this.error = 'Error de conexión'; }
      this.loading = false;
    },
    async verifyCode() {
      this.error = ''; this.loading = true;
      try { const res = await API.verifyResetOtp(this.email, this.code); if (res.success) this.step = 3; else this.error = 'Código inválido'; } catch(e) { this.error = 'Error'; }
      this.loading = false;
    },
    async resetPassword() {
      this.error = ''; this.loading = true;
      try { const res = await API.changePassword(this.email, this.code, this.password); if (res.success) { this.success = 'Contraseña cambiada'; setTimeout(() => this.$router.push('/login'), 1500); } else this.error = 'Error al cambiar'; } catch(e) { this.error = 'Error'; }
      this.loading = false;
    }
  }
};

// ==================== ACCOUNT ====================
const AccountPage = {
  template: `
    <div class="page">
      <app-header title="Mi cuenta"></app-header>
      <div v-if="!Store.isLoggedIn" class="empty-state">
        <div class="empty-title">Inicia sesión para acceder a tu cuenta</div>
        <p>Consulta tus pedidos, direcciones y saldo de billetera.</p>
        <button class="btn-primary btn-inline" @click="$router.push('/login')">Iniciar sesión</button>
      </div>
      <template v-else>
        <div class="account-head">
          <div class="avatar" aria-hidden="true">{{Store.user.name ? Store.user.name[0].toUpperCase() : 'U'}}</div>
          <div class="grow"><div class="account-name">{{Store.user.name}}</div><div class="li-sub">{{Store.user.email}}</div></div>
        </div>
        <div class="account-menu">
          <div class="location-item" role="button" tabindex="0" @click="$router.push('/orders')" @keyup.enter="$router.push('/orders')"><i class="fas fa-receipt"></i><span class="location-item-text">Mis pedidos</span></div>
          <div class="location-item" role="button" tabindex="0" @click="$router.push('/addresses')" @keyup.enter="$router.push('/addresses')"><i class="fas fa-map-marker-alt"></i><span class="location-item-text">Mis direcciones</span></div>
          <div class="location-item" role="button" tabindex="0" @click="$router.push('/wallet')" @keyup.enter="$router.push('/wallet')"><i class="fas fa-wallet"></i><span class="location-item-text">Mi billetera</span></div>
          <div class="location-item" role="button" tabindex="0" @click="$router.push('/favorites')" @keyup.enter="$router.push('/favorites')"><i class="fas fa-heart"></i><span class="location-item-text">Mis favoritos</span></div>
          <div class="location-item" role="button" tabindex="0" @click="$router.push('/notifications')" @keyup.enter="$router.push('/notifications')"><i class="fas fa-bell"></i><span class="location-item-text">Notificaciones</span></div>
          <div class="location-item" role="button" tabindex="0" @click="Store.toggleTheme()" @keyup.enter="Store.toggleTheme()"><i :class="Store.theme==='dark'?'fas fa-sun':'fas fa-moon'"></i><span class="location-item-text">{{Store.theme==='dark'?'Modo claro':'Modo oscuro'}}</span></div>
          <div class="location-item danger" role="button" tabindex="0" @click="doLogout" @keyup.enter="doLogout"><i class="fas fa-sign-out-alt"></i><span class="location-item-text">Cerrar sesión</span></div>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  methods: { doLogout() { Store.logout(); this.$router.push('/'); } }
};


// ==================== 12. CHECKOUT ====================
function checkoutDeliveryType(chosen, offered) {
  const only = Number(offered);
  if (only === 1 || only === 2) return only;
  return chosen === 'pickup' ? 2 : 1;
}

async function fetchCouponDiscount(code, subtotal) {
  const restaurantId = Store.cart.length ? Store.cart[0].restaurant_id : null;
  const res = await API.applyCoupon(null, code, restaurantId, subtotal);
  if (res && res.success && res.coupon) return { ok: true, code: res.coupon.code, amount: parseFloat(res.discount_amount) || 0 };
  return { ok: false, code, amount: 0, message: (res && res.message) || 'Cupón inválido' };
}

function checkoutDefaultMethod(gateways) {
  return Array.isArray(gateways) && gateways.length && gateways[0] && gateways[0].name ? gateways[0].name : 'COD';
}

function appDeliveryMode() {
  try { return localStorage.getItem('appDeliveryMode') === 'pickup' ? 'pickup' : 'delivery'; } catch (e) { return 'delivery'; }
}

function orderAddressText(o) {
  if (!o || Number(o.delivery_type) === 2) return '';
  const a = String(o.address || '').trim();
  return a === 'NA' ? '' : a;
}

function orderPickupAddress(o) {
  if (!o || Number(o.delivery_type) !== 2) return '';
  return String((o.restaurant && o.restaurant.address) || '').trim();
}

const CheckoutPage = {
  template: `
    <div class="page">
      <app-header title="Pago" :back="true"></app-header>
      <div v-if="!Store.isLoggedIn" class="empty-state"><div class="empty-title">Inicia sesión para pagar</div><p>Necesitamos tu cuenta para confirmar el pedido.</p><button class="btn-primary btn-inline" @click="$router.push('/login')">Iniciar sesión</button></div>
      <div v-else-if="processing" class="loading"><div class="spinner"></div><p role="status">Procesando tu pedido</p></div>
      <template v-else>
        <div v-if="deliveryType === 2" class="section-block">
          <div class="info-label mb-4">Recoger en tienda</div>
          <div v-if="storeAddress" class="row"><i class="fas fa-store ic"></i><span class="grow">{{storeAddress}}</span></div>
          <div v-else class="muted">La tienda aún no tiene dirección registrada</div>
        </div>
        <div v-else-if="addresses.length" class="section-block">
          <div class="info-label mb-8">Entregar en</div>
          <div v-for="a in addresses" :key="a.id" class="option" :class="{'is-selected': selectedAddress && selectedAddress.id===a.id}" role="radio" :aria-checked="!!(selectedAddress && selectedAddress.id===a.id)" tabindex="0" @click="selectedAddress=a" @keyup.enter="selectedAddress=a">
            <i class="fas fa-map-marker-alt"></i>
            <div class="grow">
              <div class="li-title">{{a.tag || a.house || 'Dirección'}}</div>
              <div class="li-sub">{{a.address}}</div>
            </div>
            <i v-if="selectedAddress && selectedAddress.id===a.id" class="fas fa-check-circle is-on"></i>
          </div>
          <router-link to="/addresses" class="btn-link">Agregar otra dirección</router-link>
        </div>
        <div v-else class="section-block">
          <p class="muted">Aún no tienes direcciones guardadas</p>
          <router-link to="/addresses" class="btn-link">Agregar dirección</router-link>
        </div>
        <div class="bill">
          <div class="bill-row"><span>Subtotal</span><span>{{Store.formatPrice(Store.cartTotal)}}</span></div>
          <div v-if="discount > 0" class="bill-row"><span>Cupón {{Store.appliedCoupon ? Store.appliedCoupon.code : ''}}</span><span class="neg">-{{Store.formatPrice(discount)}}</span></div>
          <div v-if="couponMsg" class="bill-row err"><span>{{couponMsg}}</span></div>
          <div v-if="deliveryType !== 2" class="bill-row"><span>Envío</span><span>{{Store.formatPrice(deliveryCharge)}}</span></div>
          <div v-if="restaurantCharge > 0" class="bill-row"><span>Cargo servicio</span><span>{{Store.formatPrice(restaurantCharge)}}</span></div>
          <div class="bill-row total"><span>Total</span><span>{{Store.formatPrice(total)}}</span></div>
        </div>
        <div v-if="storeIsSchedulable" class="section-block">
          <label class="row sched-toggle"><input type="checkbox" v-model="isScheduled"> Programar pedido</label>
          <div v-if="isScheduled" class="mt-12">
            <div v-if="!scheduleDays.length" class="muted">La tienda no tiene horarios disponibles para programar.</div>
            <template v-else>
              <select v-model="scheduleDate" @change="scheduleTime = ''" class="input" aria-label="Día">
                <option v-for="d in scheduleDays" :key="d.date" :value="d.date">{{dayLabel(d.date)}}</option>
              </select>
              <div class="chip-wrap">
                <button v-for="s in daySlots" :key="s" type="button" class="chip" :class="{active: scheduleTime === s}" @click="scheduleTime = s">{{slotLabel(s)}}</button>
              </div>
            </template>
          </div>
        </div>
        <div v-if="minOrder > 0" role="alert" class="min-order" :class="{'is-below': belowMin}">Pedido mínimo: {{Store.formatPrice(minOrder)}}<span v-if="belowMin"> (te faltan {{Store.formatPrice(minOrder - Store.cartTotal)}})</span></div>
        <div class="section-block">
          <label for="checkout-note" class="info-label mb-8">Nota para la tienda (opcional)</label>
          <textarea id="checkout-note" v-model="orderComment" rows="3" maxlength="500" class="input" placeholder="Ej.: sin cebolla, tocar el timbre, etc."></textarea>
        </div>
        <div class="section-title">Método de pago</div>
        <div class="pad-x">
          <div v-for="gw in gateways" :key="gw.id" class="option-wrap">
            <div class="option" :class="{'is-selected': method === gw.name}" role="radio" :aria-checked="method === gw.name" tabindex="0" @click="method = gw.name" @keyup.enter="method = gw.name">
              <i :class="gwIcon(gw.name)"></i>
              <span class="grow li-title">{{gw.title || gw.name}}</span>
              <i v-if="method === gw.name" class="fas fa-check-circle is-on"></i>
            </div>
            <template v-if="method === gw.name">
              <div v-if="gw.account_number" class="option-extra"><span>Cuenta: <span class="mono">{{gw.account_number}}</span></span><button type="button" class="btn-link small" @click.stop="copyText(gw.account_number)"><i class="fas fa-copy"></i> Copiar</button></div>
              <div v-if="gw.phone_number" class="option-extra"><span>Cel: <span class="mono">{{gw.phone_number}}</span></span><button type="button" class="btn-link small" @click.stop="copyText(gw.phone_number)"><i class="fas fa-copy"></i> Copiar</button></div>
            </template>
          </div>
          <div v-if="walletCoversAll" class="option" :class="{'is-selected': method === 'WALLET'}" role="radio" :aria-checked="method === 'WALLET'" tabindex="0" @click="method = 'WALLET'" @keyup.enter="method = 'WALLET'">
            <i class="fas fa-wallet"></i>
            <span class="grow li-title">Billetera (saldo {{Store.formatPrice(walletBalance)}})</span>
            <i v-if="method === 'WALLET'" class="fas fa-check-circle is-on"></i>
          </div>
          <div v-if="!gateways.length" class="option" :class="{'is-selected': method === 'COD'}" role="radio" :aria-checked="method === 'COD'" tabindex="0" @click="method = 'COD'" @keyup.enter="method = 'COD'">
            <i class="fas fa-money-bill"></i>
            <span class="grow li-title">Pago en efectivo</span>
            <i v-if="method === 'COD'" class="fas fa-check-circle is-on"></i>
          </div>
          <label v-if="walletBalance > 0 && !walletCoversAll" class="row sched-toggle mt-12"><input type="checkbox" v-model="useWallet"> Usar mi saldo de billetera ({{Store.formatPrice(walletBalance)}}) y pagar el resto con el método elegido</label>
        </div>
        <div v-if="copied" role="status" class="coupon-msg ok center">Copiado</div>
        <div class="bill">
          <div v-if="discount > 0" class="bill-row"><span>Cupón {{Store.appliedCoupon ? Store.appliedCoupon.code : ''}}</span><span class="neg">-{{Store.formatPrice(discount)}}</span></div>
          <div v-if="walletUsed > 0" class="bill-row"><span>Saldo de billetera</span><span class="neg">-{{Store.formatPrice(walletUsed)}}</span></div>
          <div class="bill-row total"><span>Total a pagar</span><span>{{Store.formatPrice(total - walletUsed)}}</span></div>
          <div v-if="error" role="alert" class="notice notice-danger mt-16 mb-0">{{error}}</div>
          <button class="btn-primary mt-16" :disabled="belowMin" @click="pay(method)">Confirmar pedido</button>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { gateways: [], walletBalance: 0, processing: false, error: '', deliveryCharge: 0, restaurantCharge: 0, addresses: [], selectedAddress: null, isScheduled: false, scheduleDate: '', scheduleTime: '', scheduleDays: [], storeIsSchedulable: false, storeDeliveryType: null, storeAddress: '', minOrder: 0, copied: false, discount: 0, couponMsg: '', method: 'COD', useWallet: false, orderComment: '' }; },
  computed: {
    deliveryType() { return checkoutDeliveryType(appDeliveryMode(), this.storeDeliveryType); },
    walletCoversAll() { return this.walletBalance > 0 && this.walletBalance >= this.total; },
    partialWallet() { return this.useWallet && this.method !== 'WALLET' && this.walletBalance > 0 && !this.walletCoversAll; },
    walletUsed() { return this.partialWallet ? Math.min(this.walletBalance, this.total) : 0; },
    belowMin() { return this.minOrder > 0 && Store.cartTotal < this.minOrder; },
    total() { return Math.max(0, Store.cartTotal - this.discount + (this.deliveryType === 2 ? 0 : this.deliveryCharge) + this.restaurantCharge); },
    daySlots() { const d = this.scheduleDays.find(x => x.date === this.scheduleDate); return d ? d.slots : []; }
  },
  async mounted() {
    if (!Store.isLoggedIn) return;
    try { const res = await API.getPaymentGateways(Store.user.auth_token, null); if (Array.isArray(res)) this.gateways = res; } catch(e) {}
    this.method = checkoutDefaultMethod(this.gateways);
    try { const w = await API.getWalletTransactions(Store.user.auth_token, Store.user.id); this.walletBalance = parseFloat(w && w.balance) || 0; } catch(e) {}
    try { this.addresses = await API.getAddresses(Store.user.id, Store.user.auth_token) || []; if (this.addresses.length) this.selectedAddress = this.addresses[0]; } catch(e) {}
    if (Store.appliedCoupon && Store.cart.length) {
      try {
        const r = await fetchCouponDiscount(Store.appliedCoupon.code, Store.cartTotal);
        this.discount = r.amount;
        if (!r.ok) { this.couponMsg = 'Cupón ' + r.code + ' no aplicado: ' + r.message; Store.appliedCoupon = null; Store.saveCart(); }
      } catch(e) {}
    }
    // Check if store is schedulable and load charges
    if (Store.cart.length && Store.cart[0].restaurant_id) {
      try {
        const info = await API.post('/get-restaurant-info-by-id/' + Store.cart[0].restaurant_id, {});
        if (info && info.is_schedulable) this.storeIsSchedulable = true;
        if (info) this.storeDeliveryType = info.delivery_type;
        if (info && info.min_order_price) this.minOrder = parseFloat(info.min_order_price) || 0;
        if (info && info.address) this.storeAddress = String(info.address).trim();
        if (info && info.restaurant_charges) this.restaurantCharge = parseFloat(info.restaurant_charges);
        if (info && info.delivery_charges) this.deliveryCharge = parseFloat(info.delivery_charges);
      } catch(e) {}
      if (this.storeIsSchedulable) {
        try {
          const res = await API.post('/get-schedule-slots/' + Store.cart[0].restaurant_id, {});
          this.scheduleDays = (res && Array.isArray(res.days)) ? res.days : [];
          if (this.scheduleDays.length) this.scheduleDate = this.scheduleDays[0].date;
        } catch(e) {}
      }
    }
  },
  methods: {
    dayLabel(date) { return new Date(date + 'T12:00:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' }); },
    slotLabel(slot) { return slot.split('-').map(t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' am' : ' pm'); }).join(' - '); },
    gwIcon(name) { return name === 'COD' ? 'fas fa-money-bill' : (name === 'MERCADOPAGO' ? 'fas fa-credit-card' : 'fas fa-wallet'); },
    copyText(text) { navigator.clipboard.writeText(text); this.copied = true; setTimeout(() => { this.copied = false; }, 2000); },
    async pay(method) {
      if (this.belowMin) { this.error = 'El pedido mínimo de esta tienda es ' + Store.formatPrice(this.minOrder); return; }
      if (this.deliveryType !== 2 && !this.selectedAddress && this.addresses.length) { this.error = 'Selecciona una dirección de entrega'; return; }
      if (this.isScheduled && (!this.scheduleDate || !this.scheduleTime)) { this.error = 'Elige el día y el horario de tu pedido programado'; return; }
      this.processing = true; this.error = '';
      if (window.PushNotifications && Store.user) PushNotifications.enable(Store.user.id, Store.user.role || 'customer').catch(() => {});
      try {
        const addr = this.selectedAddress || Store.location || {};
        const loc = { lat: parseFloat(addr.latitude || addr.lat || 0), lng: parseFloat(addr.longitude || addr.lng || 0), address: addr.address || '', address_id: addr.id || null };
        const restaurantId = Store.cart[0] ? Store.cart[0].restaurant_id : null;
        const res = await API.placeOrder({
          token: Store.user.auth_token, user: { data: Store.user },
          order: Store.cart.map(i => ({ id: i.id, quantity: i.quantity, restaurant_id: i.restaurant_id, name: i.name, price: i.addonTotal || i.price, selectedaddons: (i.selectedaddons || []).map(a => ({ addon_id: a.id, addon_name: a.name, addon_category_name: a.addon_category_name || '', price: a.price })) })),
          location: loc,
          total: { totalPrice: Store.cartTotal }, method, payment_token: '',
          delivery_type: this.deliveryType, partial_wallet: this.partialWallet, dis: 0, pending_payment: false,
          tipAmount: null, cash_change_amount: null, order_comment: this.orderComment.trim().slice(0, 500), coupon: Store.appliedCoupon,
          schedule_date: this.isScheduled ? this.scheduleDate : null,
          schedule_slot: this.isScheduled ? this.scheduleTime : null
        });
        if (res && res.success && res.init_point) { Store.clearCart(); window.location.href = res.init_point; }
        else if (res && res.success) { Store.clearCart(); this.$router.push('/order/' + res.data.unique_order_id); }
        else { this.error = res.message || 'No se pudo procesar el pedido'; this.processing = false; }
      } catch(e) { this.error = (e && e.status && e.message) || 'Error de conexión'; this.processing = false; }
    }
  }
};

// ==================== 13. MY ORDERS ====================
const OrdersPage = {
  template: `
    <div class="page">
      <app-header title="Mis pedidos" :back="'/account'"></app-header>
      <div v-if="!Store.isLoggedIn" class="empty-state"><div class="empty-title">Inicia sesión para ver tus pedidos</div><p>Aquí podrás seguir cada pedido hasta tu puerta.</p><button class="btn-primary btn-inline" @click="$router.push('/login')">Iniciar sesión</button></div>
      <div v-else-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else>
        <div v-if="!orders.length" class="empty-state"><div class="empty-title">Aún no tienes pedidos</div><p>Cuando hagas uno, podrás seguirlo aquí hasta tu puerta.</p><button class="btn-primary btn-inline" @click="$router.push('/')">Ver comercios</button></div>
        <div class="pad-x">
          <div v-for="o in orders" :key="o.id" class="card card-link" role="link" tabindex="0" @click="$router.push('/order/'+o.unique_order_id)" @keyup.enter="$router.push('/order/'+o.unique_order_id)">
            <div class="card-body">
              <div class="row-between">
                <span class="mono">#{{o.unique_order_id}}</span>
                <span class="status" :class="statusTone(o.orderstatus_id)">{{statusText(o.orderstatus_id, o.ready_at)}}</span>
              </div>
              <div class="li-title mt-8">{{o.restaurant ? o.restaurant.name : ''}}</div>
              <div v-if="deliveryTypeLabel(o)" class="order-meta"><i :class="o.delivery_type==2?'fas fa-store':'fas fa-motorcycle'"></i> {{deliveryTypeLabel(o)}}</div>
              <div v-if="o.eta_at" class="order-meta"><i class="fas fa-clock"></i> Llegada estimada: <span class="num">{{new Date(o.eta_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}}</span></div>
              <div class="row-between mt-12">
                <span class="li-sub">{{formatDate(o.created_at)}}</span>
                <span class="num">{{Store.formatPrice(o.total)}}</span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { orders: [], loading: false }; },
  async mounted() {
    if (!Store.isLoggedIn) return;
    this.loading = true;
    try { const res = await API.getOrders(Store.user.auth_token, Store.user.id); this.orders = res.data || res || []; } catch(e) {}
    this.loading = false;
  },
  methods: {
    deliveryTypeLabel,
    statusText(id, readyAt) { if (id === 3 && readyAt) return 'Listo para recojo'; return {1:'Recibida',2:'Aceptado',3:'En camino',4:'En camino',5:'Entregado',6:'Cancelado',7:'Listo para recojo',8:'Pago pendiente',9:'Pago fallido',10:'Programado',11:'Confirmado',12:'En preparacion',13:'Listo para recojo',14:'Pedido recogido'}[id] || 'Desconocido'; },
    statusTone(id) { return OrderStatus.tone(id); },
    formatDate(d) { if (!d) return ''; return new Date(d).toLocaleDateString('es', { day:'numeric', month:'short', year:'numeric' }); }
  }
};

// ==================== 14. ORDER DETAIL / RUNNING ORDER ====================
const OrderDetailPage = {
  template: `
    <div class="page">
      <app-header :title="'Pedido #'+(order?order.unique_order_id:'')" :back="'/orders'"></app-header>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else-if="order">
        <div class="order-ticket">
          <div class="ticket-line"><span>Estado</span><span class="status lg" :class="statusTone(order.orderstatus_id)">{{statusText(order.orderstatus_id, order.ready_at)}}</span></div>
          <div v-if="deliveryTypeLabel(order)" class="ticket-line"><span>Entrega</span><span>{{deliveryTypeLabel(order)}}</span></div>
          <div v-if="order.eta_at && isRunning" class="ticket-line"><span>Llegada estimada</span><span>{{new Date(order.eta_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}}</span></div>
          <template v-if="showPin">
            <hr class="ticket-cut">
            <div class="ticket-pin"><div class="ticket-pin-code">{{order.delivery_pin}}</div><div class="ticket-pin-hint">PIN de entrega. Dáselo al repartidor al recibir.</div></div>
          </template>
        </div>
        <div id="orderMap" class="order-map"></div>
        <div class="bill">
          <div v-for="item in order.orderitems" :key="item.id">
            <div class="bill-row"><span>{{item.quantity}}x {{item.name}}</span><span>{{Store.formatPrice(item.price * item.quantity)}}</span></div>
            <div v-if="item.order_item_addons && item.order_item_addons.length"><div v-for="a in item.order_item_addons" :key="a.id" class="bill-row sub"><span>+ {{a.addon_name}}</span><span>{{Store.formatPrice(a.addon_price)}}</span></div></div>
          </div>
          <div class="bill-row plain"><span>Subtotal</span><span>{{Store.formatPrice(order.sub_total || order.total)}}</span></div>
          <div class="bill-row"><span>Envío</span><span>{{Store.formatPrice(order.delivery_charge || 0)}}</span></div>
          <div v-if="order.restaurant_charge > 0" class="bill-row"><span>Cargo servicio</span><span>{{Store.formatPrice(order.restaurant_charge)}}</span></div>
          <div v-if="order.tax_amount > 0" class="bill-row"><span>Impuesto</span><span>{{Store.formatPrice(order.tax_amount)}}</span></div>
          <div v-if="order.coupon_amount > 0" class="bill-row"><span>Cupón</span><span class="neg">-{{Store.formatPrice(order.coupon_amount)}}</span></div>
          <div class="bill-row total"><span>Total</span><span>{{Store.formatPrice(order.total)}}</span></div>
        </div>
        <div class="pad-x">
          <div class="info-box"><div class="info-label">Comercio</div><div class="info-value">{{order.restaurant ? order.restaurant.name : '-'}}</div></div>
          <div class="info-box"><div class="info-label">Pago</div><div class="info-value">{{order.payment_mode || 'COD'}}</div></div>
          <div v-if="orderPickupAddress(order)" class="info-box"><div class="info-label">Dirección de la tienda para recoger</div><div class="info-value">{{orderPickupAddress(order)}}</div></div>
          <div v-if="orderAddressText(order)" class="info-box"><div class="info-label">Dirección</div><div class="info-value">{{orderAddressText(order)}}</div></div>
        </div>
        <div v-if="canCancel" class="pad"><button class="btn-primary btn-danger" @click="showCancelModal=true">Cancelar pedido</button></div>
        <div v-if="showCancelModal" class="modal-overlay" @click.self="closeCancelModal">
          <div class="modal-content" role="dialog" aria-modal="true">
            <div class="modal-title">Cancelar pedido</div>
            <p class="modal-text">¿Seguro que quieres cancelar este pedido? Esta acción no se puede deshacer.</p>
            <div class="modal-actions">
              <button class="btn-primary btn-danger" :disabled="cancelling" @click="cancelOrder">{{cancelling ? 'Cancelando' : 'Sí, cancelar pedido'}}</button>
              <button class="btn-secondary" :disabled="cancelling" @click="closeCancelModal">Volver</button>
            </div>
          </div>
        </div>
        <div v-if="canRate" class="pad"><button class="btn-primary" @click="$router.push('/rate/'+order.id)">Calificar pedido</button></div>
        <div v-if="order.rating" class="pad-x">
          <div class="info-box">
            <div class="info-label">Tu calificación del comercio</div>
            <div class="info-value rated-stars" :aria-label="Number(order.rating.rating_store) + ' de 5 estrellas'"><i v-for="s in 5" :key="'rs'+s" class="fas fa-star" :class="{on: s <= Number(order.rating.rating_store)}" aria-hidden="true"></i></div>
            <div v-if="order.rating.review_store" class="info-value mt-8">{{order.rating.review_store}}</div>
          </div>
          <div v-if="order.rating.reply" class="info-box">
            <div class="info-label"><i class="fas fa-reply" aria-hidden="true"></i> Respuesta de {{order.restaurant ? order.restaurant.name : 'la tienda'}}</div>
            <div class="info-value">{{order.rating.reply}}</div>
          </div>
        </div>
        <div v-if="isRunning && (pushState === 'default' || pushMsg)" class="pad-x mb-16">
          <div class="notice notice-info notice-action mb-0">
            <span class="grow">{{ pushMsg || 'Activa las notificaciones para enterarte cuando un repartidor tome tu pedido y cuando te escriba.' }}</span>
            <button type="button" class="btn-primary btn-sm" @click="enablePush">Activar</button>
          </div>
        </div>
        <div v-if="[3,4].includes(order.orderstatus_id)" class="pad-x mb-16">
          <div class="chat-title"><i class="fas fa-comments"></i> Chat con el repartidor</div>
          <div class="chat-box">
            <div v-if="!messages.length" class="chat-empty">Aún no hay mensajes</div>
            <div v-for="m in messages" :key="m.id" class="chat-msg" :class="{mine: m.sender_id==Store.user.id}">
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
  data() { return { showCancelModal: false, cancelling: false, order: null, loading: true, refreshInterval: null, map: null, deliveryMarker: null, routeLine: null, googleLoaded: false, messages: [], chatMsg: '', chatInterval: null, pushState: (window.PushNotifications && PushNotifications.getBrowserPermission()) || 'unsupported', pushMsg: '' }; },
  computed: {
    isRunning() { return this.order && [1,2,3,4,7,8,12,13].includes(this.order.orderstatus_id); },
    canCancel() { return this.order && [1,10].includes(this.order.orderstatus_id); },
    showPin() { return this.isRunning && !!this.order.delivery_pin && this.order.delivery_type != 2 && String(Store.settings.enableDeliveryPin) === 'true'; },
    canRate() { return this.order && this.order.orderstatus_id === 5 && !this.order.rating; }
  },
  async mounted() {
    await this.loadOrder();
    this.loadGoogleMaps();
    if (Store.isLoggedIn) PushNotifications.register(Store.user.id, Store.user.role || 'customer');
    this._onPushForeground = (ev) => {
      const d = (ev.detail && ev.detail.data) || {};
      if (!this.order || String(d.order_id) !== String(this.order.id)) return;
      if (d.type === 'chat') this.loadMessages(); else this.loadOrder();
    };
    window.addEventListener('app:push-foreground', this._onPushForeground);
    if (window.OrderRealtime) this._stopRealtime = OrderRealtime.watch([this.$route.params.id], () => this.loadOrder());
    if (this.isRunning) {
      this.refreshInterval = setInterval(() => this.loadOrder(), 20000);
      this.loadMessages();
      this.chatInterval = setInterval(() => this.loadMessages(), 20000);
      if (window.ChatRealtime && Store.isLoggedIn && this.order) this._stopChatRt = ChatRealtime.watch({ orderKey: this.order.unique_order_id || this.$route.params.id, role: 'customer', userId: Store.user.id, token: Store.user.auth_token, onMessage: (m) => this.addMessage(m) });
    }
  },
  beforeUnmount() { if (this._onSettingsReady) window.removeEventListener('app:settings-ready', this._onSettingsReady); if (this._stopChatRt) this._stopChatRt(); if (this._stopRealtime) this._stopRealtime(); if (this.refreshInterval) clearInterval(this.refreshInterval); if (this.chatInterval) clearInterval(this.chatInterval); if (this._onPushForeground) window.removeEventListener('app:push-foreground', this._onPushForeground); },
  methods: {
    async enablePush() {
      if (!window.PushNotifications || !Store.user) return;
      const r = await PushNotifications.enable(Store.user.id, Store.user.role || 'customer');
      this.pushState = PushNotifications.getBrowserPermission();
      this.pushMsg = r.ok ? '' : (r.reason === 'denied' ? 'Notificaciones bloqueadas en el navegador.' : 'No se pudieron activar las notificaciones.');
    },
    async loadOrder() {
      try {
        const res = await API.post('/update-user-info', { user_id: Store.user.id, token: Store.user.auth_token, unique_order_id: this.$route.params.id });
        if (res && res.running_order && res.running_order.unique_order_id === this.$route.params.id) { this.order = res.running_order; }
        else { const orders = await API.getOrders(Store.user.auth_token, Store.user.id); const list = orders.data || orders || []; this.order = list.find(o => o.unique_order_id === this.$route.params.id) || null; }
        if (this.googleLoaded && this.map) this.updateMap();
      } catch(e) {}
      this.loading = false;
    },
    loadGoogleMaps() {
      const apiKey = Store.settings.googleApiKey;
      if (!apiKey && !Object.keys(Store.settings).length) {
        if (!this._onSettingsReady) { this._onSettingsReady = () => { window.removeEventListener('app:settings-ready', this._onSettingsReady); this._onSettingsReady = null; this.loadGoogleMaps(); }; window.addEventListener('app:settings-ready', this._onSettingsReady); }
        return;
      }
      if (!apiKey) { console.error('[Maps] googleApiKey vacia: no llega desde /settings (revisar PUBLIC_SETTINGS_KEYS o ajustes admin)'); return; }
      if (window.google && window.google.maps) { google.maps.importLibrary('marker').then(() => { this.googleLoaded = true; this.$nextTick(() => this.initMap()); }); return; }
      const s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(apiKey) + '&loading=async&libraries=marker&callback=__gmapsLoaded';
      s.async = true;
      s.onerror = () => console.error('[Maps] No se pudo cargar maps.googleapis.com (CSP, red o bloqueador)');
      window.gm_authFailure = () => console.error('[Maps] gm_authFailure: clave invalida, API no habilitada o referrer no permitido');
      window.__gmapsLoaded = () => { this.googleLoaded = true; this.$nextTick(() => this.initMap()); };
      document.head.appendChild(s);
    },
    brandColor() { return getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#ff5722'; },
    mapDot(position, title, color, kind) {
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
      return Vue.markRaw(new google.maps.marker.AdvancedMarkerElement({ position, map: this.map, title, content: el }));
    },
    mapPoints() {
      const pts = [];
      const rest = this.order && this.order.restaurant;
      if (rest && isFinite(parseFloat(rest.latitude)) && isFinite(parseFloat(rest.longitude)) && rest.latitude !== null && rest.longitude !== null) pts.push({ lat: parseFloat(rest.latitude), lng: parseFloat(rest.longitude) });
      let loc = null;
      try { loc = this.order && this.order.location ? JSON.parse(this.order.location) : null; } catch(e) {}
      if (loc && Number(this.order.delivery_type) !== 2 && isFinite(parseFloat(loc.lat)) && isFinite(parseFloat(loc.lng))) pts.push({ lat: parseFloat(loc.lat), lng: parseFloat(loc.lng) });
      return pts;
    },
    fitMap(extra) {
      const pts = this.mapPoints();
      if (extra) pts.push(extra);
      if (!pts.length) return;
      if (pts.length === 1) { this.map.setCenter(pts[0]); this.map.setZoom(15); return; }
      const bounds = new google.maps.LatLngBounds();
      pts.forEach(p => bounds.extend(p));
      this.map.fitBounds(bounds, 50);
      google.maps.event.addListenerOnce(this.map, 'idle', () => { if (this.map.getZoom() > 16) this.map.setZoom(16); });
    },
    initMap() {
      if (!this.order || !window.google) return;
      const mapEl = document.getElementById('orderMap');
      if (!mapEl) return;
      const pts = this.mapPoints();
      this.map = Vue.markRaw(new google.maps.Map(mapEl, { zoom: 14, center: pts[0] || { lat: 0, lng: 0 }, mapId: Store.settings.googleMapId || 'DEMO_MAP_ID', disableDefaultUI: true, zoomControl: true }));
      const rest = this.order.restaurant;
      const hasStore = rest && rest.latitude !== null && rest.longitude !== null && isFinite(parseFloat(rest.latitude)) && isFinite(parseFloat(rest.longitude));
      if (hasStore) this.mapDot({ lat: parseFloat(rest.latitude), lng: parseFloat(rest.longitude) }, 'Tienda', 'var(--ink)', 'store');
      const dest = pts[hasStore ? 1 : 0];
      if (dest) this.mapDot(dest, 'Dirección de envío', 'var(--primary)', 'home');
      this.fitMap();
      this._mapFitted = true;
      this.updateMap();
    },
    async updateMap() {
      if (!this.map || !this.order || !window.google) return;
      if ([3, 4].includes(this.order.orderstatus_id)) {
        try {
          const gps = await API.post('/delivery/get-delivery-guy-gps-location', { token: Store.user.auth_token, order_id: this.order.id });
          if (gps && gps.delivery_lat && gps.delivery_long) {
            const pos = { lat: parseFloat(gps.delivery_lat), lng: parseFloat(gps.delivery_long) };
            if (this.deliveryMarker) { this.deliveryMarker.position = pos; }
            else { this.deliveryMarker = Vue.markRaw(new google.maps.marker.AdvancedMarkerElement({ position: pos, map: this.map, title: 'Repartidor', content: window.motoIcon(this.brandColor(), 'Repartidor') })); }
            // Draw route when picked up (status 4)
            if (this.order.orderstatus_id === 4) {
              let loc = null;
              try { loc = this.order.location ? JSON.parse(this.order.location) : null; } catch(e) {}
              if (loc) this.drawRoute(pos, { lat: loc.lat, lng: loc.lng });
            }
            if (!this._gpsFitted) { this._gpsFitted = true; this.fitMap(pos); }
          }
        } catch(e) {}
      }
    },
    drawRoute(origin, dest) {
      new google.maps.DirectionsService().route({ origin, destination: dest, travelMode: google.maps.TravelMode.DRIVING }, (result, status) => {
        if (status === 'OK') {
          if (this.routeLine) this.routeLine.setMap(null);
          this.routeLine = Vue.markRaw(new google.maps.Polyline({ path: result.routes[0].overview_path, strokeColor: this.brandColor(), strokeWeight: 4, strokeOpacity: 0.8, map: this.map }));
        }
      });
    },
    deliveryTypeLabel,
    orderAddressText,
    orderPickupAddress,
    statusText(id, readyAt) { if (id === 3 && readyAt) return 'Listo para recojo'; return {1:'Recibida',2:'Aceptado',3:'En camino',4:'En camino',5:'Entregado',6:'Cancelado',7:'Listo para recojo',8:'Pago pendiente',9:'Pago fallido',10:'Programado',11:'Confirmado',12:'En preparacion',13:'Listo para recojo',14:'Pedido recogido'}[id] || ''; },
    statusTone(id) { return OrderStatus.tone(id); },
    closeCancelModal() { if (!this.cancelling) this.showCancelModal = false; },
    async cancelOrder() { this.cancelling = true; try { await API.cancelOrder(Store.user.auth_token, Store.user.id, this.order.id); this.order.orderstatus_id = 6; } catch(e) {} this.cancelling = false; this.showCancelModal = false; },
    addMessage(m) { if (!m || this.messages.some((x) => String(x.id) === String(m.id))) return; this.messages = [...this.messages, m].sort((a, b) => Number(a.id) - Number(b.id)); },
    async loadMessages() { try { const res = await API.post('/conversation/chat', { token: Store.user.auth_token, order_id: this.order.id }); this.messages = Array.isArray(res) ? res : []; } catch(e) {} },
    async sendMessage() { if (!this.chatMsg.trim()) return; try { await API.post('/conversation/send', { token: Store.user.auth_token, order_id: this.order.id, message: this.chatMsg.trim() }); this.chatMsg = ''; await this.loadMessages(); } catch(e) {} },
    formatTime(d) { if (!d) return ''; return new Date(d).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }); }
  }
};

// ==================== 15. ADDRESSES ====================
// Carga Google Maps una sola vez (clave pública en Store.settings.googleApiKey). Rechaza con un mensaje legible.
let addressMapsPromise = null;
function loadAddressMaps() {
  if (addressMapsPromise) return addressMapsPromise;
  addressMapsPromise = new Promise((resolve, reject) => {
    const start = () => {
      const apiKey = Store.settings.googleApiKey;
      if (!apiKey) { reject(new Error('Mapa no disponible: falta la clave de Google Maps')); return; }
      if (window.google && window.google.maps) { google.maps.importLibrary('marker').then(resolve, reject); return; }
      const s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(apiKey) + '&loading=async&libraries=marker&callback=__addrGmapsLoaded';
      s.async = true;
      s.onerror = () => reject(new Error('No se pudo cargar Google Maps'));
      window.gm_authFailure = () => console.error('[Maps] gm_authFailure: clave invalida, API no habilitada o referrer no permitido');
      window.__addrGmapsLoaded = () => google.maps.importLibrary('marker').then(resolve, reject);
      document.head.appendChild(s);
    };
    if (Object.keys(Store.settings).length) start();
    else window.addEventListener('app:settings-ready', start, { once: true });
  }).catch((e) => { addressMapsPromise = null; throw e; });
  return addressMapsPromise;
}

const AddressesPage = {
  template: `
    <div class="page">
      <app-header title="Mis direcciones" :back="true"></app-header>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <template v-else>
        <div v-if="!addresses.length" class="empty-state compact"><div class="empty-title">Aún no tienes direcciones guardadas</div><p>Agrega una abajo para recibir tus pedidos donde estés.</p></div>
        <div v-for="a in addresses" :key="a.id" class="location-item" :class="{'is-default': a.id === defaultId}" role="button" tabindex="0" @click="setDefault(a)" @keyup.enter="setDefault(a)">
          <i class="fas fa-map-marker-alt"></i>
          <div class="grow">
            <div class="li-title">{{a.tag || ''}} {{a.house || ''}}</div>
            <div class="li-sub">{{a.address}}</div>
          </div>
          <button v-if="a.id !== defaultId" class="icon-btn icon-btn-danger" aria-label="Eliminar dirección" @click.stop="deleteAddr(a.id)"><i class="fas fa-trash"></i></button>
          <i v-else class="fas fa-check-circle is-on" aria-label="Dirección principal"></i>
        </div>
        <div class="pad">
          <div class="section-title flush">Agregar dirección</div>
          <form @submit.prevent="saveAddr">
            <button type="button" class="btn-secondary mb-8" :disabled="busy" @click="useMyLocation"><i class="fas fa-crosshairs"></i> Usar mi ubicación actual</button>
            <div v-show="mapReady">
              <div ref="addrMap" class="addr-map"></div>
              <div class="li-sub mb-8">Toca el mapa o arrastra el pin para fijar la ubicación exacta.</div>
            </div>
            <div v-if="mapNote" class="li-sub mb-8">{{mapNote}}</div>
            <div v-if="coords" class="hint-ok">{{coordsLabel}}. Si editas el texto, se buscará la ubicación de la nueva dirección.</div>
            <input :value="newAddr.address" @input="onAddressInput($event.target.value)" placeholder="Escribe tu dirección" aria-label="Dirección" required class="input mb-8">
            <template v-if="!coords">
              <div v-for="s in suggestions" :key="s.place_id" class="suggest" role="button" tabindex="0" @click="!busy && pickSuggestion(s)" @keyup.enter="!busy && pickSuggestion(s)">
                <i class="fas fa-map-marker-alt ic"></i>
                <div><div class="li-title">{{s.main_text || s.description}}</div><div v-if="s.secondary_text" class="li-sub">{{s.secondary_text}}</div></div>
              </div>
            </template>
            <div class="row mb-8">
              <input v-model="newAddr.house" placeholder="Casa/Depto" aria-label="Casa o departamento" class="input grow">
              <input v-model="newAddr.tag" placeholder="Nombre o referencia (ej. Casa de mamá, Oficina Juan)" aria-label="Nombre o referencia" maxlength="100" class="input grow">
            </div>
            <div v-if="error" role="alert" class="notice notice-danger">{{error}}</div>
            <button type="submit" class="btn-primary" :disabled="busy || !newAddr.address.trim()">{{saving ? 'Guardando' : 'Guardar'}}</button>
          </form>
        </div>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { addresses: [], loading: false, saving: false, defaultId: null, newAddr: { address: '', house: '', tag: '' }, coords: null, coordsLabel: '', suggestions: [], pending: 0, error: '', mapReady: false, mapNote: '' }; },
  computed: { busy() { return this.saving || this.pending > 0; } },
  async mounted() {
    if (!Store.isLoggedIn) return this.$router.push('/login');
    this.loading = true;
    this.defaultId = Store.user.default_address_id || null;
    try { this.addresses = await API.getAddresses(Store.user.id, Store.user.auth_token) || []; } catch(e) {}
    this.loading = false;
    await this.$nextTick();
    this.initMap();
  },
  beforeUnmount() { this._gone = true; clearTimeout(this._suggestTimer); },
  methods: {
    async initMap() {
      try {
        await loadAddressMaps();
        if (this._gone) return;
        this.mapReady = true;
        await this.$nextTick();
        const el = this.$refs.addrMap;
        if (!el) return;
        const loc = Store.location && AddressPin.pinCoordinates(Number(Store.location.lat), Number(Store.location.lng));
        this._map = Vue.markRaw(new google.maps.Map(el, { zoom: loc ? 15 : 11, center: loc || { lat: -12.0464, lng: -77.0428 }, mapId: Store.settings.googleMapId || 'DEMO_MAP_ID', disableDefaultUI: true, zoomControl: true, gestureHandling: 'cooperative' }));
        this._map.addListener('click', (e) => { if (e.latLng) this.pickPin(e.latLng.lat(), e.latLng.lng()); });
        this.syncPin(true);
      } catch (e) {
        this.mapReady = false;
        this.mapNote = String((e && e.message) || 'Mapa no disponible') + '. Puedes escribir la dirección, elegir una sugerencia o usar tu ubicación actual.';
      }
    },
    syncPin(center) {
      if (!this._map) return;
      const c = this.coords;
      if (!c) { if (this._pin) this._pin.map = null; return; }
      const pos = { lat: c.lat, lng: c.lng };
      if (!this._pin) {
        this._pin = Vue.markRaw(new google.maps.marker.AdvancedMarkerElement({ map: this._map, position: pos, gmpDraggable: true, title: 'Arrastra para ajustar' }));
        this._pin.addEventListener('gmp-dragend', () => {
          const p = this._pin.position;
          if (p) this.pickPin(typeof p.lat === 'function' ? p.lat() : p.lat, typeof p.lng === 'function' ? p.lng() : p.lng);
        });
      } else { this._pin.position = pos; this._pin.map = this._map; }
      if (center) { this._map.setCenter(pos); this._map.setZoom(17); }
    },
    onAddressInput(v) {
      this.newAddr.address = v;
      this.coords = null;
      this.coordsLabel = '';
      this.error = '';
      this.syncPin();
      clearTimeout(this._suggestTimer);
      const q = v.trim();
      if (q.length < 3) { this.suggestions = []; return; }
      this._suggestTimer = setTimeout(() => this.loadSuggestions(q), 400);
    },
    async loadSuggestions(q) {
      const near = Store.location;
      let list = [];
      let failure = '';
      try { const r = await API.addressSuggestions(q, near && near.lat, near && near.lng); list = Array.isArray(r) ? r : []; } catch(e) { failure = AddressPin.placesErrorText('No pude buscar direcciones', e); }
      if (this._gone || this.coords || this.newAddr.address.trim() !== q) return;
      this.suggestions = list;
      if (failure) this.error = failure;
    },
    async reverseGeocode(c) {
      try { const r = await API.coordinateToAddress(c.lat, c.lng); return typeof r === 'string' ? r : ''; } catch(e) { return ''; }
    },
    async pickSuggestion(s) {
      this.error = '';
      const origin = this.newAddr.address;
      const before = this.coords;
      this.pending++;
      try {
        let p = null;
        let failure = null;
        try { p = await API.placeCoordinates(s.place_id); } catch(e) { failure = e; }
        if (!AddressPin.isCurrentResult(origin, this.newAddr.address, before, this.coords)) return;
        const c = p && AddressPin.pinCoordinates(Number(p.latitude), Number(p.longitude));
        if (c) {
          this.coords = c;
          this.coordsLabel = 'Ubicación tomada de la sugerencia';
          this.newAddr.address = s.description;
          this.suggestions = [];
          this.syncPin(true);
        } else this.error = failure && failure.status ? AddressPin.placesErrorText('No pude ubicar esa sugerencia', failure) : 'No se pudo obtener la ubicación de esa sugerencia. Prueba con otra.';
      } finally { this.pending--; }
    },
    async pickPin(lat, lng) {
      const c = AddressPin.pinCoordinates(lat, lng);
      if (!c) { this.error = 'Ese punto no es una ubicación válida. Toca otro lugar del mapa.'; this.syncPin(); return; }
      this.error = '';
      this.coords = c;
      this.coordsLabel = 'Ubicación marcada en el mapa';
      this.suggestions = [];
      this.syncPin();
      const origin = this.newAddr.address;
      this.pending++;
      try {
        const found = await this.reverseGeocode(c);
        if (!AddressPin.isCurrentResult(origin, this.newAddr.address, c, this.coords)) return;
        const out = AddressPin.pinAddressOutcome(found, this.newAddr.address);
        this.newAddr.address = out.address;
        this.error = out.error;
      } finally { this.pending--; }
    },
    async useMyLocation() {
      this.error = '';
      const origin = this.newAddr.address;
      const before = this.coords;
      this.pending++;
      try {
        const pos = await window.obtenerPosicion();
        const c = AddressPin.pinCoordinates(pos.latitude, pos.longitude);
        if (!c) { this.error = 'No se pudo obtener una ubicación válida. Inténtalo de nuevo.'; return; }
        const found = (await this.reverseGeocode(c)).trim();
        if (!AddressPin.isCurrentResult(origin, this.newAddr.address, before, this.coords)) return;
        this.suggestions = [];
        if (found) {
          this.coords = c;
          this.coordsLabel = 'Ubicación GPS capturada';
          this.newAddr.address = found;
        } else {
          this.coords = null;
          this.coordsLabel = '';
          this.newAddr.address = '';
          this.error = 'No se pudo obtener la dirección de tu ubicación. Escríbela o elige una sugerencia.';
        }
        this.syncPin(true);
      } catch (e) {
        this.error = AddressPin.gpsErrorText(e);
      } finally { this.pending--; }
    },
    async setDefault(a) {
      try { await API.setDefaultAddress(Store.user.id, a.id, Store.user.auth_token); this.defaultId = a.id; Store.setLocation({ lat: parseFloat(a.latitude), lng: parseFloat(a.longitude), address: a.address }); } catch(e) {}
    },
    async deleteAddr(id) {
      if (!confirm('¿Eliminar dirección?')) return;
      try { await API.deleteAddress(Store.user.id, id, Store.user.auth_token); this.addresses = this.addresses.filter(a => a.id !== id); } catch(e) {}
    },
    async saveAddr() {
      const address = this.newAddr.address.trim();
      if (!address) return;
      this.saving = true;
      this.error = '';
      try {
        let c = this.coords;
        if (!c) {
          try { const r = await API.addressToCoordinate(address); c = r && AddressPin.pinCoordinates(Number(r.latitude), Number(r.longitude)); } catch(e) {}
        }
        if (!c) { this.error = 'No se pudo ubicar la dirección. Elige una sugerencia, marca el punto en el mapa o usa tu ubicación actual.'; return; }
        await API.saveAddress(Store.user.id, Store.user.auth_token, c.lat, c.lng, address, this.newAddr.house, this.newAddr.tag);
        this.newAddr = { address: '', house: '', tag: '' };
        this.coords = null;
        this.coordsLabel = '';
        this.suggestions = [];
        this.syncPin();
        this.addresses = await API.getAddresses(Store.user.id, Store.user.auth_token) || [];
      } catch(e) {
        this.error = (e && e.message) || 'No se pudo guardar la dirección.';
      } finally { this.saving = false; }
    }
  }
};

// ==================== 16. WALLET ====================
const WalletPage = {
  template: `
    <div class="page">
      <app-header title="Mi billetera" :back="true"></app-header>
      <div v-if="!Store.isLoggedIn" class="empty-state"><div class="empty-title">Inicia sesión para ver tu billetera</div><button class="btn-primary btn-inline" @click="$router.push('/login')">Iniciar sesión</button></div>
      <template v-else>
        <div class="wallet-card">
          <div class="wallet-label">Saldo disponible</div>
          <div class="wallet-amount">{{Store.formatPrice(balance)}}</div>
        </div>
        <div v-if="loading" class="loading"><div class="spinner"></div></div>
        <template v-else>
          <div class="section-title">Transacciones</div>
          <div v-if="!transactions.length" class="empty-state compact"><p>Aún no tienes transacciones</p></div>
          <div v-for="t in transactions" :key="t.id" class="tx-row">
            <div>
              <div class="li-title">{{t.meta ? (JSON.parse(t.meta).description || 'Transacción') : 'Transacción'}}</div>
              <div class="li-sub">{{formatDate(t.created_at)}}</div>
            </div>
            <div class="tx-amount" :class="t.type==='deposit'?'tx-in':'tx-out'">{{t.type==='deposit'?'+':'-'}}{{Store.formatPrice(t.amount)}}</div>
          </div>
        </template>
      </template>
    </div>`,
  components: { AppHeader },
  setup() { return { Store }; },
  data() { return { balance: 0, transactions: [], loading: false }; },
  async mounted() {
    if (!Store.isLoggedIn) return;
    this.loading = true;
    this.balance = Store.user.wallet_balance || 0;
    try {
      const res = await API.getWalletTransactions(Store.user.auth_token, Store.user.id);
      this.balance = parseFloat(res.balance) || 0;
      this.transactions = Array.isArray(res.transactions) ? res.transactions : [];
      Store.setUser({ ...Store.user, wallet_balance: this.balance });
    } catch(e) {}
    this.loading = false;
  },
  methods: { formatDate(d) { if (!d) return ''; return new Date(d).toLocaleDateString('es', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); } }
};

// ==================== 17. RATE ORDER ====================
const RateOrderPage = {
  template: `
    <div class="page">
      <app-header title="Calificar pedido" :back="true"></app-header>
      <div v-if="loading" class="loading"><div class="spinner"></div></div>
      <div v-else-if="!ratable" class="empty-state"><div class="empty-title">Este pedido ya fue calificado o aún no se puede calificar</div><p>Puedes ver tu calificación y la respuesta del comercio en el detalle del pedido.</p><button class="btn-primary btn-inline" @click="$router.push('/orders')">Ver mis pedidos</button></div>
      <div v-else class="form-pad center">
        <div class="auth-title mb-16">¿Cómo fue tu experiencia?</div>
        <div class="rate-block">
          <div class="li-sub mb-8">Comercio</div>
          <div class="rate-stars">
            <button v-for="s in 5" :key="'store'+s" type="button" class="star-btn" :class="{on: s<=storeRating}" :aria-label="s + ' de 5 estrellas para el comercio'" @click="storeRating=s"><i class="fas fa-star"></i></button>
          </div>
        </div>
        <div class="rate-block">
          <div class="li-sub mb-8">Repartidor</div>
          <div class="rate-stars">
            <button v-for="s in 5" :key="'del'+s" type="button" class="star-btn" :class="{on: s<=deliveryRating}" :aria-label="s + ' de 5 estrellas para el repartidor'" @click="deliveryRating=s"><i class="fas fa-star"></i></button>
          </div>
        </div>
        <textarea v-model="comment" placeholder="Comentario (opcional)" aria-label="Comentario" class="input mb-16"></textarea>
        <div v-if="success" role="status" class="notice notice-ok">Gracias por tu calificación</div>
        <div v-if="error" role="alert" class="notice notice-danger">{{error}}</div>
        <button class="btn-primary" @click="submit" :disabled="submitting || success">{{submitting ? 'Enviando' : 'Enviar calificación'}}</button>
      </div>
    </div>`,
  components: { AppHeader },
  data() { return { storeRating: 0, deliveryRating: 0, comment: '', submitting: false, success: false, error: '', loading: true, ratable: false }; },
  async mounted() {
    try { this.ratable = !!(Store.isLoggedIn && await API.getRatableOrder(Store.user.auth_token, this.$route.params.id)); } catch(e) { this.ratable = false; }
    this.loading = false;
  },
  beforeUnmount() { if (this._doneTimer) clearTimeout(this._doneTimer); },
  methods: {
    async submit() {
      if (!this.storeRating) return;
      this.submitting = true; this.error = '';
      try {
        await API.rateOrder(Store.user.auth_token, { order_id: this.$route.params.id, rating_store: this.storeRating, rating_delivery: this.deliveryRating, review_store: this.comment, review_delivery: '' });
        this.success = true;
        this._doneTimer = setTimeout(() => this.$router.push('/orders'), 2000);
      } catch(e) {
        if (e && e.status === 409) this.ratable = false;
        else this.error = (e && e.status && e.message) || 'No se pudo enviar la calificación';
      }
      this.submitting = false;
    }
  }
};
