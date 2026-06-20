from flask import Flask, render_template, send_from_directory, redirect, url_for 
from flask import jsonify, request, session
from functools import wraps
import pandas as pd
from sqlalchemy import create_engine, text, Column, Integer, String
from sqlalchemy.orm import declarative_base, sessionmaker
from dotenv import load_dotenv
from werkzeug.security import generate_password_hash, check_password_hash 
import plotly.express as px
import plotly.utils
import json
from sklearn.linear_model import LinearRegression
import numpy as np
import random
import time
import datetime
import os




# .env dosyasını yükleme
load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv('SECRET_KEY', 'varsayilan_gizli_anahtar')


engine = create_engine(os.getenv('DATABASE_URL'))


# SQLAlchemy 2.0 standartlarında Base tanımı
Base = declarative_base()

#res_partner tablosunun ORM Modeli
class ResPartner(Base):
    __tablename__ = 'res_partner'
    
    id = Column(Integer, primary_key=True) 
    
    # external_id artık normal bir kolon
    external_id = Column(Integer, nullable=True) 
    
    name = Column(String, nullable=False)
    country = Column(String)
    email = Column(String)
    phone = Column(String)
    

Session = sessionmaker(bind=engine)


USERS = {
    "admin": {
        "password": generate_password_hash("admin123"), 
        "name": "Admin", 
        "avatar": "A", 
        "role": "Administrator"
    }
}

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated

@app.context_processor
def inject_user():
    return {
        'current_user':   session.get('name', 'Admin'),
        'current_avatar': session.get('avatar', 'A'),
    }


# ============================================================
# LOGIN / LOGOUT
# ============================================================

@app.route('/login', methods=['GET', 'POST'])
def login():
    # 2. DÜZELTME: Eğer kullanıcı sayfayı tarayıcıda sadece açtıysa (GET)
    if request.method == 'GET':
        return render_template('login.html') # Giriş sayfasını ekrana getir

    # Eğer kullanıcı "Giriş Yap" butonuna bastıysa (POST)
    # Formdan gelen verileri al
    username = request.form.get('username')
    password_input = request.form.get('password')

    # Eğer form verisi None veya boş geldiyse çökmeyi engelle
    if not username or not password_input:
        return "Lütfen kullanıcı adı ve şifre alanlarını doldurun!", 400

    # Gelen kullanıcı adının başındaki ve sonundaki görünmez boşlukları sil
    username = username.strip()

    # Kullanıcı USERS sözlüğünde var mı?
    if username in USERS:
        # Hash'lenmiş şifreyi güvenli şekilde doğrula
        if check_password_hash(USERS[username]['password'], password_input):
            session['user'] = username
            session['name'] = USERS[username]['name']
            session['avatar'] = USERS[username]['avatar']
            return redirect(url_for('dashboard'))
        else:
            return "Geçersiz şifre!", 401
    else:
        return f"'{username}' adında bir kullanıcı bulunamadı!", 404

@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('login'))

# ============================================================
# STATIC / UTILITY
# ============================================================

@app.route('/data/<path:filename>')
@login_required
def custom_static(filename):
    return send_from_directory('data', filename)


# ============================================================
# DASHBOARD
# ============================================================

@app.route('/')
@login_required
def dashboard():
    query_trend = """
        SELECT DATE_TRUNC('month', order_date) as month, SUM(total_amount) as amount
        FROM sale_order
        GROUP BY month ORDER BY month
    """
    df_trend = pd.read_sql(query_trend, engine)
    df_trend['month_num'] = pd.to_datetime(df_trend['month']).dt.month
    X = df_trend[['month_num']].values
    y = df_trend['amount'].values
    model = LinearRegression()
    model.fit(X, y)
    next_month = np.array([[df_trend['month_num'].max() + 1]])
    prediction = model.predict(next_month)[0]

    total_sales_res = pd.read_sql("SELECT COALESCE(SUM(total_amount),0) FROM sale_order", engine).iloc[0, 0]
    order_count     = pd.read_sql("SELECT COUNT(*) FROM sale_order", engine).iloc[0, 0]
    customer_count  = pd.read_sql("SELECT COUNT(*) FROM res_partner", engine).iloc[0, 0]
    avg_order_value = total_sales_res / order_count if order_count > 0 else 0

    df_pie = pd.read_sql(
        "SELECT country, COUNT(*) as sales_count FROM res_partner GROUP BY country ORDER BY sales_count DESC LIMIT 5",
        engine)
    fig = px.pie(df_pie, values='sales_count', names='country', title='Ülke Bazlı Müşteri Dağılımı', hole=.3)
    graphJSON = json.dumps(fig, cls=plotly.utils.PlotlyJSONEncoder)

    df_products = pd.read_sql("""
        SELECT product_name, SUM(product_uom_qty) as total_qty
        FROM sale_order_line GROUP BY product_name ORDER BY total_qty DESC LIMIT 7
    """, engine)
    top_products = df_products.to_dict(orient='records')

    fig_line = px.area(df_trend, x='month', y='amount', title='Aylık Satış Trendi')
    fig_line.update_traces(line_color='#714B67', fillcolor='rgba(113,75,103,0.2)', mode='lines+markers')
    fig_line.update_layout(
        plot_bgcolor='rgba(0,0,0,0)', paper_bgcolor='rgba(0,0,0,0)',
        xaxis=dict(showgrid=False), yaxis=dict(showgrid=True, gridcolor='#f0f0f0')
    )
    graphLineJSON = json.dumps(fig_line, cls=plotly.utils.PlotlyJSONEncoder)

    recent_sales = pd.read_sql("""
        SELECT s.order_date, p.name as customer, s.total_amount
        FROM sale_order s
        JOIN res_partner p ON s.external_id = p.external_id
        ORDER BY s.order_date DESC LIMIT 7
    """, engine).to_dict(orient='records')

    return render_template('dashboard.html',
        graphJSON=graphJSON, graphLineJSON=graphLineJSON,
        top_products=top_products,
        total_sales=f"{total_sales_res:,.2f}",
        order_count=order_count, customer_count=customer_count,
        prediction=f"{prediction:,.2f}",
        recent_sales=recent_sales,
        avg_order_value=f"{avg_order_value:,.2f}")


# ============================================================
# SALES — Pages
# ============================================================

@app.route('/sales')
@login_required
def sales_list():
    return render_template('sales.html')


# ============================================================
# SALES — API: List & Search
# ============================================================

@app.route('/api/sales')
def api_sales():
    page      = request.args.get('page', 1, type=int)
    per_page  = request.args.get('per_page', 50, type=int)
    status    = request.args.get('status', '').strip()
    search    = request.args.get('search', '').strip()
    date_from = request.args.get('date_from', '').strip()
    date_to   = request.args.get('date_to', '').strip()
    group_by  = request.args.get('group_by', '').strip()
    offset    = (page - 1) * per_page

    conditions = []
    params = {"limit": per_page, "offset": offset}

    if status and status != 'all':
        conditions.append("s.status = :status")
        params["status"] = status

    if search:
        conditions.append("(s.name ILIKE :search OR p.name ILIKE :search)")
        params["search"] = f"%{search}%"

    if date_from:
        conditions.append("s.order_date >= :date_from")
        params["date_from"] = date_from

    if date_to:
        conditions.append("s.order_date <= :date_to")
        params["date_to"] = date_to

    where_clause = ("WHERE " + " AND ".join(conditions)) if conditions else ""

    order_clause = "ORDER BY s.order_date DESC, s.name DESC"
    if group_by == 'customer':
        order_clause = "ORDER BY p.name ASC, s.order_date DESC"
    elif group_by == 'date':
        order_clause = "ORDER BY s.order_date DESC"

    query_sales = text(f"""
        SELECT s.external_id, s.name, s.order_date,
               p.name AS customer_name, s.total_amount,
               COALESCE(s.status, 'draft') AS status,
               ps.country AS country_name, ps.smart_email, ps.smart_phone
        FROM sale_order s
        JOIN  res_partner        p  ON s.external_id = p.external_id
        LEFT JOIN res_partner_smart ps ON s.external_id = ps.external_id
        {where_clause}
        {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    count_query = text(f"""
        SELECT COUNT(*) FROM sale_order s
        JOIN res_partner p ON s.external_id = p.external_id
        {where_clause}
    """)

    try:
        with engine.connect() as conn:
            total = conn.execute(count_query, params).scalar()
            rows  = conn.execute(query_sales, params).fetchall()

        sales = [{
            "external_id":   int(r[0]) if r[0] else 0,
            "name":          r[1] or "",
            "order_date":    str(r[2])[:10] if r[2] else "",
            "customer_name": r[3] or "",
            "total_amount":  float(r[4]) if r[4] else 0.0,
            "status":        r[5] or "draft",
            "status_label":  (r[5] or "draft").capitalize(),
            "country_name":  r[6] or "",
            "smart_email":   r[7] or "",
            "smart_phone":   r[8] or "",
        } for r in rows]

        return jsonify({
            "sales": sales, "total": total,
            "page": page, "per_page": per_page,
            "total_pages": -(-total // per_page)
        })
    except Exception as e:
        print(f"api_sales hatası: {e}")
        return jsonify({"error": str(e)}), 500


# ============================================================
# SALES — API: Order Actions
# ============================================================

@app.route('/get_order_items/<order_ref>')
def get_order_items(order_ref):
    try:
        ref = order_ref.strip().upper()
        with engine.connect() as conn:
            result = conn.execute(text("""
                SELECT product_name, product_uom_qty, price_unit
                FROM sale_order_line WHERE UPPER(TRIM(link_ref)) = :ref LIMIT 1
            """), {"ref": ref}).fetchall()
            items = [{"product_name": str(r[0]), "product_uom_qty": float(r[1]), "price_unit": float(r[2])} for r in result]
        return jsonify(items)
    except Exception as e:
        print(f"get_order_items hatası: {e}")
        return jsonify([])


@app.route('/api/search_customers')
def search_customers():
    term = request.args.get('term', '')
    query = text("""
        SELECT external_id, name, country, smart_email as email, smart_phone as phone
        FROM res_partner_smart
        WHERE (CAST(external_id AS TEXT) LIKE :term OR name ILIKE :term)
        LIMIT 15
    """)
    try:
        with engine.connect() as conn:
            rows = conn.execute(query, {"term": f"%{term}%"}).fetchall()
        return jsonify([dict(r._mapping) for r in rows])
    except Exception as e:
        print("search_customers hatası:", e)
        return jsonify([])


@app.route('/api/create_order', methods=['POST'])
def create_order():
    data = request.json
    try:
        cust_id    = data.get('customer')
        p_name_raw = data.get('product_name')
        price      = float(data.get('price', 0))
        qty        = int(data.get('qty', 1))
        total      = float(data.get('total', 0))
        p_name     = p_name_raw.split("]")[-1].strip() if "]" in p_name_raw else p_name_raw.strip()

        with engine.begin() as conn:
            result = conn.execute(text("""
                SELECT qty_available FROM product_template
                WHERE UPPER(TRIM(name)) = UPPER(TRIM(:p)) FOR UPDATE
            """), {"p": p_name}).fetchone()

            if not result:
                return jsonify({"status": "error", "message": f"Product not found: {p_name}"}), 404
            if result[0] < qty:
                return jsonify({"status": "error", "message": f"Yetersiz stok! Mevcut: {result[0]}, İstenen: {qty}"}), 400

            conn.execute(text("UPDATE product_template SET qty_available = qty_available - :q WHERE UPPER(TRIM(name)) = UPPER(TRIM(:p))"),
                         {"q": qty, "p": p_name})

            new_ref = f"SO-{cust_id}-{random.randint(1000,9999)}"
            conn.execute(text("INSERT INTO sale_order (external_id,name,order_date,total_amount,status) VALUES (:c,:n,NOW(),:t,'draft')"),
                         {"c": cust_id, "n": new_ref, "t": total})
            conn.execute(text("INSERT INTO sale_order_line (product_name,product_uom_qty,price_unit,link_ref) VALUES (:p,:q,:pr,:r)"),
                         {"p": p_name, "q": qty, "pr": price, "r": new_ref})

        return jsonify({"status": "success", "order_ref": new_ref})
    except Exception as e:
        print(f"create_order hatası: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route('/api/products')
def get_products():
    try:
        with engine.connect() as conn:
            result = conn.execute(text("SELECT name, default_code, list_price FROM product_template ORDER BY name"))
            products = [{
                "id": r[1] if r[1] else r[0],
                "display_name": f"[{r[1]}] {r[0]}" if r[1] else r[0],
                "price": float(r[2]) if r[2] else 0.0
            } for r in result]
        return jsonify(products)
    except Exception as e:
        print(f"get_products hatası: {e}")
        return jsonify([])


@app.route('/api/validate_order/<order_ref>', methods=['POST'])
def validate_order(order_ref):
    try:
        ref = order_ref.strip().replace('#', '').upper()
        with engine.begin() as conn:
            result = conn.execute(text("""
                UPDATE sale_order SET status = 'confirmed'
                WHERE UPPER(TRIM(name)) = :ref OR CAST(external_id AS TEXT) = :ref
            """), {"ref": ref})
            if result.rowcount == 0:
                raise Exception("Sipariş bulunamadı.")
        return jsonify({"status": "success", "message": "Sipariş onaylandı"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 400


@app.route('/api/cancel_order/<order_ref>', methods=['POST'])
def cancel_order(order_ref):
    try:
        ref = order_ref.strip().replace('#', '').upper()
        with engine.begin() as conn:
            order = conn.execute(text("SELECT status FROM sale_order WHERE UPPER(TRIM(name)) = :ref"), {"ref": ref}).fetchone()
            if not order:
                return jsonify({"status": "error", "message": "Sipariş bulunamadı!"}), 404

            if (order[0] or 'draft').lower() in ('draft', 'confirmed'):
                items = conn.execute(text("""
                    SELECT product_name, product_uom_qty FROM sale_order_line WHERE UPPER(TRIM(link_ref)) = :ref
                """), {"ref": ref}).fetchall()
                for item in items:
                    p = item[0].split("]")[-1].strip() if "]" in item[0] else item[0].strip()
                    conn.execute(text("UPDATE product_template SET qty_available = qty_available + :q WHERE UPPER(TRIM(name)) = UPPER(TRIM(:p))"),
                                 {"q": item[1], "p": p})

            conn.execute(text("UPDATE sale_order SET status = 'cancelled' WHERE UPPER(TRIM(name)) = :ref"), {"ref": ref})
        return jsonify({"status": "success", "message": "Sipariş iptal edildi."})
    except Exception as e:
        print(f"cancel_order hatası: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route('/api/validate-bulk', methods=['POST'])
def validate_bulk():
    data = request.json
    order_names = data.get('order_names', [])
    if not order_names:
        return jsonify({"status": "error", "message": "Sipariş seçilmedi"}), 400
    try:
        with engine.begin() as conn:
            for name in order_names:
                conn.execute(text("UPDATE sale_order SET status = 'confirmed' WHERE UPPER(TRIM(name)) = :ref"),
                             {"ref": str(name).strip().upper()})
        return jsonify({"status": "success", "message": f"{len(order_names)} sipariş onaylandı"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route('/api/confirm_order/<order_id>', methods=['POST'])
def confirm_order(order_id):
    try:
        with engine.begin() as conn:
            result = conn.execute(text("UPDATE sale_order SET status = 'confirmed' WHERE CAST(external_id AS TEXT) = :id"),
                                  {"id": str(order_id).strip()})
        if result.rowcount > 0:
            return jsonify({"status": "success"})
        return jsonify({"status": "error", "message": "Sipariş bulunamadı."}), 404
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500


# ============================================================
# SALES — API: Invoice (Faturalama)
# ============================================================

@app.route('/api/sales/get_invoice/<order_ref>', methods=['GET'])
def get_sale_invoice(order_ref):
    """Bir satış siparişinin fatura durumunu döndürür."""
    try:
        ref = order_ref.strip().upper()
        with engine.connect() as conn:
            order = conn.execute(text("""
                SELECT name, total_amount, status FROM sale_order
                WHERE UPPER(TRIM(name)) = :ref
            """), {"ref": ref}).fetchone()

            if not order:
                return jsonify({"status": "error", "message": "Sipariş bulunamadı"}), 404

            invoice = conn.execute(text("""
                SELECT id, invoice_number, status, created_at
                FROM invoices
                WHERE sale_order_ref = :ref AND type = 'sale'
            """), {"ref": ref}).fetchone()

        return jsonify({
            "order_ref":    order[0],
            "total_amount": float(order[1]) if order[1] else 0.0,
            "order_status": order[2],
            "has_invoice":  invoice is not None,
            "invoice_id":   invoice[0] if invoice else None,
            "invoice_number": invoice[1] if invoice else None,
            "invoice_status": invoice[2] if invoice else None,
            "invoice_date":   str(invoice[3])[:10] if invoice and invoice[3] else None,
        })
    except Exception as e:
        print(f"get_sale_invoice hatası: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route('/api/sales/create_invoice', methods=['POST'])
def create_sale_invoice():
    """Onaylanmış satış siparişi için fatura oluşturur."""
    data     = request.json
    order_ref = data.get('order_ref', '').strip().upper()

    if not order_ref:
        return jsonify({"status": "error", "message": "Sipariş referansı gerekli"}), 400

    try:
        with engine.begin() as conn:
            # 1. Sipariş kontrolü
            order = conn.execute(text("""
                SELECT name, total_amount, status FROM sale_order
                WHERE UPPER(TRIM(name)) = :ref
            """), {"ref": order_ref}).fetchone()

            if not order:
                return jsonify({"status": "error", "message": "Sipariş bulunamadı"}), 404

            if order[2] != 'confirmed':
                return jsonify({"status": "error", "message": "Sadece onaylanmış siparişler faturalandırılabilir!"}), 400

            # 2. Mükerrer fatura kontrolü
            existing = conn.execute(text("""
                SELECT id, invoice_number FROM invoices
                WHERE sale_order_ref = :ref AND type = 'sale'
            """), {"ref": order_ref}).fetchone()

            if existing:
                return jsonify({
                    "status": "error",
                    "message": f"Bu sipariş zaten faturalandırılmış! (Fatura No: {existing[1]})"
                }), 400

            # 3. Sıralı fatura numarası üret: SINV-YYYY-NNNNN
            year   = datetime.datetime.now().strftime('%Y')
            prefix = f"SINV-{year}-"
            last   = conn.execute(text("""
                SELECT invoice_number FROM invoices
                WHERE invoice_number LIKE :prefix ORDER BY id DESC LIMIT 1
            """), {"prefix": f"{prefix}%"}).fetchone()

            next_num     = int(last[0].split('-')[-1]) + 1 if last else 1
            invoice_num  = f"{prefix}{next_num:05d}"

            # 4. Faturayı kaydet
            invoice_id = conn.execute(text("""
                INSERT INTO invoices (sale_order_ref, invoice_number, amount, status, type, created_at)
                VALUES (:ref, :num, :amount, 'draft', 'sale', NOW())
                RETURNING id
            """), {"ref": order_ref, "num": invoice_num, "amount": float(order[1])}).scalar()

            # 5. Sipariş durumunu 'invoiced' yap
            conn.execute(text("UPDATE sale_order SET status = 'invoiced' WHERE UPPER(TRIM(name)) = :ref"),
                         {"ref": order_ref})

        return jsonify({"status": "success", "invoice_number": invoice_num, "invoice_id": invoice_id})
    except Exception as e:
        print(f"create_sale_invoice hatası: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route('/api/sales/mark_invoice_paid/<int:invoice_id>', methods=['POST'])
def mark_sale_invoice_paid(invoice_id):
    """Satış faturasını ödendi olarak işaretler."""
    try:
        with engine.begin() as conn:
            result = conn.execute(text("""
                UPDATE invoices SET status = 'paid', paid_at = NOW()
                WHERE id = :id AND type = 'sale'
            """), {"id": invoice_id})
            if result.rowcount == 0:
                return jsonify({"status": "error", "message": "Fatura bulunamadı"}), 404
        return jsonify({"status": "success", "message": "Fatura ödendi olarak işaretlendi."})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500





# ============================================================
# PURCHASE — Pages
# ============================================================

@app.route('/purchase')
@login_required
def purchase_page():
    page     = request.args.get('page', 1, type=int)
    per_page = 15
    offset   = (page - 1) * per_page

    with engine.begin() as conn:
        total_records = conn.execute(text("SELECT COUNT(*) FROM purchase_order")).scalar()
        res = conn.execute(text("""
            SELECT id, name, vendor_name, order_date, total_amount, status
            FROM purchase_order ORDER BY order_date DESC
            LIMIT :limit OFFSET :offset
        """), {"limit": per_page, "offset": offset}).fetchall()

    purchases = [{"id": r[0], "name": r[1], "vendor_name": r[2],
                  "order_date": r[3], "total_amount": r[4], "status": r[5]} for r in res]
    total_pages = max(1, (total_records + per_page - 1) // per_page)

    if page < 1 or page > total_pages:
        return redirect(url_for('purchase_page', page=1))

    return render_template("purchase.html", purchases=purchases, page=page, total_pages=total_pages)


# ============================================================
# PURCHASE — API
# ============================================================

@app.route('/api/create_purchase', methods=['POST'])
def create_purchase():
    data    = request.json
    vendor  = data.get('vendor')
    product = data.get('product')
    qty     = int(data.get('qty', 0))
    price   = float(data.get('price', 0))
    total   = qty * price
    po_name = "PO-" + str(int(time.time()))

    with engine.begin() as conn:
        conn.execute(text("""
            INSERT INTO purchase_order (name, vendor_name, order_date, total_amount, status)
            VALUES (:name, :vendor, CURRENT_TIMESTAMP, :total, 'draft')
        """), {"name": po_name, "vendor": vendor, "total": total})
        order_id = conn.execute(text("SELECT id FROM purchase_order WHERE name = :name"), {"name": po_name}).scalar()
        conn.execute(text("""
            INSERT INTO purchase_order_line (order_id, product_name, qty, price_unit)
            VALUES (:oid, :pname, :qty, :price)
        """), {"oid": order_id, "pname": product, "qty": qty, "price": price})

    return jsonify({"status": "success"})


@app.route('/api/get_purchase_products', methods=['GET'])
def get_purchase_products():
    with engine.begin() as conn:
        products = conn.execute(text("SELECT name, list_price FROM product_template")).fetchall()
    return jsonify([{"name": p[0], "price": float(p[1])} for p in products])


@app.route('/api/confirm_purchase/<int:id>', methods=['POST'])
def confirm_purchase(id):
    with engine.begin() as conn:
        order = conn.execute(text("SELECT status FROM purchase_order WHERE id = :id"), {"id": id}).fetchone()
        if order and order[0] == 'confirmed':
            return jsonify({"status": "error", "message": "Bu sipariş zaten onaylı!"}), 400
        if order and order[0] == 'draft':
            items = conn.execute(text("SELECT product_name, qty FROM purchase_order_line WHERE order_id = :id"), {"id": id}).fetchall()
            for item in items:
                conn.execute(text("UPDATE product_template SET qty_available = qty_available + :qty WHERE name = :name"),
                             {"qty": item.qty, "name": item.product_name})
            conn.execute(text("UPDATE purchase_order SET status = 'confirmed' WHERE id = :id"), {"id": id})
    return jsonify({"status": "success"})


@app.route('/api/cancel_purchase/<int:id>', methods=['POST'])
def cancel_purchase(id):
    with engine.begin() as conn:
        order = conn.execute(text("SELECT status FROM purchase_order WHERE id = :id"), {"id": id}).fetchone()
        if not order:
            return jsonify({"status": "error", "message": "Sipariş bulunamadı"}), 404
        if order[0] == 'confirmed':
            items = conn.execute(text("SELECT product_name, qty FROM purchase_order_line WHERE order_id = :id"), {"id": id}).fetchall()
            for item in items:
                conn.execute(text("UPDATE product_template SET qty_available = qty_available - :qty WHERE name = :name"),
                             {"qty": item.qty, "name": item.product_name})
        conn.execute(text("UPDATE purchase_order SET status = 'cancelled' WHERE id = :id"), {"id": id})
    return jsonify({"status": "success", "message": "Sipariş iptal edildi."})


@app.route('/api/get_purchase_details/<int:id>', methods=['GET'])
def get_purchase_details(id):
    try:
        with engine.connect() as conn:
            order = conn.execute(text(
                "SELECT id, total_amount, vendor_name, status, order_date FROM purchase_order WHERE id = :id"
            ), {"id": id}).fetchone()
            if not order:
                return jsonify({"status": "error", "message": "Sipariş bulunamadı"}), 404

            items = conn.execute(text(
                "SELECT product_name, qty, price_unit FROM purchase_order_line WHERE order_id = :id"
            ), {"id": id}).fetchall()

            invoice = conn.execute(text(
                "SELECT id, invoice_number, status, created_at, amount FROM invoices WHERE purchase_id = :pid AND type = 'purchase'"
            ), {"pid": id}).fetchone()

        return jsonify({
            "id":             order[0],
            "total_amount":   float(order[1]) if order[1] else 0.0,
            "vendor_name":    order[2] or "",
            "status":         order[3] or "draft",
            "order_date":     str(order[4])[:10] if order[4] else "",
            "items":          [{"product_name": r[0], "qty": r[1], "price_unit": float(r[2])} for r in items],
            "has_invoice":    invoice is not None,
            "invoice_id":     invoice[0] if invoice else None,
            "invoice_number": invoice[1] if invoice else None,
            "invoice_status": invoice[2] if invoice else None,
            "invoice_date":   str(invoice[3])[:10] if invoice and invoice[3] else None,
            "invoice_amount": float(invoice[4]) if invoice and invoice[4] else 0.0,
        })
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route('/api/batch_confirm', methods=['POST'])
def batch_confirm():
    ids = request.get_json().get('ids', [])
    with engine.begin() as conn:
        for p_id in ids:
            conn.execute(text("UPDATE purchase_order SET status = 'confirmed' WHERE id = :id AND status = 'draft'"), {"id": p_id})
    return jsonify({"status": "success"})


@app.route('/api/get_all_purchases')
def get_all_purchases():
    with engine.begin() as conn:
        result = conn.execute(text("SELECT * FROM purchase_order")).fetchall()
    return jsonify([dict(r._mapping) for r in result])


# ============================================================
# PURCHASE — Invoice (Faturalama)
# ============================================================

@app.route('/api/create_invoice', methods=['POST'])
def create_invoice():
    data        = request.json
    purchase_id = data.get('purchase_id')

    with engine.begin() as conn:
        order = conn.execute(text("SELECT id, total_amount, status FROM purchase_order WHERE id = :id"), {"id": purchase_id}).fetchone()
        if not order:
            return jsonify({"status": "error", "message": "Sipariş bulunamadı"}), 404
        if order[2] == 'cancelled':
            return jsonify({"status": "error", "message": "İptal edilmiş sipariş faturalandırılamaz!"}), 400

        existing = conn.execute(text("SELECT id, invoice_number FROM invoices WHERE purchase_id = :pid AND type = 'purchase'"), {"pid": purchase_id}).fetchone()
        if existing:
            return jsonify({"status": "error", "message": f"Zaten faturalandırılmış! ({existing[1]})"}), 400

        year   = datetime.datetime.now().strftime('%Y')
        prefix = f"INV-{year}-"
        last   = conn.execute(text("SELECT invoice_number FROM invoices WHERE invoice_number LIKE :p ORDER BY id DESC LIMIT 1"), {"p": f"{prefix}%"}).fetchone()
        next_num    = int(last[0].split('-')[-1]) + 1 if last else 1
        invoice_num = f"{prefix}{next_num:05d}"

        invoice_id = conn.execute(text("""
            INSERT INTO invoices (purchase_id, invoice_number, amount, status, type, created_at)
            VALUES (:pid, :num, :amount, 'draft', 'purchase', NOW()) RETURNING id
        """), {"pid": purchase_id, "num": invoice_num, "amount": float(order[1])}).scalar()

        conn.execute(text("UPDATE purchase_order SET status = 'invoiced' WHERE id = :id"), {"id": purchase_id})

    return jsonify({"status": "success", "invoice_number": invoice_num, "invoice_id": invoice_id})


@app.route('/api/mark_invoice_paid/<int:invoice_id>', methods=['POST'])
def mark_invoice_paid(invoice_id):
    with engine.begin() as conn:
        conn.execute(text("UPDATE invoices SET status = 'paid' WHERE id = :id"), {"id": invoice_id})
    return jsonify({"status": "success", "message": "Fatura ödendi."})


@app.route('/invoices')
@login_required
def show_invoice():
    purchase_id = request.args.get('purchase_id')
    with engine.begin() as conn:
        invoice = conn.execute(text("""
            SELECT i.invoice_number, i.amount, i.created_at, p.vendor_name
            FROM invoices i JOIN purchase_order p ON i.purchase_id = p.id
            WHERE i.purchase_id = :pid
        """), {"pid": purchase_id}).fetchone()
    if not invoice:
        return "Fatura bulunamadı!", 404
    return render_template('invoices.html', invoice=invoice)


@app.route('/sales/invoice/<order_ref>')
@login_required
def show_sale_invoice(order_ref):
    """Satış faturası görüntüleme sayfası."""
    ref = order_ref.strip().upper()
    with engine.connect() as conn:
        invoice = conn.execute(text("""
            SELECT i.invoice_number, i.amount, i.created_at, i.status,
                   p.name AS customer_name, s.name AS order_ref
            FROM invoices i
            JOIN sale_order s ON i.sale_order_ref = UPPER(TRIM(s.name))
            JOIN res_partner p ON s.external_id = p.external_id
            WHERE UPPER(TRIM(i.sale_order_ref)) = :ref AND i.type = 'sale'
        """), {"ref": ref}).fetchone()
    if not invoice:
        return f"Fatura bulunamadı! ({ref})", 404
    return render_template('invoices.html', invoice={
        "invoice_number": invoice[0],
        "amount":         float(invoice[1]) if invoice[1] else 0.0,
        "created_at":     str(invoice[2])[:10] if invoice[2] else "",
        "status":         invoice[3] or "draft",
        "customer_name":  invoice[4] or "",
        "order_ref":      invoice[5] or ref,
    })






# ============================================================
# CRM MODÜLÜ VE API UÇ NOKTALARI
# ============================================================

@app.route('/crm')
@login_required
def crm_page():
    # CRM Ana sayfasını render eder
    return render_template('crm.html')


@app.route('/api/crm/leads', methods=['GET'])
def get_crm_leads():
    # Tüm potansiyel müşterileri getirir
    with engine.begin() as conn:
        result = conn.execute(text("""
            SELECT id, name, company, email, phone, status, value_estimate, notes, 
                   TO_CHAR(created_at, 'DD.MM.YYYY') as date_str 
            FROM crm_leads 
            ORDER BY id DESC
        """)).fetchall()
        
        leads = [dict(row._mapping) for row in result]
        # Decimal alanları JSON uyumlu hale getirmek için float'a çeviriyoruz
        for lead in leads:
            lead['value_estimate'] = float(lead['value_estimate']) if lead['value_estimate'] else 0.0
            
    return jsonify(leads)


@app.route('/api/crm/leads/add', methods=['POST'])
def add_crm_lead():
    # Yeni bir potansiyel müşteri/fırsat ekler
    data = request.json
    try:
        with engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO crm_leads (name, company, email, phone, status, value_estimate, notes)
                VALUES (:name, :company, :email, :phone, 'new', :value, :notes)
            """), {
                "name": data.get('name'),
                "company": data.get('company'),
                "email": data.get('email'),
                "phone": data.get('phone'),
                "value": float(data.get('value_estimate') or 0),
                "notes": data.get('notes', '')
            })
        return jsonify({"status": "success", "message": "Potansiyel müşteri başarıyla oluşturuldu."})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 400


@app.route('/api/crm/leads/update_status', methods=['POST'])
def update_lead_status():
    # Sürükle bırak yapıldığında veya durum değiştiğinde tetiklenir
    data = request.json
    lead_id = data.get('id')
    new_status = data.get('status')
    
    with engine.begin() as conn:
        conn.execute(text("""
            UPDATE crm_leads 
            SET status = :status 
            WHERE id = :id
        """), {"status": new_status, "id": lead_id})
        
    return jsonify({"status": "success", "message": "Aşama güncellendi."})


@app.route('/api/crm/leads/convert_to_sale', methods=['POST'])
def convert_to_sale():
    data = request.json
    lead_id = data.get('id')

    if not lead_id:
        return jsonify({"status": "error", "message": "Lead ID gerekli."}), 400

    try:
        with engine.begin() as conn:
            # 1. Fırsat verilerini çek
            lead = conn.execute(text("""
                SELECT name, company, email, phone, value_estimate
                FROM crm_leads WHERE id = :id
            """), {"id": lead_id}).fetchone()

            if not lead:
                return jsonify({"status": "error", "message": "Fırsat bulunamadı."}), 404

            # 2. res_partner tablosunda bu CRM müşterisini ara veya oluştur
            #    (e-posta varsa eşleştir, yoksa şirket/isim ile bak)
            partner = None
            if lead.email:
                partner = conn.execute(text("""
                    SELECT external_id FROM res_partner
                    WHERE LOWER(TRIM(email)) = LOWER(TRIM(:email)) LIMIT 1
                """), {"email": lead.email}).fetchone()

            if not partner:
                partner_name = lead.company or lead.name
                partner = conn.execute(text("""
                    SELECT external_id FROM res_partner
                    WHERE LOWER(TRIM(name)) = LOWER(TRIM(:name)) LIMIT 1
                """), {"name": partner_name}).fetchone()

            if not partner:
                # res_partner'da yoksa yeni kayıt oluştur
                new_ext_id = conn.execute(text("SELECT COALESCE(MAX(external_id),0)+1 FROM res_partner")).scalar()
                conn.execute(text("""
                    INSERT INTO res_partner (external_id, name, email, phone)
                    VALUES (:eid, :name, :email, :phone)
                """), {
                    "eid": new_ext_id,
                    "name": lead.company or lead.name,
                    "email": lead.email or '',
                    "phone": lead.phone or ''
                })
                external_id = new_ext_id
            else:
                external_id = partner[0]

            # 3. Satış Siparişi oluştur
            order_ref = f"SO-CRM-{lead_id}-{random.randint(1000,9999)}"
            conn.execute(text("""
                INSERT INTO sale_order (external_id, name, total_amount, status, order_date)
                VALUES (:ext_id, :order_ref, :amount, 'draft', NOW())
            """), {
                "ext_id": external_id,
                "order_ref": order_ref,
                "amount": float(lead.value_estimate or 0)
            })

            # 4. Sipariş Kalemi oluştur (link_ref = order_ref olmalı, fatura bunu arar)
            conn.execute(text("""
                INSERT INTO sale_order_line (product_name, product_uom_qty, price_unit, link_ref)
                VALUES (:product_name, :qty, :price, :link_ref)
            """), {
                "product_name": f"{lead.name} (CRM Fırsatı)",
                "qty": 1,
                "price": float(lead.value_estimate or 0),
                "link_ref": order_ref
            })

            # 5. Fırsatı 'won' yap
            conn.execute(text("UPDATE crm_leads SET status = 'won' WHERE id = :id"), {"id": lead_id})

        return jsonify({"status": "success", "message": f"Satış siparişi oluşturuldu! ({order_ref})"})

    except Exception as e:
        print(f"convert_to_sale HATA: {str(e)}")
        return jsonify({"status": "error", "message": "Veritabanı işlem hatası: " + str(e)}), 500







# ============================================================
# ENVANTER (INVENTORY) MODÜLÜ - (Ürün Adı 'name' ile eşleşir)
# ============================================================

@app.route('/inventory')
@login_required
def inventory_page():
    return render_template('inventory.html')

@app.route('/api/inventory/summary')
@login_required
def get_inventory_summary():
    try:
        with engine.connect() as conn:
            total_products = conn.execute(text("SELECT COUNT(*) FROM product_template")).scalar() or 0
            total_value = conn.execute(text("SELECT SUM(qty_available * list_price) FROM product_template")).scalar() or 0.0
            critical_stock = conn.execute(text("SELECT COUNT(*) FROM product_template WHERE qty_available <= 5 AND qty_available > 0")).scalar() or 0
            out_of_stock = conn.execute(text("SELECT COUNT(*) FROM product_template WHERE qty_available <= 0")).scalar() or 0
            
            return jsonify({
                "total_products": total_products,
                "total_value": float(total_value),
                "critical_stock": critical_stock,
                "out_of_stock": out_of_stock
            })
    except Exception as e:
        print(f"Özet Çekme Hatası: {str(e)}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/api/inventory/products')
@login_required
def api_inventory_products():
    search = request.args.get('search', '').strip()
    status = request.args.get('status', 'all').strip()
    sort_by = request.args.get('sort_by', 'name').strip()
    sort_order = request.args.get('sort_order', 'asc').strip()
    page = int(request.args.get('page', 1))        # ← YENİ
    limit = int(request.args.get('limit', 15))     # ← YENİ
    offset = (page - 1) * limit                    # ← YENİ

    allowed_sort_cols = {
        'name': 'name',
        'default_code': 'default_code',
        'price': 'list_price',
        'stock_qty': 'qty_available',
        'total_value': '(qty_available * list_price)'
    }
    db_sort_col = allowed_sort_cols.get(sort_by, 'name')
    db_order = 'DESC' if sort_order.lower() == 'desc' else 'ASC'

    conditions = []
    params = {}

    if search:
        conditions.append("(name ILIKE :search OR default_code ILIKE :search)")
        params["search"] = f"%{search}%"

    if status == 'instock':
        conditions.append("qty_available > 5")
    elif status == 'low':
        conditions.append("qty_available >= 1 AND qty_available <= 5")
    elif status == 'outofstock':
        conditions.append("qty_available <= 0")

    where_clause = ("WHERE " + " AND ".join(conditions)) if conditions else ""

    # Toplam kayıt sayısı için COUNT sorgusu ← YENİ
    query_count = text(f"SELECT COUNT(*) FROM product_template {where_clause}")

    query_products = text(f"""
        SELECT name, default_code, list_price, qty_available,
               (qty_available * list_price) AS total_value
        FROM product_template
        {where_clause}
        ORDER BY {db_sort_col} {db_order}
        LIMIT :limit OFFSET :offset
    """)

    params["limit"] = limit      # ← YENİ
    params["offset"] = offset    # ← YENİ

    try:
        with engine.connect() as conn:
            total_count = conn.execute(query_count, params).scalar() or 0   # ← YENİ
            rows = conn.execute(query_products, params).fetchall()

            summary_res = conn.execute(text("""
                SELECT COUNT(*),
                    COALESCE(SUM(qty_available * list_price), 0),
                    COUNT(CASE WHEN qty_available >= 1 AND qty_available <= 5 THEN 1 END),
                    COUNT(CASE WHEN qty_available <= 0 THEN 1 END)
                FROM product_template
            """)).fetchone()

        products = [{
            "name": r[0] or "",
            "default_code": r[1] or "",
            "price": float(r[2]) if r[2] else 0.0,
            "stock_qty": float(r[3]) if r[3] else 0.0,
            "total_value": float(r[4]) if r[4] else 0.0
        } for r in rows]

        return jsonify({
            "products": products,
            "total_count": total_count,          # ← YENİ
            "page": page,                         # ← YENİ
            "total_pages": (total_count + limit - 1) // limit,  # ← YENİ
            "summary": {
                "total_products": summary_res[0] if summary_res else 0,
                "total_value": float(summary_res[1]) if summary_res and summary_res[1] else 0.0,
                "critical_stock": summary_res[2] if summary_res else 0,
                "out_of_stock": summary_res[3] if summary_res else 0
            }
        })
    except Exception as e:
        print(f"api_inventory_products hatası: {e}")
        return jsonify({"error": str(e)}), 500
    


@app.route('/api/inventory/product/<path:product_name>')
@login_required
def get_product_details(product_name):
    try:
        with engine.begin() as conn:
            product = conn.execute(text("""
                SELECT name, default_code, list_price, qty_available 
                FROM product_template 
                WHERE name = :name
            """), {"name": product_name}).fetchone()
            
            if not product:
                return jsonify({"status": "error", "message": "Product not found"}), 404
            
            conn.execute(text("""
            CREATE TABLE IF NOT EXISTS stock_move (
                id SERIAL PRIMARY KEY,
                product_name VARCHAR(255) NOT NULL,
                move_type VARCHAR(10) NOT NULL,
                qty NUMERIC(10,2) NOT NULL,
                reference VARCHAR(100),
                move_date TIMESTAMP DEFAULT NOW()
            )
            """))
            
            moves = conn.execute(text("""
                SELECT move_type, qty, reference, TO_CHAR(move_date, 'DD/MM/YYYY HH24:MI') 
                FROM stock_move 
                WHERE product_name = :name 
                ORDER BY move_date DESC
            """), {"name": product[0]}).fetchall()
            
            move_history = [{"move_type": m[0], "qty": float(m[1]), "reference": m[2], "date": m[3]} for m in moves]
            
            return jsonify({
                "name": product[0], "default_code": product[1] or "-",
                "price": float(product[2] or 0), "stock_qty": float(product[3] or 0),
                "history": move_history
            })
    except Exception as e:
        print(f"Detay Çekme Hatası: {str(e)}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/api/inventory/update_stock', methods=['POST'])
@login_required
def api_update_stock():

    data = request.json
    default_code = data.get('default_code')
    mode = data.get('mode')
    qty = float(data.get('qty', 0))

    if not default_code or qty <= 0:
        return jsonify({
            "status": "error",
            "message": "Geçersiz miktar veya ürün kodu."
        }), 400

    try:
        with engine.begin() as conn:

            # Satırı kilitle
            product = conn.execute(text("""
                SELECT qty_available
                FROM product_template
                WHERE default_code = :code
                FOR UPDATE
            """), {
                "code": default_code
            }).fetchone()

            if not product:
                return jsonify({
                    "status": "error",
                    "message": "Product not found."
                }), 404

            current_stock = float(product.qty_available or 0)

            # Negatif stok kontrolü
            if mode == "OUT" and current_stock < qty:
                return jsonify({
                    "status": "error",
                    "message": f"Yetersiz stok. Mevcut stok: {current_stock}"
                }), 400

            adjustment = qty if mode == "IN" else -qty

            conn.execute(text("""
                UPDATE product_template
                SET qty_available = qty_available + :adj
                WHERE default_code = :code
            """), {
                "adj": adjustment,
                "code": default_code
            })

        return jsonify({
            "status": "success",
            "message": "Stok başarıyla güncellendi."
        })

    except Exception as e:
        print(f"api_update_stock hatası: {e}")

        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500





# ============================================================
# Customer
# ============================================================
@app.route('/customers')
@login_required
def customers_page():
    return render_template('customers.html')

@app.route('/api/customers')
def api_get_customers():
    # Query parametrelerini alıyoruz (Tıpkı Inventory'deki gibi)
    search = request.args.get('search', '').strip()
    sort_by = request.args.get('sort_by', 'name').strip()
    sort_order = request.args.get('sort_order', 'asc').strip()
    page = int(request.args.get('page', 1))
    limit = int(request.args.get('limit', 15)) # Sayfa başına 15 kayıt
    offset = (page - 1) * limit

    allowed_sort_cols = {
        'name': 'name',
        'country': 'country',
        'email': 'email',
        'phone': 'phone'
    }
    db_sort_col = allowed_sort_cols.get(sort_by, 'name')
    db_order = 'DESC' if sort_order.lower() == 'desc' else 'ASC'

    conditions = []
    params = {"limit": limit, "offset": offset}

    if search:
        conditions.append("(name ILIKE :search OR email ILIKE :search OR phone ILIKE :search OR country ILIKE :search OR CAST(external_id AS TEXT) ILIKE :search)")
        params["search"] = f"%{search}%"

    where_clause = ("WHERE " + " AND ".join(conditions)) if conditions else ""

    # Sayfalama için toplam kayıt sayısı sorgusu
    query_count = text(f"SELECT COUNT(*) FROM public.res_partner {where_clause}")
    
    # 15'erli veri çekme sorgusu
    query_customers = text(f"""
        SELECT external_id, name, country, email, phone 
        FROM public.res_partner
        {where_clause}
        ORDER BY {db_sort_col} {db_order}
        LIMIT :limit OFFSET :offset
    """)

    try:
        with engine.connect() as conn:
            total_count = conn.execute(query_count, params).scalar() or 0
            rows = conn.execute(query_customers, params).fetchall()

            # Kartlar için genel özet bilgileri
            total_customers = conn.execute(text("SELECT COUNT(*) FROM public.res_partner")).scalar() or 0
            total_countries = conn.execute(text("SELECT COUNT(DISTINCT country) FROM public.res_partner")).scalar() or 0

        customers = [{
            "external_id": int(row[0]) if row[0] is not None else 0,
            "name": row[1] or "",
            "country": row[2] or "",
            "email": row[3] or "",
            "phone": row[4] or ""
        } for row in rows]

        return jsonify({
            "customers": customers,
            "total_count": total_count,
            "page": page,
            "total_pages": (total_count + limit - 1) // limit,
            "summary": {
                "total_customers": total_customers,
                "total_countries": total_countries
            }
        })
    except Exception as e:
        print(f"api_get_customers hatası: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/customers/add', methods=['POST'])
def api_add_customer():
    db_session = Session() # Veritabanı ile güvenli bir oturum başlatıyoruz
    try:
        data = request.get_json()
        name = data.get('name', '').strip()
        country = data.get('country', '')
        email = data.get('email', '').strip()
        phone = data.get('phone', '').strip()

        if not name:
            return jsonify({"status": "error", "error": "Customer name is required!"}), 400

        # Müşteriye özel 6 haneli benzersiz bir ID oluşturuyoruz
        new_external_id = random.randint(100000, 999999)

        # Ham SQL yerine temiz, güvenli ve nesne yönelimli ORM Objesi kullanıyoruz
        new_partner = ResPartner(
            name=name,
            country=country,
            email=email,
            phone=phone,
            external_id=new_external_id
        )
        
        db_session.add(new_partner) # Objeyi veritabanına eklenmek üzere sıraya al
        db_session.commit()         # Değişiklikleri veritabanına kaydet
        
        return jsonify({"status": "success"})
        
    except Exception as e:
        db_session.rollback() # Bir hata olursa işlemleri geri al (Güvenlik önlemi)
        print(f"New Customer Addition Error: {e}")
        return jsonify({"status": "error", "error": str(e)}), 500
    finally:
        db_session.close() # Bağlantıyı havuzda boşta kalmaması için güvenli bir şekilde kapatıyoruz


# ============================================================
# RUN
# ============================================================

if __name__ == '__main__':
    app.run(debug=True)