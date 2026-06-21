# Mini Odoo — Lightweight ERP System

A self-built, Odoo-inspired ERP web application covering the core business loop of a small company: **Sales → Purchase → CRM → Inventory → Invoicing**, with a live analytics dashboard on top.

Built from scratch with **Flask + PostgreSQL + vanilla JavaScript** to deeply understand the mechanics behind enterprise resource planning systems before working with the real thing.

> 🎯 Built as a learning project ahead of an application to **Odoo's R&D team**, to demonstrate practical understanding of ERP data flows, relational schema design, and full-stack problem solving.

---

## 📸 Screenshots

| Dashboard | Sales | Purchase |
|---|---|---|
| ![Dashboard](screenshots/dashboard.jpg) | ![Sales](screenshots/sales.jpg) | ![Purchase](screenshots/purchase.jpg) |

| CRM Pipeline | Inventory | Customers |
|---|---|---|
| ![CRM Pipeline](screenshots/crm.jpg) | ![Inventory](screenshots/inventory.jpg) | ![Customers](screenshots/customers.jpg) |

---

## ✨ Features

### 📊 Dashboard
- Real-time KPIs: total revenue, order count, average order value, customer count
- Next-month revenue forecast using a scikit-learn Linear Regression model
- Monthly sales trend (area chart) and customer distribution by country (pie chart), rendered with Plotly.js
- Recent transactions & top-selling products widgets

### 🛍️ Sales
- Server-side search, status filters, date-range filters, and group-by (customer / date)
- Order detail side panel with full line items, customer info, and status history
- Order lifecycle: Draft → Confirmed → Invoiced → Cancelled, with automatic stock deduction on creation and restock on cancellation
- Bulk validation and CSV export for selected orders
- Invoicing workflow: generate sequential invoice numbers, mark as paid, view invoice

### 📦 Purchase
- Vendor purchase order management with RFQ → Confirmed → Received workflow
- Stock is automatically **increased** when a purchase order is received — closes the loop with the Sales module's stock deduction
- Same invoicing workflow as Sales (shared `invoices` table, polymorphic by `type`)
- Batch confirm, CSV export, vendor/date grouping

### 🎯 CRM Pipeline
- Kanban board (New → Qualified → Proposal → Won / Lost) with native HTML5 drag-and-drop
- One-click **"Convert to Sale"**: automatically matches or creates the customer in `res_partner` and generates a draft Sales Order — single atomic transaction, no orphaned records
- Search, stage filtering, and sort-by-value per column

### 🏭 Inventory
- SKU-based (`default_code`) stock lookups — not product name, to avoid ambiguity
- Full stock movement audit log (`stock_move`) — every manual adjustment is logged with type, quantity, and reference
- Negative-stock guard on manual stock-out adjustments
- Low-stock / out-of-stock visual indicators and summary KPIs

### 👥 Customers
- Searchable, sortable, paginated customer directory
- Quick-add modal for new customers

### 🔐 Authentication
- Session-based login, environment-configured credentials
- Route-level protection via a `@login_required` decorator applied across all pages and API endpoints

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python, Flask |
| Database | PostgreSQL, SQLAlchemy (Core queries + ORM models) |
| Frontend | HTML5, CSS3, vanilla JavaScript — no framework, by design |
| Data Viz | Plotly.js |
| Machine Learning | scikit-learn (Linear Regression for revenue forecasting) |
| Config | python-dotenv (no hardcoded secrets) |
| Testing | unittest |

---

## 📂 Project Structure

```
mini-odoo/
├── app.py                  # Flask app, routes, business logic
├── models.py                # SQLAlchemy ORM model definitions
├── data_loader.py           # Loads raw transaction data into PostgreSQL
├── train_model.py           # Trains the revenue forecasting model
├── test_app.py               # Unit tests (auth flow, route protection)
├── requirements.txt
├── .env.example              # Environment variable template (DB url, secret key)
├── migrations/
│   ├── migrate_crm.sql
│   └── migrate_invoices.sql
├── templates/
│   ├── dashboard.html
│   ├── sales.html
│   ├── purchase.html
│   ├── crm.html
│   ├── inventory.html
│   ├── customers.html
│   ├── invoices.html
│   └── login.html
└── static/
    ├── css/
    │   └── style.css
    └── js/
        ├── script.js         # Sales
        ├── purchase.js
        ├── crm.js
        ├── inventory.js
        ├── customers.js
        └── common.js         # Shared UI components (profile menu, toasts)
```

---

## 🚀 Getting Started

### Prerequisites
- Python 3.10+
- PostgreSQL 14+

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/Lenonyy/mini-odoo.git
cd mini-odoo

# 2. Create a virtual environment
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure environment variables
cp .env.example .env
# then edit .env with your own DATABASE_URL, SECRET_KEY, ADMIN_PASSWORD

# 5. Run database migrations
psql -U postgres -d mini_odoo -f migrations/migrate_crm.sql
psql -U postgres -d mini_odoo -f migrations/migrate_invoices.sql

# 6. Load sample data (optional)
python data_loader.py
python train_model.py

# 7. Run the app
python app.py
```

The app will be available at `http://127.0.0.1:5000`.

### Demo Credentials
```
Username: admin
Password: (set in your .env as ADMIN_PASSWORD)
```

---

## ✅ Testing

```bash
python -m pytest test_app.py -v
```

Covers authentication flow and route-level access control. Business-logic test coverage (stock movement, invoice generation) is on the roadmap below.

---

## 🧭 Known Technical Debt & Roadmap

Being transparent about trade-offs made under time constraints:

- **Raw SQL vs. ORM** — Most queries use SQLAlchemy Core (`text()`) for speed of iteration while the data model was still evolving. Core domain entities (`SaleOrder`, `CrmLead`) have been modeled in `models.py` as a starting point for a full ORM migration.
- **Frontend duplication** — Some UI patterns (toast notifications, side panels) are duplicated across `script.js`, `purchase.js`, and `crm.js`. A shared `ui-utils.js` module is the natural next step.
- **Test coverage** — Currently limited to authentication; unit tests for stock adjustment, invoice numbering, and the CRM→Sales conversion transaction would meaningfully increase confidence before any refactor.
- **Templating** — The sidebar is repeated in every template instead of using a Jinja2 `{% include %}` partial.

---

## 📄 License

This is a personal learning project, built for portfolio purposes.

---

## 👤 Author

**[Abdülhamit yayla]**
[LinkedIn](https://linkedin.com/in/abdulhamityayla) · [GitHub](https://github.com/Lenonyy) · [Email](mailto:abdulhamityayla@hotmail.com)
