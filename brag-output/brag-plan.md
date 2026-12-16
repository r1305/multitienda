# Multitienda - plan del video

Angulo: un solo pedido recorre tres pantallas reales (cliente, tienda, repartidor): "Pides. Suena. Llega."
Tono: default (punchy, juguetón, limpio). Formato 1920x1080, 30 fps, 20.0 s (600 frames). Tempo 120 BPM, cada corte en un pulso (0.5 s).

Que es: marketplace de comercios locales (Node.js + Express + MySQL) con web de cliente, panel de tienda web y apps Android de cliente y repartidor. Corre en cPanel.
Para quien: comercios que reparten, sus clientes y sus repartidores.
Diferencial: el mismo pedido se ve en las tres pantallas con estado en vivo y PIN de entrega.

## Identidad visual (del proyecto)
Hojas reales `public/app/css/app.css` y `store-owner.css` copiadas a `work/css/` (tokens: naranja #ff5722, tinta #2a2926, papel #f4f3f0, acento tienda #c9400f), Font Awesome local, tipografia de sistema. Marcado de componentes copiado de `pages.js`, `store-owner.js` y `delivery.js` (HomePage, CheckoutPage, OrderDetailPage, dashboard de tienda con "Pedido nuevo por aceptar", DeliveryOrderDetailPage con modal "PIN de entrega").

## Datos ficticios (sustituyen cualquier dato real)
Comercios Panaderia La Espiga, Cafe Mirador, Sabor Norteno; pedido #K7M2Q9; direccion Calle Las Palmeras 245; PIN 4829; precios S/ 15.00, 16.00, 4.00, 35.00; ganancias S/ 212.50. Nada procede de la BD, .env, claves ni URLs internas. Imagenes de comercio sustituidas por iconos Font Awesome (no se uso ninguna foto del repo). No se muestra el mapa de Google del detalle de pedido.

## Storyboard (20.0 s)
| t | Escena | Contenido |
|---|---|---|
| 0.0-1.0 | Gancho | "Pides." + tarjeta real de comercio |
| 1.0-2.0 | Gancho | "Suena." + tarjeta "Pedido nuevo por aceptar" |
| 2.0-3.0 | Gancho | "Llega." + ticket "Entregado" |
| 3.0-7.0 | Cliente | "Los comercios que reparten cerca." Home (Delivery/Recoger), carrito, Pago, "Confirmar pedido", ticket "Recibida" con PIN |
| 7.0-10.5 | Tienda | "Suena en la tienda." El panel recibe el pedido (campana), clic en "Aceptar pedido", "Pedido aceptado" |
| 10.5-16.5 | Repartidor | "Un repartidor lo lleva." Aceptar -> Recogido -> Marcar como entregado -> PIN 4829; el ticket del cliente pasa Aceptado -> En camino -> Entregado |
| 16.5-20.0 | Cierre | "Multitienda." / "Cliente, tienda y repartidor en el mismo pedido." / Web, Apps Android, Node.js + MySQL en tu cPanel |

Transiciones: barrido de tinta (3.0-3.45 y 16.05-16.5), paneo de camara (7.0-7.55, 10.5-11.1), texto saliente antes del entrante.

## Sonido
120 BPM en Do mayor / La menor (Am-F-C-G). Pad, bajo, arpegio, bombo/hat/palmada desde 3.0; efectos en la misma rejilla: ticks de toque, campana en 1.0 y 7.5 (aviso de tienda), carillones en 2.0, 9.25 y 15.125, whooshes de paneo, riser y golpe en 3.0 y 16.5. Reverb compartida. Mezcla -16.7 LUFS, pico -1.4 dBTP.

## Poster
`brag.jpg` = frame t=15.8 s, tambien frame 0 del mp4.
