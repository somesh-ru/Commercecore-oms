# CommerceCore — E-Commerce Order Processing & Inventory Management System

A full-stack, responsive **E-Commerce Order Processing and Inventory Management System** built with React, Tailwind CSS, Node.js, Express, MongoDB (Mongoose), JWT Authentication, Recharts, and Lucide React.

---

## Features

### Customer Module
- Account registration and JWT-secured login
- Storefront catalog with live stock indicators, category filters, search, price & availability filters, and sorting
- Product detail pages showing descriptions, prices, ratings, SKU, and real-time warehouse stock counts
- Persistent database-backed shopping cart (add, update quantity with stock cap validation, remove, clear)
- Out-of-stock ordering prevention & overselling protection
- Multi-method checkout (`Card`, `UPI`, `NetBanking`, `COD`) with optional failed-payment simulation
- Order history, online cancellation for `Pending` / `Confirmed` orders (with automatic stock restoration), and live visual order tracking timeline

### Admin Console (Seller Central)
- Separate role-protected admin dashboard (`/admin/login` → `/admin`)
- Analytics KPIs: Total Revenue, Total Orders, Pending Orders, Total Products, Total Customers, Low-Stock Alerts
- Interactive Recharts visualizations: Monthly Sales Revenue (Area Chart) and Revenue by Category (Bar Chart)
- Full CRUD for **Products** and **Categories**
- **Order Processing** workflow (`Pending → Confirmed → Processing → Shipped → Delivered / Cancelled`) with tracking number assignment & status notes
- **Inventory Management**: live stock table, low-stock & out-of-stock alerts, atomic stock adjustments (restock, manual adjustment, damaged write-off), and full `InventoryTransactions` audit ledger
- **Customer Directory**: order count, lifetime spend, order history drawer, and account status toggle
- **Reports**: Sales Report (date range filtering) and Stock Availability Report with cost/retail valuation and one-click CSV export

---

## MongoDB Collections

| Collection | Purpose |
| --- | --- |
| `users` | Customer & Admin accounts with bcrypt-hashed passwords |
| `categories` | Product departments & slugs |
| `products` | SKU catalog, pricing, stock levels, low-stock thresholds, sold counts |
| `carts` | Persistent per-user shopping carts |
| `orders` | Order items snapshot, totals, status lifecycle, status audit trail, tracking number |
| `payments` | Payment records linked to orders (`Card`, `UPI`, `NetBanking`, `COD`) |
| `inventorytransactions` | Immutable audit log for initial stock, restocks, order deductions, cancellations, and manual adjustments |

---

## Sample Login Credentials

| Role | Email | Password | Portal URL |
| --- | --- | --- | --- |
| **Admin** | `admin@commercecore.com` | `Admin@123` | `http://localhost:5173/admin/login` |
| **Customer** | `priya@example.com` | `Customer@123` | `http://localhost:5173/login` |
| **Customer** | `rahul@example.com` | `Customer@123` | `http://localhost:5173/login` |
| **Customer** | `ananya@example.com` | `Customer@123` | `http://localhost:5173/login` |

---

## Project Structure

```
ecommerce-oms/
├── backend/
│   ├── .env
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/db.js          # Connects to MONGODB_URI or auto-fallback mongodb-memory-server
│       ├── middleware/           # JWT auth, RBAC, validation & error handling
│       ├── models/               # 7 Mongoose collections
│       ├── routes/               # Auth, Categories, Products, Cart, Orders, Inventory, Customers, Analytics, Reports
│       ├── utils/                # Atomic stock reservation, rollback & seed scripts
│       ├── app.js
│       └── server.js
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js            # Proxies /api to http://localhost:5000
    └── src/
        ├── api/client.js         # Fetch client, formatters & CSV exporter
        ├── context/              # AuthContext, CartContext, ToastContext
        ├── components/           # Modal, ConfirmDialog, ResponsiveTable, StatusBadge, Layouts
        └── pages/
            ├── auth/             # LoginPage (Customer & Admin), RegisterPage
            ├── customer/         # Storefront, ProductDetail, Cart, Checkout, Orders, OrderTracking
            └── admin/            # Dashboard, Products, Categories, Orders, Inventory, Customers, Reports
```

---

## Running Locally

### 1. Start the Backend API (Terminal 1)
```bash
cd ecommerce-oms/backend
npm install
npm run dev
```
- Runs on `http://localhost:5000`
- Connects automatically to `MONGODB_URI` in `backend/.env` (default `mongodb://127.0.0.1:27017/ecommerce_oms`).
- If no local MongoDB daemon is running and `ENABLE_MEMORY_DB_FALLBACK=true`, it automatically starts an embedded MongoDB engine (`mongodb-memory-server`) and seeds realistic sample data on startup.
- To reset & re-seed a local/Atlas MongoDB database manually:
  ```bash
  npm run seed -- --force
  ```

### 2. Start the Frontend App (Terminal 2)
```bash
cd ecommerce-oms/frontend
npm install
npm run dev
```
- Runs on `http://localhost:5173` (with `/api` proxied to `http://localhost:5000`).

### 3. Production Build Check
```bash
cd ecommerce-oms/frontend
npm run build
```
