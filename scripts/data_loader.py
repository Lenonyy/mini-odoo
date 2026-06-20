import pandas as pd
from sqlalchemy import create_engine
import os

engine = create_engine('postgresql://postgres:123456@127.0.0.1:5432/mini_odoo')

try:
    file_path = os.path.join('..', 'data', 'data.csv')
    df = pd.read_csv(file_path, encoding='ISO-8859-1').dropna(subset=['CustomerID'])
    df['InvoiceDate'] = pd.to_datetime(df['InvoiceDate'])

    # --- SATIŞ SİPARİŞLERİ (sale_order) GÜNCELLEME ---
    # Burada hem tutarı hesaplıyoruz hem de sütunları eksiksiz gönderiyoruz
    df['line_total'] = df['Quantity'] * df['UnitPrice']

    sales = df.groupby('InvoiceNo').agg({
        'InvoiceDate': 'first',
        'CustomerID': 'first',
        'line_total': 'sum'  # İŞTE EKSİK OLAN TUTAR BURADA HESAPLANIYOR
    }).reset_index()

    # Sütun isimlerini tam olarak app.py'nin beklediği gibi yapıyoruz
    sales.columns = ['name', 'order_date', 'external_id', 'total_amount']

    # Veritabanına yaz (Tabloyu silip yeniden doğru sütunlarla kurar)
    sales.to_sql('sale_order', engine, if_exists='replace', index=False)

    print("✅ sale_order tablosu total_amount sütunuyla birlikte başarıyla güncellendi!")

except Exception as e:
    print(f"❌ Hata: {e}")