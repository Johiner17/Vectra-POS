# Vectra POS — Contexto del Proyecto y Guía de Navegación

> **Propósito de este README:** Servir como documento de contexto integral tanto para desarrolladores como para **modelos de inteligencia artificial**, detallando el estado actual del proyecto, su arquitectura real (PWA local-first + backend opcional), convenciones técnicas y el mapa exacto de carpetas y archivos.

---

## 1. Resumen Ejecutivo y Estado Actual

**Vectra POS** es un sistema punto de venta **offline-first / local-first** diseñado para comercios en Venezuela, con soporte multimoneda (**USD / Bs.**), cálculo automático mediante **tasa BCV**, inventario con **Kardex**, reportería, personalización visual del catálogo, respaldos portables y activación mediante **licencias offline**.

### Arquitectura actual real
Aunque el proyecto nació con un backend Express + SQLite, actualmente el **frontend funciona de manera autónoma como una PWA (Progressive Web App)** instalable en PC, tablets y teléfonos:

1. **Frontend (`frontend/`) — Núcleo activo (PWA Local-First):**
   - Construido con **React 18 + Vite 5 + `vite-plugin-pwa`**.
   - **Base de datos local en el navegador:** usa **IndexedDB mediante Dexie.js** (`frontend/src/services/db.js`, DB `VectraPOS`, versión 3). Los datos viven en el dispositivo donde se usa la app (no hay sincronización automática multi-dispositivo).
   - **Sincronización de Tasa BCV:** consulta APIs públicas (`ve.dolarapi.com` y respaldo `open.er-api.com`) con estrategia `NetworkFirst` cacheada por Workbox, además de registro manual.
   - **Licenciamiento Offline (`LicenseGate`):** bloquea la app hasta ingresar un código válido generado con `scripts/generar-licencia.mjs` o `scripts/generador-licencias.html` (firma SHA-256 en JS puro ligada al nombre del negocio).
   - **Backups portables:** exportación/importación completa de IndexedDB + personalización en JSON o `.txt` (compatible con Web Share API en Android/iOS).
   - **Despliegue:** configurado para SPA en Vercel (`frontend/vercel.json`) y Netlify (`frontend/public/_redirects`).

2. **Backend (`backend/`) — API REST + SQLite:**
   - Servidor **Node.js + Express** (`port 3000`, `0.0.0.0`) con **SQLite** (`sqlite3` + `sqlite`), autenticación JWT, roles (`admin`, `supervisor`, `cajero`), `decimal.js` y módulos de hardware (`ThermalPrinter.js`, `BarcodeScanner.js`, `Scale.js`).
   - El frontend incluye `axiosConfig.js` y lógica de semilla inicial opcional desde backend en repositorios, pero la operación diaria del POS corre directamente sobre **Dexie (IndexedDB)**.

---

## 2. Mapa de Estructura de Carpetas y Archivos

```text
Vectra POS/
├── README.md                              # Este documento de contexto y navegación
├── package-lock.json
├── docs/                                  # Documentación técnica de diseño
│   ├── ARCHITECTURE.md                    # Arquitectura general del sistema
│   ├── MULTIMONEDA.md                     # Reglas de cálculo USD/Bs y centavos
│   └── EJEMPLO_VENTA_COMPLETA.md          # Ejemplo detallado de flujo de venta
├── scripts/                               # Utilidades independientes
│   ├── generar-licencia.mjs               # CLI Node.js para generar licencias offline
│   └── generador-licencias.html           # Generador visual HTML de licencias
├── frontend/                              # Aplicación PWA React + Vite (Núcleo principal)
│   ├── index.html                         # HTML raíz (carga fuentes como Plus Jakarta Sans)
│   ├── package.json                       # Scripts y dependencias frontend
│   ├── vite.config.js                     # Config Vite, proxy /api y VitePWA (Workbox)
│   ├── vercel.json                        # Rewrites SPA para Vercel
│   ├── public/
│   │   ├── _redirects                     # Rewrites SPA para Netlify
│   │   └── icons/                         # Íconos PWA (icon.svg, 192, 512, maskable)
│   └── src/
│       ├── main.jsx                       # Punto de entrada React
│       ├── App.jsx                        # Router principal, Toaster, PwaUpdateBanner, LicenseGate
│       ├── index.css                      # Estilos globales
│       ├── hooks/
│       │   └── useIsMobile.js             # Hook responsive (< 768px)
│       ├── utils/
│       │   ├── axiosConfig.js             # Cliente Axios configurado (para backend opcional)
│       │   └── formatters.js              # Formateadores de moneda, Bs, fechas, etc.
│       ├── services/                      # Capa de datos local (IndexedDB/Dexie) y lógica
│       │   ├── db.js                      # Esquema Dexie 'VectraPOS' v1-v3
│       │   ├── productRepository.js       # CRUD productos, búsqueda, control de stock/ilimitado
│       │   ├── saleRepository.js          # Procesamiento de ventas, historial, estadísticas
│       │   ├── currencyRepository.js      # Tasa BCV actual, historial y auto-sync online
│       │   ├── settingsRepository.js      # Configuración de negocio e impuestos en IndexedDB
│       │   ├── backupService.js           # Exportar/Importar/Compartir backups (.json / .txt)
│       │   └── licenseService.js          # Validación SHA-256 offline de licencias
│       ├── components/                    # Componentes reutilizables y modales
│       │   ├── Layout.jsx                 # Sidebar desktop, bottom-nav móvil y auto-sync BCV
│       │   ├── LicenseGate.jsx            # Pantalla de activación de licencia
│       │   ├── PwaUpdateBanner.jsx        # Aviso de nueva versión disponible del Service Worker
│       │   ├── StatCard.jsx               # Tarjeta KPI reutilizable
│       │   ├── CheckoutModal.jsx          # Modal de cobro (método único, Pago Mixto, vuelto)
│       │   ├── ProductModal.jsx           # Modal lineal de creación/edición de producto e imagen
│       │   ├── StockAdjustmentModal.jsx   # Modal para entradas/salidas/ajustes de stock
│       │   └── KardexModal.jsx            # Modal con historial de movimientos de un producto
│       └── pages/                         # Vistas principales (rutas en App.jsx)
│           ├── POS.jsx                    # Punto de venta: catálogo, carrito, barra flotante móvil
│           ├── Dashboard.jsx              # Resumen general del negocio
│           ├── Inventory.jsx              # Inventario (tarjetas en móvil, botón + Nuevo flotante)
│           ├── Sales.jsx                  # Historial de ventas y modal de detalle (filas clickeables)
│           ├── Reports.jsx                # Reportería, gráficos Recharts y rendimiento de catálogo
│           ├── CurrencyPage.jsx           # Gestión de tasa BCV y gráfico de historial
│           ├── Settings.jsx               # Datos del negocio, backups y licencia
│           ├── Customization.jsx          # Personalización visual de tarjetas/ícono por defecto del POS
│           └── Login.jsx                  # Vista legacy de login (actualmente /login redirige a /pos)
└── backend/                               # Servidor API REST Express + SQLite
    ├── package.json                       # Scripts (start, dev, test, init-db) y dependencias
    ├── .env.example                       # Plantilla de variables de entorno
    ├── data/
    │   └── vectra_pos.db                  # Base de datos SQLite
    └── src/
        ├── server.js                      # Entrada Express, middlewares, arranque SQLite y BcvSync
        ├── config/
        │   └── config.js                  # Configuración general del backend
        ├── database/
        │   ├── database.js                # Gestor de conexión async SQLite
        │   ├── schema.sql                 # Esquema relacional completo
        │   ├── init.js                    # Script de inicialización de BD y admin por defecto
        │   ├── debug_db.js                # Utilidad de depuración de BD
        │   ├── fix_admin.js               # Script de reparación de usuario admin
        │   └── fix_setup.js               # Script de reparación de setup inicial
        ├── routes/
        │   └── routes.js                  # Definición de endpoints /api/* (públicos y JWT)
        ├── middleware/
        │   ├── authMiddleware.js          # Verificación de token JWT
        │   ├── roleMiddleware.js          # Control de permisos (admin, supervisor, cajero)
        │   └── errorMiddleware.js         # Manejador centralizado de errores
        ├── controllers/                   # Controladores HTTP
        │   ├── AuthController.js
        │   ├── CajaController.js
        │   ├── ConfigController.js
        │   ├── CurrencyController.js
        │   ├── DashboardController.js
        │   ├── InventoryController.js
        │   ├── ProductController.js
        │   ├── ReportController.js
        │   └── SaleController.js
        ├── services/                      # Lógica de negocio backend
        │   ├── AuthService.js
        │   ├── BcvSyncService.js          # Sincronización automática periódica de tasa BCV
        │   ├── ConfigService.js
        │   ├── CurrencyService.js
        │   ├── InventoryService.js
        │   └── SaleService.js
        ├── repositories/                  # Acceso a datos SQLite
        │   ├── ExchangeRateRepository.js
        │   ├── InventoryRepository.js
        │   ├── ProductRepository.js
        │   └── SaleRepository.js
        ├── hardware/                      # Integración de hardware local
        │   ├── BarcodeScanner.js
        │   ├── Scale.js
        │   └── ThermalPrinter.js
        └── utils/
            └── currencyUtils.js           # Utilidades de conversión y precisión monetaria
```

---

## 3. Guía Rápida de Búsqueda por Funcionalidad (Para IA)

Si necesitas localizar rápidamente dónde vive una funcionalidad para leerla o modificarla:

| Área / Funcionalidad | Archivos principales donde buscar |
| :--- | :--- |
| **Rutas y estructura general de la App** | `frontend/src/App.jsx`, `frontend/src/components/Layout.jsx` |
| **Pantalla de Punto de Venta (POS)** | `frontend/src/pages/POS.jsx` |
| **Modal de Cobro y Pago Mixto** | `frontend/src/components/CheckoutModal.jsx` |
| **Productos, imágenes y stock ilimitado** | `frontend/src/pages/Inventory.jsx`, `frontend/src/components/ProductModal.jsx`, `frontend/src/services/productRepository.js` |
| **Ajustes de stock y Kardex** | `frontend/src/components/StockAdjustmentModal.jsx`, `frontend/src/components/KardexModal.jsx` |
| **Historial y detalle de ventas** | `frontend/src/pages/Sales.jsx`, `frontend/src/services/saleRepository.js` |
| **Reportería y rendimiento de catálogo** | `frontend/src/pages/Reports.jsx`, `frontend/src/services/saleRepository.js` |
| **Tasa BCV y multimoneda** | `frontend/src/pages/CurrencyPage.jsx`, `frontend/src/services/currencyRepository.js`, `frontend/src/utils/formatters.js` |
| **Personalización visual del POS** | `frontend/src/pages/Customization.jsx`, `frontend/src/services/backupService.js` (`CUSTOMIZATION_KEYS`) |
| **Backups (exportar/importar/compartir)** | `frontend/src/pages/Settings.jsx`, `frontend/src/services/backupService.js` |
| **Licencias offline** | `frontend/src/services/licenseService.js`, `frontend/src/components/LicenseGate.jsx`, `scripts/generar-licencia.mjs`, `scripts/generador-licencias.html` |
| **Esquema IndexedDB (Dexie)** | `frontend/src/services/db.js` |
| **API Backend / SQLite / Hardware** | `backend/src/routes/routes.js`, `backend/src/server.js`, `backend/src/database/schema.sql` |

---

## 4. Convenciones Técnicas Importantes

1. **Precisión monetaria en centavos:** Tanto en IndexedDB (`db.js`) como en la lógica de ventas, los importes se almacenan en **centavos enteros** para evitar errores de punto flotante.
2. **Tasa BCV histórica inmutable:** Cada venta guarda su propia `tasa_bcv_usada` al momento de cobrarse, de modo que cambios futuros de la tasa no alteren reportes ni ventas pasadas.
3. **Fechas en hora local:** En `saleRepository.js` las claves diarias (`YYYY-MM-DD`), horarias y mensuales se calculan en hora local (ej. Venezuela UTC-4) para evitar desfases nocturnos respecto a UTC.
4. **Etiqueta unificada "Pago Móvil":** En ventas, detalles y reportes, el método de pago en bolívares por transferencia/pago móvil debe mostrarse consistentemente como **"Pago Móvil"** (no mezclar con "Transferencia Bs").
5. **Productos con stock ilimitado:** Los productos sin control de stock no deben reportarse como "Sin stock" cuando su stock es 0; en reportería (`Reports.jsx`) muestran el badge **"Ilimitado"**.
6. **Estilo UI y Responsividad:**
   - La mayoría de los componentes usan **objetos de estilo inline** en JSX junto con clases puntuales en `index.css` y tipografía **Plus Jakarta Sans** en títulos principales.
   - La detección móvil se maneja con `useIsMobile` (`window.innerWidth < 768`).
   - En móvil (`Sales.jsx`, `Inventory.jsx`, `POS.jsx`, `Customization.jsx`), se evitan botones redundantes de navegación "volver" en encabezados (por consistencia con la navegación inferior y botón atrás del sistema) y se priorizan tarjetas/filas clickeables sin scroll horizontal.
7. **Licencias offline:**
   - Formato: `VPOS-<PERM|YYYYMMDD>-<8_HEX_SHA256>`.
   - Implementado con SHA-256 puro en JS (`licenseService.js`) para que funcione también en contextos no HTTPS (ej. red local `http://192.168.x.x`), sin depender de `crypto.subtle`.

---

## 5. Instalación, Scripts y Comandos

### Frontend (PWA)
```bash
cd "c:\proyectos\Vectra POS\frontend"
npm install
npm run dev      # Servidor desarrollo Vite en http://localhost:5173 (host: true)
npm run build    # Compilación de producción en frontend/dist/
npm run lint     # Linter ESLint
npm run preview  # Vista previa del build
```
> **Nota:** `frontend/dist/index.html` fue removido del tracking de Git para evitar conflictos con builds locales.

### Backend (Opcional / API SQLite)
```bash
cd "c:\proyectos\Vectra POS\backend"
npm install
copy .env.example .env
npm run init-db  # Inicializa SQLite y usuario admin por defecto (admin / admin123)
npm start        # Inicia Express en http://0.0.0.0:3000
npm run dev      # Inicia con nodemon
npm test         # Ejecuta pruebas con Jest
```

### Generación de Licencias
```bash
# Licencia permanente
node scripts/generar-licencia.mjs "Nombre del Negocio" PERM

# Licencia con fecha de expiración
node scripts/generar-licencia.mjs "Nombre del Negocio" 2026-12-31
```
También se puede abrir `scripts/generador-licencias.html` directamente en cualquier navegador.

---

## 6. Estado Reciente del Desarrollo

Cambios recientes implementados en el repositorio (referencia de commits recientes):
- **POS y Personalización:** Rediseño de catálogo POS con header de tasa, steppers inline y barra flotante; logo Vectra en header; rediseño de `Customization.jsx` (sin botón de volver en el encabezado).
- **Cobro (`CheckoutModal.jsx`):** Mejora intuitiva del flujo de **Pago Mixto** (cálculo visual claro de cobertura y saldo restante). *Nota: `CheckoutModal.jsx` tiene actualmente cambios locales sin commitear en el working tree respecto al rediseño del header.*
- **Ventas y Reportería:** Etiqueta unificada **"Pago Móvil"** en detalle de ventas y reportes; filas de ventas completamente clickeables en móvil sin scroll horizontal; badge **"Ilimitado"** en `Reports.jsx` para productos sin control de stock.
- **Inventario (`ProductModal.jsx` / `Inventory.jsx`):** Listado en tarjetas con botón `+ Nuevo` flotante en móvil y rediseño lineal de `ProductModal.jsx`.
- **Tasa BCV y Backups:** Rediseño de `CurrencyPage.jsx` con gráfico de área; exportación de backups como `.txt` (`text/plain`) para compatibilidad con Web Share API en Android/iOS.
