const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const ejs = require('ejs');

const esc = require('../src/helpers/escapeHtml');
const views = path.join(__dirname, '..', 'views', 'admin');
const common = { settings: {}, esc, user: { name: 'a' }, success: null, error: null, appBase: '' };
const categories = [{ id: 1, name: 'Pizzas' }, { id: 2, name: 'Bebidas' }];
const sliders = [
  { id: 10, name: 'Promo uno', image: '/uploads/a.png', restaurant_category_id: 2, slides: [] },
  { id: 11, name: 'Promo dos', image: '/uploads/b.png', restaurant_category_id: null, slides: [] },
];

test('sliders: agrupa por categoria, omite categorias vacias y ofrece el selector', async () => {
  const html = await ejs.renderFile(path.join(views, 'sliders.ejs'), { ...common, sliders, categories, stores: [], count: 2 });
  assert.ok(html.indexOf('Bebidas <span') < html.indexOf('Promo uno'));
  assert.ok(html.indexOf('Promo uno') < html.indexOf('Sin categoría <span'));
  assert.ok(html.indexOf('Sin categoría <span') < html.indexOf('Promo dos'));
  assert.ok(!html.includes('Pizzas <span'));
  assert.ok(html.includes('name="restaurant_category_id"'));
});

test('sliders: el formulario de edicion marca la categoria actual', async () => {
  const html = await ejs.renderFile(path.join(views, 'sliders.ejs'), { ...common, sliders, categories, stores: [], count: 2, editSlider: sliders[0] });
  assert.match(html, /<option value="2" selected>Bebidas<\/option>/);
});

test('sliders: sin categorias ni columna el listado sigue renderizando', async () => {
  const html = await ejs.renderFile(path.join(views, 'sliders.ejs'), { ...common, sliders: [{ id: 5, name: 'Viejo', slides: [] }], stores: [], count: 1 });
  assert.ok(html.includes('Sin categoría <span'));
  assert.ok(html.includes('Viejo'));
});

test('categorias de slider: muestra los sliders asignados y escapa nombres', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const html = await ejs.renderFile(path.join(views, 'categorySlider.ejs'), {
    ...common, categories: [{ id: 2, name: 'Bebidas', is_active: 1 }, { id: 1, name: 'Pizzas', is_active: 1 }],
    sliders: [{ id: 10, name: evil, restaurant_category_id: 2 }],
  });
  assert.ok(!html.includes(evil));
  assert.ok(html.includes('/admin/slider/edit/10'));
  assert.ok(html.includes('<th>Sliders</th>'));
});

test('sliders: un slider es una imagen con destino; sin formulario de slides y con aviso solo si hay heredados', async () => {
  const withLegacy = [{ id: 10, name: 'Promo', image: '/uploads/a.png', url: '/store/pizza', restaurant_category_id: null, slides: [{ id: 4, name: '<b>x</b>', image: '/uploads/s.png' }] }];
  let html = await ejs.renderFile(path.join(views, 'sliders.ejs'), { ...common, sliders: withLegacy, categories, stores: [], count: 1 });
  assert.ok(!html.includes('/slide/create'));
  assert.ok(html.includes('Destino: /store/pizza'));
  assert.ok(html.includes('/admin/slider/10/slide/delete/4'));
  assert.ok(html.includes('Slides heredados'));
  assert.ok(!html.includes('<b>x</b>'));
  html = await ejs.renderFile(path.join(views, 'sliders.ejs'), { ...common, sliders, categories, stores: [], count: 2 });
  assert.ok(!html.includes('Slides heredados'));
  assert.ok(!html.includes('/slide/'));
});

test('inicio web: los sliders se ubican por position_id y toman el tamaño de size', () => {
  const fs = require('fs');
  const vm = require('vm');
  const src = fs.readFileSync(path.join(__dirname, '../public/app/js/pages.js'), 'utf8');
  const ctx = { window: {}, localStorage: { getItem: () => null } };
  vm.createContext(ctx);
  assert.throws(() => vm.runInContext(src, ctx), /is not defined/);
  assert.deepStrictEqual([0, 1, 2, '1', '2', null, undefined, 7].map((p) => ctx.sliderPosition({ position_id: p })), [0, 1, 2, 1, 2, 0, 0, 0]);
  assert.deepStrictEqual(['0', '1', '2', 1, 2, null].map((z) => ctx.sliderSizeClass({ size: z })), ['', 'is-small', 'is-large', 'is-small', 'is-large', '']);
  for (const pos of [0, 1, 2]) assert.match(src, new RegExp(`<promo-slider-row :items="slidersAt\\(${pos}\\)"`));
});

test('promo-slider: Top y Bottom van a zonas distintas y los slides heredados siguen al padre', async () => {
  const fs = require('fs');
  const vm = require('vm');
  const modelsFile = require.resolve(path.join(__dirname, '..', 'src/models'));
  const sliderRows = [{ id: 1, image: '/t.png', position_id: 1 }, { id: 2, image: '/b.png', position_id: 2 }];
  const sequelize = { async query(sql) {
    if (/FROM promo_sliders WHERE/.test(sql)) return [sliderRows];
    if (/JOIN promo_sliders/.test(sql)) return [[{ id: 9, image: '/s.png', promo_slider_id: 2, position_id: 2, size: null }]];
    return [[]];
  } };
  require.cache[modelsFile] = { id: modelsFile, filename: modelsFile, loaded: true, exports: { sequelize } };
  const misc = require('../src/controllers/miscControllers');
  let body;
  await misc.promoSlider({ body: {} }, { json(b) { body = b; }, status() { return this; } });
  const ctx = { window: {}, localStorage: { getItem: () => null } };
  vm.createContext(ctx);
  assert.throws(() => vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app/js/pages.js'), 'utf8'), ctx), /is not defined/);
  const at = (pos) => body.filter((s) => ctx.sliderPosition(s) === pos).map((s) => s.image);
  assert.deepStrictEqual(at(0), []);
  assert.deepStrictEqual(at(1), ['/t.png']);
  assert.deepStrictEqual(at(2), ['/b.png', '/s.png']);
});
