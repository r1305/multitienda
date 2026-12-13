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
