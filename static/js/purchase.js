

// --- GLOBAL DEĞİŞKENLER --- // --- GLOBAL VARIABLES ---
let productList = [];

// DOM Elementleri (Hız için bir kez seçiyoruz) // DOM Elements (Selected once for performance)
const qtyInput = document.getElementById('modalQty');
const priceInput = document.getElementById('modalPrice');
const totalDisplay = document.getElementById('totalDisplay');
const productSelect = document.getElementById('productSelect');

// --- 1. MODAL VE ARAYÜZ YÖNETİMİ ---

// Yeni satın alma modalını açar ve ürünleri yükler // Opens the new purchase modal and loads products
async function addNewPurchase() {
    document.getElementById('newPurchaseModal').style.display = 'flex';

    
    const res = await fetch('/api/get_purchase_products');
    productList = await res.json();

    const select = document.getElementById('productSelect');
    select.innerHTML = '<option value="">Select Product...</option>' +
                       productList.map(p => `<option value="${p.name}">${p.name}</option>`).join('');
}



// --- 2. HESAPLAMA MANTIĞI ---

function calculateTotal() {
    const qty = parseFloat(qtyInput.value) || 0;
    const price = parseFloat(priceInput.value) || 0;
    const total = qty * price;

    totalDisplay.innerText = `Total: £${total.toLocaleString('en-GB', {minimumFractionDigits: 2})}`;
}

// Input dinleyicileri (Miktar veya Fiyat değiştiğinde hesapla) // Input listeners (recalculate when quantity or price changes)
if(qtyInput && priceInput) {
    qtyInput.addEventListener('input', calculateTotal);
    priceInput.addEventListener('input', calculateTotal);
}

// Ürün seçildiğinde otomatik fiyatı getir // Automatically load product price when selected
productSelect.addEventListener('change', function() {
    const selectedName = this.value;
    const product = productList.find(p => p.name === selectedName);

    if (product) {
        priceInput.value = product.price;
        calculateTotal();
    } else {
        priceInput.value = '';
        calculateTotal();
    }
});

// --- 3. SİPARİŞ KAYIT VE DETAY ---

async function saveNewPurchase() {
    const vendor = document.getElementById('modalVendor').value;
    const product = productSelect.value;
    const qty = qtyInput.value;
    const price = priceInput.value;

    if (!vendor || !product || !qty || !price) {
        alert("Please fill in all fields!");
        return;
    }

    const res = await fetch('/api/create_purchase', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ vendor, product, qty, price })
    });

    if ((await res.json()).status === 'success') {
        document.getElementById('newPurchaseModal').style.display = 'none';
        location.reload();
    } else {
        alert("Order could not be saved.");
    }
}
function openPurchaseDetails(element) {
    console.log("1. Row clicked. Received element:", element);
    
    // Temel verileri alıyoruz (Eğer boşlarsa hata vermemesi için varsayılan değer atıyoruz) // Retrieve basic data
    const id = element.dataset.id;
    const name = element.dataset.name || 'Unknown';
    const date = element.dataset.date || '-';
    const status = element.dataset.status || '';
    const phone = element.dataset.phone || '-';
    
    const rawVendorName = element.dataset.vendor || '';
    const formattedEmail = rawVendorName.toLowerCase().replace(/\s+/g, '') + '@info.com';

    console.log("2. Sending request to backend API. ID:", id);

    fetch(`/api/get_purchase_details/${id}`)
        .then(response => {
            console.log("3. Server responded. Status Code:", response.status);
            if (!response.ok) {
                throw new Error(`Server Error Returned! Code: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            console.log("4. Raw JSON received from server:", data);

            const vendor = data.vendor_name || rawVendorName || 'Unknown Vendor';
            const amount = data.total_amount || 0;
            const items = data.items || [];
            const hasInvoice = data.has_invoice || false; 

            // x10 formatında adet ve tablo satırları // Generate item rows with quantity format (x10)
            let itemsRowsHtml = '';
            if (Array.isArray(items)) {
                items.forEach(item => {
                    itemsRowsHtml += `
                        <tr style="border-bottom: 1px solid #edf2f7;">
                            <td style="padding: 14px 4px; color: #2d3748; font-size: 13px; font-weight: 600; text-transform: uppercase;">${item.product_name || 'No Product Name'}</td>
                            <td style="padding: 14px 4px; text-align: center; color: #1a202c; font-weight: 800; font-size: 14px;">x${item.qty || 0}</td>
                            <td style="padding: 14px 4px; text-align: right; color: #4a5568; font-size: 13px; font-weight: 500;">£ ${Number(amount).toLocaleString('en-GB', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                        </tr>
                    `;
                });
            }

            
            const isConfirmed = status === 'confirmed' || status === 'invoiced';
            const isCancelled = status === 'cancelled';
            let statusBannerHtml = '';
            if (isConfirmed) {
                statusBannerHtml = `<div style="padding:16px; border-radius:12px; text-align:center; font-weight:bold; background:#f1f5f9; color:#22c55e; border:1px solid #22c55e; box-sizing:border-box;">✔ Validated</div>`;
            } else if (isCancelled) {
                statusBannerHtml = `<div style="padding:16px; border-radius:12px; text-align:center; font-weight:bold; background:#fef2f2; color:#dc2626; border:1px solid #fecaca; box-sizing:border-box;">✕ Cancelled</div>`;
            } else {
                statusBannerHtml = `<button onclick="confirmPurchase(${id})" style="padding:16px; border-radius:12px; font-weight:bold; border:none; cursor:pointer; background:#22c55e; color:white; box-sizing:border-box;">✅ Confirm Order</button>`;
            }

            // Fatura bölümü // Invoice section

            console.log("5. Rendering panel HTML...");
            const panelBody = document.getElementById('panelBody');
            
            panelBody.innerHTML = `
                <div style="display: flex; flex-direction: column; gap: 24px; font-family: 'Inter', system-ui, -apple-system, sans-serif;">
                    <div style="background: linear-gradient(135deg, #5a3751 0%, #4a2d43 100%); border-radius: 16px; padding: 24px; color: white; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 10px 25px -5px rgba(90, 55, 81, 0.4);">
                        <div>
                            <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; color: rgba(255,255,255,0.7); display: block; margin-bottom: 6px; letter-spacing: 0.5px;">Order Reference</span>
                            <span style="font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">${name}</span>
                        </div>
                        <div style="text-align: right;">
                            <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; color: rgba(255,255,255,0.7); display: block; margin-bottom: 6px; letter-spacing: 0.5px;">Total Amount</span>
                            <span style="font-size: 24px; font-weight: 800; color: #fbbf24;">£ ${Number(amount).toLocaleString('en-GB', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                        </div>
                    </div>
                    
                    <div>
                        <h4 style="font-size: 16px; font-weight: 800; color: #1e293b; margin-bottom: 16px; padding-bottom: 10px; border-bottom: 2px solid #f1f5f9;">Customer Information</h4>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; font-size: 14px;">
                            <div style="display: flex; flex-direction: column; gap: 6px;">
                                <label style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">Name</label>
                                <span style="font-weight: 700; color: #0f172a; font-size: 15px;">${vendor}</span>
                            </div>
                            <div style="display: flex; flex-direction: column; gap: 6px;">
                                <label style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">Country</label>
                                <span style="font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 8px;">
                                    <span style="font-size: 16px;">🌍</span> United Kingdom
                                </span>
                            </div>
                            <div style="display: flex; flex-direction: column; gap: 6px;">
                                <label style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">Email</label>
                                <span style="color: #334155; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                                    <span style="font-size: 16px;">✉️</span> ${formattedEmail}
                                </span>
                            </div>
                            <div style="display: flex; flex-direction: column; gap: 6px;">
                                <label style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">Phone</label>
                                <span style="color: #0f172a; font-weight: 800; display: flex; align-items: center; gap: 8px;">
                                    <span style="font-size: 16px;">📞</span> ${phone}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div style="margin-top: 8px;">
                        <h4 style="font-size: 16px; font-weight: 800; color: #1e293b; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 2px solid #f1f5f9;">Order Items</h4>
                        <table style="width: 100%; border-collapse: collapse;">
                            <thead>
                                <tr style="text-align: left; border-bottom: 2px solid #e2e8f0; background: #f8fafc;">
                                    <th style="padding: 12px 8px; font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Product</th>
                                    <th style="padding: 12px 8px; font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; text-align: center; width: 60px;">Qty</th>
                                    <th style="padding: 12px 8px; font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; text-align: right; width: 90px;">Price</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${itemsRowsHtml || '<tr><td colspan="3" style="text-align:center; padding:10px;">No products found</td></tr>'}
                            </tbody>
                        </table>
                        <div style="font-size: 12px; color: #94a3b8; font-weight: 500; text-align: left; margin-top: 12px;">
                            Order Date: <span style="color: #475569; font-weight: 600;">${date}</span>
                        </div>
                    </div>

                    <div style="display:flex; flex-direction:column; gap:12px; width:100%; box-sizing:border-box;">
                    ${statusBannerHtml}

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 4px;">
                        <button style="padding: 12px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; color: #475569; font-weight: 700; font-size: 14px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer;" onclick="window.print()">
                            🖨️ Print
                        </button>
                        <button style="padding: 12px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; color: #475569; font-weight: 700; font-size: 14px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer;" onclick="alert('Email triggered!')">
                            📧 Mail
                        </button>
                    </div>

                    <div id="purchaseInvoiceSection"></div>
                    </div>
                </div>
            `;

            console.log("6. Opening side panel...");
            document.getElementById('sidePanel').classList.add('open');
            document.getElementById('overlay').classList.add('open');

            // Fatura bölümünü yükle
            loadPurchaseInvoiceSection(id, data);
        })
        .catch(error => {
            console.error("❌ CRITICAL ERROR:", error);
        });
}

// --- 4. FİLTRELEME VE ARAMA ---

// Aktif filtre durumları // Active filter states
let activeStatus = 'all';
let activeSearch = '';

// Tüm filtreleri birleştiren tek fonksiyon // Main function that combines all filters
function applyAllFilters() {
    const startDate = document.getElementById('startDate').value; // 'YYYY-MM-DD' ya da ''
    const endDate   = document.getElementById('endDate').value;
    const rows      = document.querySelectorAll('#purchaseTableBody tr');

    rows.forEach(row => {
        // 1. Status kontrolü // Status validation
        const rowStatus = row.getAttribute('data-status') || '';
        const statusOk  = (activeStatus === 'all') || (rowStatus === activeStatus);

        // 2. Tarih kontrolü — tr'deki data-date kullanılıyor (YYYY-MM-DD) // Date validation
        const rowDate  = (row.getAttribute('data-date') || '').substring(0, 10);
        const dateFrom = startDate ? rowDate >= startDate : true;
        const dateTo   = endDate   ? rowDate <= endDate   : true;
        const dateOk   = dateFrom && dateTo;

        // 3. Arama kontrolü // Search validation
        const rowText   = row.innerText.toLowerCase();
        const searchOk  = activeSearch === '' || rowText.includes(activeSearch);

        // Üçü de geçerse göster // Display row only if all conditions match
        row.style.display = (statusOk && dateOk && searchOk) ? '' : 'none';
    });
}

function filterPurchase(status, btnElement) {
    // Buton aktifliklerini güncelle // Update active button state
    document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
    btnElement.classList.add('active');

    // Global durumu kaydet ve filtreyi uygula // Save state and apply filters
    activeStatus = status;
    applyAllFilters();
}

// Arama Fonksiyonu // Search Function
document.getElementById('globalSearch').addEventListener('keyup', function() {
    activeSearch = this.value.toLowerCase();
    applyAllFilters();
});


async function confirmPurchase(id) {
    if (!confirm("Do you want to confirm this order?")) return;

    const res = await fetch(`/api/confirm_purchase/${id}`, {
        method: 'POST'
    });

    const data = await res.json();
    if (data.status === 'success') {
        location.reload(); // Sayfayı yenile ki statü 'confirmed' olsun // Refresh page to update status to 'confirmed'
    } else {
        alert("An error occurred while confirming the order.");
    }
}



// İptal fonksiyonu
async function cancelPurchase(id) {
    if (!confirm("Do you want to cancel this order?")) return;

    const res = await fetch(`/api/cancel_purchase/${id}`, {
        method: 'POST'
    });

    const data = await res.json();
    if (data.status === 'success') {
        location.reload();
    } else {
        alert("Cancellation failed.");
    }
}


// Tarih filtreleme tetikleyicileri // Date filter event listeners
document.getElementById('startDate').addEventListener('change', applyAllFilters);
document.getElementById('endDate').addEventListener('change', applyAllFilters);

function clearDateFilter() {
    document.getElementById('startDate').value = '';
    document.getElementById('endDate').value = '';
    applyAllFilters();
}



// Orijinal satır sırasını sayfada bir kez kaydet // Store original row order once
let originalRowOrder = null;

function groupBy(criteria) {
    const tableBody = document.getElementById('purchaseTableBody');

    // Önceki group header satırlarını temizle // Remove previous group headers
    tableBody.querySelectorAll('.group-header-row').forEach(r => r.remove());

    // Orijinal sırayı ilk çağrıda kaydet // Save original order on first execution
    if (!originalRowOrder) {
        originalRowOrder = Array.from(tableBody.querySelectorAll('tr'));
    }

    // "None" seçildiyse orijinal sırayı geri yükle // Restore original order when "None" is selected
    if (criteria === 'none') {
        originalRowOrder.forEach(row => tableBody.appendChild(row));
        return;
    }

    // Sadece gerçek veri satırlarını al // Get only actual data rows
    const rows = Array.from(tableBody.querySelectorAll('tr:not(.group-header-row)'));

    // data-* attribute'larından oku (innerText yerine — güvenilir)
    const getKey = (row) => {
        if (criteria === 'vendor') {
            return (row.getAttribute('data-vendor') || '').toLowerCase();
        } else if (criteria === 'date') {
            return (row.getAttribute('data-date') || '').substring(0, 7); // YYYY-MM
        }
        return '';
    };

    // Gruplara ayır // Group rows
    const groups = {};
    rows.forEach(row => {
        const key = getKey(row);
        if (!groups[key]) groups[key] = [];
        groups[key].push(row);
    });

    // Anahtarları sırala ve tabloya yaz // Sort group keys and render table
    Object.keys(groups).sort().forEach(key => {
        const icon = criteria === 'vendor' ? '👤' : '📅';
        const label = criteria === 'date'
            ? new Date(key + '-02').toLocaleString('en-GB', { month: 'long', year: 'numeric' })
            : key.charAt(0).toUpperCase() + key.slice(1);

        const headerRow = document.createElement('tr');
        headerRow.className = 'group-header-row';
        headerRow.innerHTML = `
            <td colspan="7" style="
                background:#f1f5f9; padding:8px 20px;
                font-size:11px; font-weight:800; color:#714B67;
                text-transform:uppercase; letter-spacing:0.8px;
                border-top:2px solid #e2e8f0; border-bottom:1px solid #e2e8f0;">
                ${icon} ${label}
                <span style="color:#94a3b8;font-weight:500;">(${groups[key].length} orders)</span>
            </td>`;
        tableBody.appendChild(headerRow);
        groups[key].forEach(row => tableBody.appendChild(row));
    });
}


// Yan paneli ve arkadaki overlay'i (karartmayı) kapatan fonksiyon
function closePanel() {
    const sidePanel = document.getElementById('sidePanel');
    const overlay = document.getElementById('overlay');
    
    if (sidePanel) sidePanel.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
}






// Tüm kutuları seçmeyi sağlayan fonksiyon // Select/Deselect all checkboxes
function toggleAllCheckboxes(master) {
    const checkboxes = document.querySelectorAll('.row-checkbox');
    checkboxes.forEach(cb => {
        cb.checked = master.checked;
    });
    updateBatchConfirmButton();
}


// purchase.js içinde:
function batchConfirmPurchases() {
    // 1. Seçili checkbox'ları bul // Get selected checkboxes
    const selectedIds = Array.from(document.querySelectorAll('.row-checkbox:checked'))
                             .map(cb => cb.value);

    if (selectedIds.length === 0) return;

    // 2. Sunucuya gönder // Send selected IDs to server
    fetch('/api/batch_confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedIds })
    }).then(res => res.json())
      .then(data => {
          if(data.status === 'success') {
              location.reload(); // Sayfayı yenileyerek güncel durumu göster // Refresh page to display updated status
          }
      });
}


// Seçim durumuna göre absolute barı açıp kapatan ve sayacı güncelleyen hatasız fonksiyon // Show/hide selection bar and update counter
function updateBatchConfirmButton() {
    const checkedBoxes = document.querySelectorAll('.row-checkbox:checked');
    const notificationBar = document.getElementById('selectionNotificationBar');
    const countBadge = document.getElementById('selectedCountBadge');
    
    if (checkedBoxes.length > 0) {
        // Yazım hatası düzeltildi: style.display doğrudan flex yapıldı
        if (notificationBar) notificationBar.style.display = 'flex';
        if (countBadge) countBadge.textContent = checkedBoxes.length;
    } else {
        if (notificationBar) notificationBar.style.display = 'none';
        
        // Hepsini seç kutusunu da sıfırla // Reset master checkbox
        const masterCheckbox = document.getElementById('selectAllCheckbox');
        if (masterCheckbox) masterCheckbox.checked = false;
    }
}

// Çarpı butonuna basıldığında tüm seçimleri sıfırlayan fonksiyon // Clear all selected rows
function clearAllSelections() {
    // 1. Tüm satır checkbox'larının işaretini kaldır
    const checkboxes = document.querySelectorAll('.row-checkbox');
    checkboxes.forEach(cb => {
        cb.checked = false;
    });
    
    // 2. Tablo başlığındaki "Hepsini Seç" checkbox'ını sıfırla
    const masterCheckbox = document.getElementById('selectAllCheckbox');
    if (masterCheckbox) {
        masterCheckbox.checked = false;
    }
    
    // 3. Barı gizlemesi için mevcut durum kontrol fonksiyonunu tetikle
    updateBatchConfirmButton();
}



function exportSelectedToExcel() {
    const selectedIds = Array.from(document.querySelectorAll('.row-checkbox:checked'))
                            .map(cb => cb.value);

    if (selectedIds.length === 0) {
        alert("Please select orders to export first!");
        return;
    }

    // Seçilenleri filtrele
    const dataToExport = allPurchases.filter(p => selectedIds.includes(String(p.id)));

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "ID,Order Name,Date,Vendor,Amount,Status\n";

    dataToExport.forEach(item => {
        csvContent += `${item.id},${item.name},${item.order_date},${item.vendor_name},${item.total_amount},${item.status}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "satinalma_siparisleri.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}


// Global değişken
let allPurchases = [];

// Sayfa yüklendiğinde veriyi çeken fonksiyon
async function fetchAllPurchases() {
    try {
        const res = await fetch('/api/get_all_purchases');
        allPurchases = await res.json();
        console.log("Data loaded successfully:", allPurchases);
    } catch (error) {
        console.error("Data fetch error:", error);
    }
}

// Dosya yüklendiğinde çalıştır
document.addEventListener('DOMContentLoaded', () => {
    fetchAllPurchases();
});



// ============================================================
// PURCHASE INVOICE — Sales paneliyle birebir aynı stil
// ============================================================

function showToast(message, type = 'success') {
    const existing = document.getElementById('toast-po');
    if (existing) existing.remove();
    const colors = { success: '#10b981', error: '#ef4444', info: '#6366f1' };
    const icons  = { success: '✅', error: '❌', info: 'ℹ️' };
    const t = document.createElement('div');
    t.id = 'toast-po';
    t.style.cssText = `position:fixed;bottom:20px;right:20px;background:${colors[type]};color:white;
        padding:12px 24px;border-radius:8px;font-size:14px;font-weight:500;z-index:9999;
        box-shadow:0 10px 15px -3px rgba(0,0,0,0.2);display:flex;align-items:center;gap:10px;
        transition:all 0.4s;transform:translateY(20px);opacity:0;`;
    t.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
    document.body.appendChild(t);
    setTimeout(() => { t.style.transform = 'translateY(0)'; t.style.opacity = '1'; }, 10);
    setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 400); }, 3000);
}

async function loadPurchaseInvoiceSection(purchaseId, data) {
    const section = document.getElementById('purchaseInvoiceSection');
    if (!section) return;

    section.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:10px;">⌛ Loading invoice information...</div>`;

    const hasInvoice    = data.has_invoice;
    const invoiceId     = data.invoice_id;
    const invoiceNumber = data.invoice_number;
    const invoiceStatus = data.invoice_status;
    const invoiceDate   = data.invoice_date;
    const invoiceAmount = data.invoice_amount || data.total_amount || 0;
    const orderStatus   = data.status;

    if (hasInvoice) {
        const isPaid     = invoiceStatus === 'paid';
        const badgeStyle = isPaid
            ? 'background:#dcfce7;color:#166534;border:1px solid #bbf7d0;'
            : 'background:#fef9c3;color:#854d0e;border:1px solid #fef08a;';

        section.innerHTML = `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px; margin-bottom: 50px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                    <span style="font-size:12px;font-weight:800;color:#714B67;text-transform:uppercase;letter-spacing:0.5px;">🧾 Invoice</span>
                    <span class="badge" style="${badgeStyle}padding:4px 12px;border-radius:50px;font-size:11px;font-weight:700;">
                        ${isPaid ? '✅ Paid' : '⏳ Draft'}
                    </span>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;">
                    <span style="color:#94a3b8;">Invoice No</span>
                    <strong style="color:#714B67;">${invoiceNumber}</strong>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;">
                    <span style="color:#94a3b8;">Amount</span>
                    <strong>£ ${parseFloat(invoiceAmount).toLocaleString('en-GB',{minimumFractionDigits:2})}</strong>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:14px;">
                    <span style="color:#94a3b8;">Date</span>
                    <strong>${invoiceDate || '—'}</strong>
                </div>
                ${!isPaid ? `
                <button onclick="markPurchaseInvoicePaid(${invoiceId}, ${purchaseId})"
                        style="width:100%;padding:11px;background:#10b981;color:white;border:none;
                               border-radius:8px;cursor:pointer;font-weight:700;font-size:13px;
                               transition:all 0.2s ease;">
                    ✅ Mark as Paid
                </button>` : `
                <button onclick="window.location.href='/invoices?purchase_id=${purchaseId}'"
                        style="width:100%;padding:14px;background:#0284c7;color:white;border:none;
                               border-radius:10px;cursor:pointer;font-weight:700;font-size:14px;
                               display:flex;align-items:center;justify-content:center;gap:8px;
                               transition:background 0.2s ease;"
                        onmouseover="this.style.background='#0369a1'"
                        onmouseout="this.style.background='#0284c7'">
                    📄 View Invoice
                </button>`}
            </div>
        `;
    } else {
        const canInvoice = orderStatus === 'confirmed' || orderStatus === 'invoiced';
        section.innerHTML = `
            <button onclick="${canInvoice ? `createPurchaseInvoice(${purchaseId})` : ''}"
                    ${!canInvoice ? 'disabled' : ''}
                    style="width:100%;padding:13px;background:${canInvoice ? '#714B67' : '#f1f5f9'};
                           color:${canInvoice ? 'white' : '#cbd5e1'};border:none;border-radius:10px;
                           cursor:${canInvoice ? 'pointer' : 'not-allowed'};font-weight:700;font-size:14px;
                           box-shadow:${canInvoice ? '0 2px 8px rgba(113,75,103,0.25)' : 'none'};">
                🧾 ${canInvoice ? 'Create Invoice' : 'Create Invoice (Confirm order first)'}
            </button>
        `;
    }
}

async function markPurchaseInvoicePaid(invoiceId, purchaseId) {
    if (!confirm('Mark this invoice as paid?')) return;
    try {
        const res  = await fetch(`/api/mark_invoice_paid/${invoiceId}`, { method: 'POST' });
        const data = await res.json();
        if (data.status === 'success') {
            showToast('Invoice marked as paid! ✅', 'success');
            const detailRes = await fetch(`/api/get_purchase_details/${purchaseId}`);
            const detail    = await detailRes.json();
            loadPurchaseInvoiceSection(purchaseId, detail);
        } else {
            showToast(data.message, 'error');
        }
    } catch (e) {
        showToast('Connection error', 'error');
    }
}



async function createPurchaseInvoice(purchaseId) {
    try {
        const res = await fetch('/api/create_invoice', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                purchase_id: purchaseId
            })
        });

        const data = await res.json();

        if (data.status === 'success') {
            showToast(`Invoice ${data.invoice_number} created successfully!`, 'success');

            // Refresh invoice section
            const detailRes = await fetch(`/api/get_purchase_details/${purchaseId}`);
            const detail = await detailRes.json();

            loadPurchaseInvoiceSection(purchaseId, detail);

        } else {
            showToast(data.message || 'Invoice creation failed.', 'error');
        }

    } catch (error) {
        console.error('Invoice creation error:', error);
        showToast('Connection error.', 'error');
    }
}
