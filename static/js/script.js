// ==========================================
// 1. GLOBAL DEĞİŞKENLER VE DURUM (STATE)// 1. GLOBAL VARIABLES AND STATE
// ==========================================
const searchInput = document.getElementById('globalSearch');
const startDateInput = document.getElementById('startDate');
const endDateInput = document.getElementById('endDate');
const clearDateBtn = document.getElementById('clearDate');

// Yeni sunucu tabanlı arama ve sayfalama durumu // New server-based search and pagination state
let salesState = { page: 1, per_page: 15, status: 'all', search: '', date_from: '', date_to: '', group_by: '' };
let searchTimeout;

// ==========================================
// 2. YARDIMCI FONKSİYONLAR // 2. HELPER FUNCTIONS
// ==========================================

function showToast(message, type = 'success') {
    // Önceki varsa temizle // Clear existing if any
    const existing = document.getElementById('toast-notification');
    if (existing) existing.remove();

    // Renk paleti // Color palette
    const config = {
        success: { bg: '#10b981', icon: '✅' },
        error:   { bg: '#ef4444', icon: '❌' },
        info:    { bg: '#6366f1', icon: 'ℹ️' }
    };
    const c = config[type] || config.info;

    const toast = document.createElement('div');
    toast.id = 'toast-notification';
    toast.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: ${c.bg};
        color: white;
        padding: 12px 24px;
        border-radius: 8px;
        font-family: sans-serif;
        font-size: 14px;
        font-weight: 500;
        box-shadow: 0 10px 15px -3px rgba(0,0,0,0.2);
        z-index: 9999;
        display: flex;
        align-items: center;
        gap: 10px;
        transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
        transform: translateY(20px);
        opacity: 0;
    `;
    toast.innerHTML = `<span>${c.icon}</span> <span>${message}</span>`;
    document.body.appendChild(toast);

    // Animasyon
    setTimeout(() => {
        toast.style.transform = 'translateY(0)';
        toast.style.opacity = '1';
    }, 10);

    // Otomatik kapat
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => toast.remove(), 400);
    }, 3000);
}





function getBadgeHTML(status) {
    const map = {
        confirmed: { style: 'background:#dcfce7;color:#166534;border:1px solid #bbf7d0', label: '● Confirmed' },
        invoiced:  { style: 'background:#dcfce7;color:#166534;border:1px solid #bbf7d0', label: '● Confirmed' },
        draft:     { style: 'background:#fef9c3;color:#854d0e;border:1px solid #fef08a', label: '● Draft' },
        cancelled: { style: 'background:#fee2e2;color:#991b1b;border:1px solid #fca5a5', label: '● Cancelled' },
    };
    const b = map[status] || map.draft;
    return `<span class="badge" style="${b.style};padding:4px 10px;border-radius:50px;font-size:11px;font-weight:700;">${b.label}</span>`;
}

function showSkeletonRows(tbody, count = 10) {
    tbody.innerHTML = Array.from({ length: count }, () => `
        <tr>
            ${Array.from({ length: 8 }, () => `
                <td><div style="height:14px;background:linear-gradient(90deg,#f1f5f9 25%,#e2e8f0 50%,#f1f5f9 75%);background-size:200% 100%;border-radius:4px;animation:shimmer 1.2s infinite;"></div></td>
            `).join('')}
        </tr>
    `).join('');
}

function closePanel() {
    const sidePanel = document.getElementById('sidePanel');
    const overlay = document.getElementById('overlay');
    if (sidePanel) sidePanel.classList.remove('open');
    if (overlay) overlay.style.display = 'none';
}

function closeModal() {
    const modal = document.getElementById('newOrderModal');
    if (modal) modal.style.display = 'none';
}

// ==========================================
// 3. TOPLU İŞLEMLER (BULK ACTIONS) & EXPORT
// BULK ACTIONS & EXPORT
// ==========================================

function updateBulkActionsUI() {
    const checked = document.querySelectorAll('.row-checkbox:checked').length;
    const bulkArea = document.getElementById('bulkActionsArea');

    if (bulkArea) {
        bulkArea.style.display = checked > 0 ? 'inline-flex' : 'none';
        const countSpan = document.getElementById('bulkCount');
        if (countSpan) countSpan.textContent = checked;
    }
}

async function bulkValidateOrders() {
    const checked = Array.from(document.querySelectorAll('.row-checkbox:checked')).map(cb => cb.value);

    if (checked.length === 0) {
        showToast('No orders selected', 'error');
        return;
    }

    try {
        const res = await fetch('/api/validate-bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_names: checked })
        });
        const data = await res.json();

        if (data.status === 'success') {
            showToast(data.message, 'success');
            setTimeout(() => loadSalesTable(), 1200);
        } else {
            showToast('Error: ' + data.message, 'error');
        }
    } catch (e) {
        console.error(e);
        showToast('Connection error', 'error');
    }
}

function exportToCSV() {
    const rows = document.querySelectorAll('table tbody tr');
    let csv = 'Order Ref,Date,Customer,Amount,Status\n';

    rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length > 1) {
            const ref     = cells[1]?.textContent.trim() || '';
            const date    = cells[2]?.textContent.trim() || '';
            const cust    = cells[3]?.textContent.trim() || '';
            const amount  = cells[4]?.textContent.trim() || '';
            const status  = cells[5]?.textContent.replace('●', '').trim().toUpperCase() || '';
            csv += `"${ref}","${date}","${cust}","${amount}","${status}"\n`;
        }
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `sales_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    showToast('CSV downloaded', 'success');
}

function setupBulkUI() {
    let bulkArea = document.getElementById('bulkActionsArea');
    if (bulkArea) return;

    const filterArea = document.querySelector('.search-filter-area');
    if (!filterArea) return;

    bulkArea = document.createElement('div');
    bulkArea.id = 'bulkActionsArea';
    // Sıkışmayı önlemek için fixed genişlik yerine esnek (flex) yapı
    bulkArea.style.cssText = `
        display: none;
        gap: 12px;
        background: #f8fafc;
        padding: 10px 20px;
        border-radius: 8px;
        margin-bottom: 15px;
        align-items: center;
        border: 1px solid #e2e8f0;
        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
    `;
    bulkArea.innerHTML = `
        <span style="font-weight: 600; color: #475569; font-size: 13px;">
            <span id="bulkCount">0</span> Orders selected
        </span>
        <button id="bulkValidateBtn" style="background:#059669; color:white; border:none; padding:6px 14px; border-radius:6px; cursor:pointer; font-size:12px;">✅ Approve</button>
        <button id="csvExportBtn" style="background:#2563eb; color:white; border:none; padding:6px 14px; border-radius:6px; cursor:pointer; font-size:12px;">📊 Export CSV</button>
    `;
    filterArea.parentNode.insertBefore(bulkArea, filterArea.nextSibling);

    document.getElementById('bulkValidateBtn').addEventListener('click', bulkValidateOrders);
    document.getElementById('csvExportBtn').addEventListener('click', exportToCSV);
}

// ==========================================
// 4. TABLO YÜKLEME VE FİLTRELEME
// TABLE LOADING AND FILTERING
// ==========================================

function applyFilters() {
    salesState.page = 1;
    const dateFrom = document.getElementById('startDate')?.value || '';
    const dateTo   = document.getElementById('endDate')?.value || '';

    salesState.date_from = dateFrom;
    salesState.date_to   = dateTo;

    loadSalesTable();
}

async function loadSalesTable() {
    const tbody = document.querySelector('table tbody');
    if (!tbody) return;

    // Checkbox kolonunu başlığa ekle
    const thead = document.querySelector('table thead');
    if (thead) {
        const headerRow = thead.querySelector('tr');
        if (headerRow && !headerRow.querySelector('.header-checkbox')) {
            const checkCell = document.createElement('th');
            checkCell.className = 'header-checkbox';
            checkCell.style.cssText = 'text-align:center; width: 40px;';
            const checkInput = document.createElement('input');
            checkInput.type = 'checkbox';
            checkInput.id = 'selectAllCheckbox';
            checkInput.style.cssText = 'width: 18px; height: 18px; cursor: pointer; accent-color: #714B67;';
            checkCell.appendChild(checkInput);
            headerRow.insertBefore(checkCell, headerRow.firstChild);

            checkInput.addEventListener('change', function() {
                document.querySelectorAll('.row-checkbox').forEach(cb => {
                    cb.checked = this.checked;
                });
                updateBulkActionsUI();
            });
        }
    }

    showSkeletonRows(tbody);

    const params = new URLSearchParams({
        page:      salesState.page,
        per_page:  salesState.per_page,
        status:    salesState.status === 'all' ? '' : salesState.status,
        search:    salesState.search,
        date_from: salesState.date_from || '',
        date_to:   salesState.date_to || '',
        group_by:  salesState.group_by || ''
    });

    try {
        const res  = await fetch('/api/sales?' + params);
        const data = await res.json();

        if (data.error) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#ef4444;">Error: ${data.error}</td></tr>`;
            return;
        }

        tbody.innerHTML = data.sales.map(s => {
            const bgColor = s.status === 'cancelled'
                ? 'background-color:rgba(239,68,68,0.04);opacity:0.8;'
                : s.status === 'draft'
                ? 'background-color:rgba(250,204,21,0.04);'
                : '';

            return `
            <tr class="sales-row" data-name="${s.name}"
                data-customer="${s.customer_name && s.customer_name !== 'null' && s.customer_name !== 'undefined' ? s.customer_name : ''}"
                data-customer-id="${s.external_id || ''}"
                data-email="${s.smart_email}" data-phone="${s.smart_phone}"
                data-country="${s.country_name}" data-status="${s.status}"
                data-amount="${s.total_amount}"
                style="cursor:pointer;${bgColor}">
                <td style="text-align:center;" onclick="event.stopPropagation();"><input type="checkbox" class="row-checkbox" value="${s.name}" /></td>
                <td>#${s.external_id}</td>
                <td>${s.order_date}</td>
                <td>${s.customer_name && s.customer_name !== 'null' ? s.customer_name : ('Customer #' + s.external_id)}</td>
                <td>£ ${parseFloat(s.total_amount).toFixed(2)}</td>
                <td>${getBadgeHTML(s.status)}</td>
                <td style="text-align:center;" onclick="event.stopPropagation();">
                    <div class="action-buttons">
                        ${s.status !== 'confirmed' && s.status !== 'cancelled'
                            ? `<button class="btn-action btn-check" onclick="event.stopPropagation(); validateOrder('${s.name}')" title="Approve">✔</button>`
                            : ''}
                        ${s.status !== 'cancelled'
                            ? `<button class="btn-action btn-mini-cancel" onclick="event.stopPropagation(); cancelOrder('${s.name}')" title="Cancel">✕</button>`
                            : '<span class="lock-icon">🔒</span>'}
                    </div>
                </td>
            </tr>
        `;
        }).join('');

        // Checkbox listeners
        document.querySelectorAll('.row-checkbox').forEach(cb => {
            cb.addEventListener('change', function(e) {
                e.stopPropagation();
                updateBulkActionsUI();
            });
        });

        // Group By görsel başlıkları uygula
        applyGroupHeaders(currentGroupBy);

        // Sayfalama Yazıları
        const pageInfo = document.getElementById('pageInfo');
        if (pageInfo) pageInfo.innerText = `Sayfa ${data.page} / ${data.total_pages}`;

        const prevBtn = document.getElementById('prevPage');
        const nextBtn = document.getElementById('nextPage');
        if (prevBtn) prevBtn.disabled = data.page <= 1;
        if (nextBtn) nextBtn.disabled = data.page >= data.total_pages;

    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#ef4444;">Connection error.</td></tr>`;
        console.error(e);
    }
}

// ==========================================
// 5. SİPARİŞ DETAYLARI VE AKSİYONLAR
// ORDER DETAILS AND ACTIONS
// ==========================================

async function openOrderDetails(trElement) {
    const orderRef = trElement.getAttribute('data-name');
    const customerName = trElement.getAttribute('data-customer');
    const email = trElement.getAttribute('data-email');
    const phone = trElement.getAttribute('data-phone');
    const country = trElement.getAttribute('data-country');
    const status = trElement.getAttribute('data-status');
    const isConfirmed = status === 'confirmed' || status === 'invoiced';
    const totalAmount = trElement.getAttribute('data-amount') || "0.00";

    const panelBody = document.getElementById('panelBody');

    panelBody.innerHTML = `
        <div style="background: linear-gradient(135deg, #714B67 0%, #4a2f43 100%); padding: 25px; border-radius: 12px; margin-bottom: 25px; color: white; display: flex; justify-content: space-between; align-items: center;">
            <div>
                <small style="opacity: 0.8;">ORDER REFERENCE</small>
                <h2 style="margin: 5px 0 0 0;">${orderRef}</h2>
            </div>
            <div style="text-align: right;">
                <small style="opacity: 0.8;">TOTAL AMOUNT</small>
                <h2 style="margin: 5px 0 0 0; color: #fbbf24;">£ ${parseFloat(totalAmount).toFixed(2)}</h2>
            </div>
        </div>

        <div style="margin-bottom: 30px;">
            <h4 style="border-bottom: 2px solid #f1f5f9; padding-bottom: 10px; color: #475569; margin-bottom: 20px;">Customer Information</h4>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                <div>
                    <p style="font-size:11px; color:#94a3b8; margin:0 0 5px 0; text-transform: uppercase;">Name</p>
                    <strong style="color: #1e293b;">${customerName}</strong>
                </div>
                <div>
                    <p style="font-size:11px; color:#94a3b8; margin:0 0 5px 0; text-transform: uppercase;">Country</p>
                    <strong style="color: #1e293b;">🌍 ${country}</strong>
                </div>
                <div style="grid-column: span 2; margin-top: 5px;">
                    <p style="font-size:11px; color:#94a3b8; margin:0 0 5px 0; text-transform: uppercase;">Email</p>
                    <strong style="color: #1e293b;">📧 ${email}</strong>
                </div>
                <div style="grid-column: span 2;">
                    <p style="font-size:11px; color:#94a3b8; margin:0 0 5px 0; text-transform: uppercase;">Phone</p>
                    <strong style="color: #1e293b;">📞 ${phone || 'No phone number'}</strong>
                </div>
            </div>
        </div>

        <div style="margin-bottom: 25px; max-width:100%; overflow-x:hidden;">
            <h4 style="border-bottom: 2px solid #f1f5f9; padding-bottom: 10px; color: #475569; margin-bottom: 15px;">Order Items</h4>
            <div id="itemsLoader" style="text-align:center; padding:20px; color:#94a3b8;">⌛ Loading...</div>
            <table id="itemsTable" style="width:100%; border-collapse:collapse; font-size:13px; display:none; table-layout:fixed; word-break:break-word;">
                <thead>
                    <tr style="color: #94a3b8; text-align: left; border-bottom: 1px solid #f1f5f9;">
                        <th style="padding: 8px 0;">PRODUCT</th>
                        <th style="padding: 8px 0; text-align: center;">QTY</th>
                        <th style="padding: 8px 0; text-align: right;">PRICE</th>
                    </tr>
                </thead>
                <tbody id="itemsList"></tbody>
            </table>
        </div>

        <div style="margin-top: 30px; display: flex; flex-direction: column; gap: 12px; width: 100%; box-sizing: border-box;">
            ${isConfirmed ?
                `<div style="padding:16px; border-radius:12px; text-align:center; font-weight:bold; background:#f1f5f9; color:#22c55e; border:1px solid #22c55e; box-sizing:border-box;">✔ Validated</div>` :
                `<button id="panelValidateBtn" onclick="validateOrder('${orderRef}')" style="padding:16px; border-radius:12px; font-weight:bold; border:none; cursor:pointer; background:#22c55e; color:white; box-sizing:border-box;">✅ Validate Order</button>`
            }

            <div style="display: flex; gap: 10px;">
                <button onclick="window.print()" ${!isConfirmed ? 'disabled' : ''}
                    style="flex: 1; padding: 12px; border-radius: 10px; font-weight: 600; border: 1px solid #cbd5e1;
                    background: ${isConfirmed ? 'white' : '#f8fafc'};
                    color: ${isConfirmed ? '#475569' : '#cbd5e1'};
                    cursor: ${isConfirmed ? 'pointer' : 'not-allowed'};">
                    🖨️ Print
                </button>
                <button onclick="window.location.href='mailto:${email}'" ${!isConfirmed ? 'disabled' : ''}
                    style="flex: 1; padding: 12px; border-radius: 10px; font-weight: 600; border: 1px solid #cbd5e1;
                    background: ${isConfirmed ? 'white' : '#f8fafc'};
                    color: ${isConfirmed ? '#475569' : '#cbd5e1'};
                    cursor: ${isConfirmed ? 'pointer' : 'not-allowed'};">
                    📧 Mail
                </button>
            </div>

            <!-- Faturalama Bölümü — loadSaleInvoiceSection tarafından doldurulur -->
            <div id="invoiceSection"></div>
        </div>
    `;

    document.getElementById('sidePanel').classList.add('open');
    document.getElementById('overlay').style.display = 'block';

    try {
        const response = await fetch(`/get_order_items/${orderRef}`);
        const items = await response.json();
        const loader = document.getElementById('itemsLoader');
        const table = document.getElementById('itemsTable');
        const listBody = document.getElementById('itemsList');

        if (items && items.length > 0) {
            loader.style.display = 'none';
            table.style.display = 'table';
            listBody.innerHTML = items.map(item => `
                <tr style="border-bottom: 1px solid #eee;">
                    <td style="padding: 10px 0; color: #1e293b;">${item.product_name}</td>
                    <td style="text-align: center; font-weight: bold;">x${item.product_uom_qty}</td>
                    <td style="text-align: right;">£ ${parseFloat(item.price_unit).toFixed(2)}</td>
                </tr>
            `).join('');
        } else {
            loader.innerHTML = "No products found.";
        }
    } catch (e) {
        document.getElementById('itemsLoader').innerHTML = "Data loading error.";
    }

    // Fatura durumunu çek ve bölümü render et
    await loadSaleInvoiceSection(orderRef, status);
}

async function loadSaleInvoiceSection(orderRef, orderStatus) {
    const invoiceSection = document.getElementById('invoiceSection');
    if (!invoiceSection) return;

    invoiceSection.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:10px;">⌛ Loading invoice data...</div>`;

    try {
        const res  = await fetch(`/api/sales/get_invoice/${encodeURIComponent(orderRef)}`);
        const data = await res.json();

        if (data.status === 'error') {
            invoiceSection.innerHTML = `<div style="color:#ef4444;font-size:13px;">${data.message}</div>`;
            return;
        }

        if (data.has_invoice) {
            // Fatura var
            const isPaid   = data.invoice_status === 'paid';
            const badgeStyle = isPaid
                ? 'background:#dcfce7;color:#166534;border:1px solid #bbf7d0;'
                : 'background:#fef9c3;color:#854d0e;border:1px solid #fef08a;';
            const badgeText = isPaid ? '✅ Paid' : '⏳ Draft';

            invoiceSection.innerHTML = `
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px; margin-bottom: 50px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                        <span style="font-size:12px;font-weight:800;color:#714B67;text-transform:uppercase;letter-spacing:0.5px;">🧾 Invoice</span>
                        <span class="badge" style="${badgeStyle}padding:4px 12px;border-radius:50px;font-size:11px;font-weight:700;">${badgeText}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;">
                        <span style="color:#94a3b8;">Invoice No</span>
                        <strong style="color:#714B67;">${data.invoice_number}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;">
                        <span style="color:#94a3b8;">Amount</span>
                        <strong>£ ${parseFloat(data.total_amount).toLocaleString('en-GB',{minimumFractionDigits:2})}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:14px;">
                        <span style="color:#94a3b8;">Date</span>
                        <strong>${data.invoice_date || '—'}</strong>
                    </div>
                    ${!isPaid ? `
                    <button onclick="markSaleInvoicePaid(${data.invoice_id}, '${orderRef}')"
                            style="width:100%;padding:11px;background:#10b981;color:white;border:none;
                                   border-radius:8px;cursor:pointer;font-weight:700;font-size:13px;">
                        ✅ Mark as Paid
                    </button>` : `
                    <div style="display:flex;flex-direction:column;gap:8px;">
                        
                        <button onclick="window.location.href='/sales/invoice/${orderRef}'"
                                style="width:100%;padding:11px;background:#0284c7;color:white;border:none;
                                       border-radius:8px;cursor:pointer;font-weight:700;font-size:13px;
                                       display:flex;align-items:center;justify-content:center;gap:8px;">
                            📄 View Invoice
                        </button>
                    </div>`}
                </div>
            `;
        } else {
            // Fatura yok //No invoice
            if (orderStatus === 'confirmed' || orderStatus === 'invoiced') {
                invoiceSection.innerHTML = `
                    <button onclick="createSaleInvoice('${orderRef}')"
                            style="width:100%;padding:13px;background:#714B67;color:white;border:none;
                                   border-radius:10px;cursor:pointer;font-weight:700;font-size:14px;
                                   box-shadow:0 2px 8px rgba(113,75,103,0.25);">
                        🧾 Create Invoice
                    </button>
                `;
            } else {
                invoiceSection.innerHTML = `
                    <button disabled
                            style="width:100%;padding:13px;background:#f1f5f9;color:#cbd5e1;border:none;
                                   border-radius:10px;font-weight:700;font-size:14px;cursor:not-allowed;">
                        🧾 Create Invoice (Confirm order first)
                    </button>
                `;
            }
        }
    } catch (e) {
        invoiceSection.innerHTML = `<div style="color:#ef4444;font-size:13px;">Failed to load invoice data.</div>`;
    }
}

async function createSaleInvoice(orderRef) {
    if (!confirm(`Create invoice for ${orderRef}?`)) return;
    try {
        const res  = await fetch('/api/sales/create_invoice', {
            method:  'POST',
            headers: {'Content-Type': 'application/json'},
            body:    JSON.stringify({order_ref: orderRef})
        });
        const data = await res.json();
        if (data.status === 'success') {
            showToast(`Invoice created ${data.invoice_number}`, 'success');
            // Panel'i yenile
            const row = document.querySelector(`tr[data-name="${orderRef}"]`);
            if (row) await loadSaleInvoiceSection(orderRef, row.getAttribute('data-status'));
            else await loadSaleInvoiceSection(orderRef, 'confirmed');
        } else {
            showToast(data.message, 'error');
        }
    } catch (e) {
        showToast('Connection error', 'error');
    }
}

async function markSaleInvoicePaid(invoiceId, orderRef) {
    if (!confirm('Mark invoice as paid?')) return;
    try {
        const res  = await fetch(`/api/sales/mark_invoice_paid/${invoiceId}`, {method: 'POST'});
        const data = await res.json();
        if (data.status === 'success') {
            showToast('Invoice marked as paid! ✅', 'success');
            await loadSaleInvoiceSection(orderRef, 'confirmed');
        } else {
            showToast(data.message, 'error');
        }
    } catch (e) {
        showToast('Connection error', 'error');
    }
}

async function validateOrder(orderId) {
    try {
        const response = await fetch(`/api/validate_order/${orderId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        const result = await response.json();

        if (result.status === 'success') {
            showToast("Order confirmed!", 'success');
            setTimeout(() => window.location.reload(), 1200);
        } else {
            showToast("Error: " + (result.message || "Could not update"), 'error');
        }
    } catch (error) {
        showToast("Connection error", 'error');
    }
}

async function cancelOrder(orderRef) {
    if (!confirm(`Are you sure you want to cancel order ${orderRef}?`)) {
        return;
    }

    try {
        const response = await fetch(`/api/cancel_order/${orderRef}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        const result = await response.json();

        if (result.status === 'success') {
            showToast(result.message, 'success');
            setTimeout(() => window.location.reload(), 1200);
        } else {
            showToast("Operation failed: " + result.message, 'error');
        }
    } catch (error) {
        showToast("A connection error occurred.", 'error');
    }
}

// ==========================================
// 6. YENİ SİPARİŞ MODALI & ÜRÜN/MÜŞTERİ ARAMA
// NEW ORDER MODAL & PRODUCT/CUSTOMER SEARCH
// ==========================================

function addNewOrder() {
    const modal = document.getElementById('newOrderModal');
    if (modal) {
        modal.style.display = 'flex';
        loadModalProducts();
        loadInitialCustomers();
    }
}

async function loadInitialCustomers() {
    try {
        const response = await fetch('/api/search_customers?term=');
        const data = await response.json();
        renderCustomerOptions(data);
    } catch (e) {
        console.error("Müşteri yükleme hatası:", e);
    }
}

function renderCustomerOptions(customers) {
    const mSelect = document.getElementById('modalCustomerSelect');
    if (!mSelect) return;

    mSelect.innerHTML = '<option value="">Select customer...</option>';
    customers.forEach(cust => {
        const opt = document.createElement('option');
        opt.value = cust.external_id;
        opt.textContent = `${cust.name} (${cust.country || 'N/A'})`;
        mSelect.appendChild(opt);
    });
}

// Modal içi Select-Box için ürünler // Products for modal select box
async function loadModalProducts() {
    const pSelect = document.getElementById('modalProductSelect');
    if (!pSelect || pSelect.options.length > 1) return;

    try {
        const response = await fetch('/api/products');
        const products = await response.json();
        products.forEach(p => {
            let opt = document.createElement('option');
            opt.value = p.id;
            opt.text = p.display_name;
            opt.dataset.price = p.price;
            pSelect.appendChild(opt);
        });
    } catch (e) {
        console.error("Ürün yükleme hatası:", e);
    }
}

// Modal içi Input Arama (Autocomplete) için ürünleri yükleyen fonksiyon (Eski dosyadan kurtarıldı)
// Function that loads products for modal input search (autocomplete) (removed from old file)
function loadInitialProducts(term = "") {
    const selectBox = document.getElementById('productResultsSelect');
    if (!selectBox) return;

    fetch('/api/products')
        .then(response => response.json())
        .then(products => {
            let filtered;
            if (term.length >= 2) {
                filtered = products.filter(p =>
                    p.display_name.toLowerCase().includes(term.toLowerCase())
                ).slice(0, 20);
            } else {
                filtered = products.slice(0, 5);
            }

            selectBox.innerHTML = '';

            if (filtered.length > 0) {
                selectBox.style.display = 'block';
                filtered.forEach(p => {
                    const option = document.createElement('option');
                    option.value = p.display_name;
                    option.dataset.price = p.price;
                    option.text = `📦 ${p.display_name} - £${p.price}`;
                    selectBox.appendChild(option);
                });
            } else {
                selectBox.style.display = 'none';
            }
        });
}

function calculateNewOrderTotal() {
    const priceInput = document.getElementById('modalPrice');
    const qtyInput = document.getElementById('modalQty');
    const totalDisplay = document.getElementById('liveTotalDisplay');

    if (priceInput && qtyInput && totalDisplay) {
        const qty = parseFloat(qtyInput.value) || 0;
        const price = parseFloat(priceInput.value) || 0;
        const total = qty * price;
        totalDisplay.innerText = `£ ${total.toFixed(2)}`;
    }
}

async function confirmNewOrder() {
    const customerSelect = document.getElementById('modalCustomerSelect');
    const productNameInput = document.getElementById('productSearchInput');
    const priceInput = document.getElementById('modalPrice');
    const qtyInput = document.getElementById('modalQty');

    const customerId = customerSelect.value;
    const productName = productNameInput.value;
    const price = parseFloat(priceInput.value);
    const qty = parseInt(qtyInput.value);
    const totalValue = price * qty;

    if (!customerId) {
        showToast("Select customer", 'error');
        return;
    }
    if (!productName || productName.trim() === "") {
        showToast("Select product", 'error');
        return;
    }
    if (!qty || qty <= 0) {
        showToast("Quantity must be 1 or greater", 'error');
        return;
    }

    const orderData = {
        customer: customerId,
        product_name: productName,
        price: price,
        qty: qty,
        total: totalValue
    };

    try {
        const response = await fetch('/api/create_order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        });

        const result = await response.json();

        if (result.status === 'success') {
            showToast('Order created!', 'success');
            setTimeout(() => window.location.reload(), 1200);
        } else {
            showToast('Error: ' + result.message, 'error');
        }
    } catch (err) {
        console.error("Error:", err);
        showToast("Order could not be created.", 'error');
    }
}











// ==========================================
// 4b. GROUP BY FONKSİYONLARI // GROUP BY FUNCTIONS
// ==========================================

let currentGroupBy = 'none';

function groupBy(criteria) {
    currentGroupBy = criteria;
    salesState.group_by = (criteria === 'none') ? '' : criteria;
    salesState.page = 1;
    loadSalesTable();
}

// Sunucudan gelen sıralı satırlara görsel grup başlıkları ekler
function applyGroupHeaders(criteria) {
    if (!criteria || criteria === 'none') return;

    const tbody = document.querySelector('table tbody');
    if (!tbody) return;

    // Önceki group header'ları temizle
    tbody.querySelectorAll('.group-header-row').forEach(r => r.remove());

    const rows = Array.from(tbody.querySelectorAll('tr:not(.group-header-row)'));
    let lastKey = null;

    rows.forEach(row => {
        let key = '';

        if (criteria === 'customer') {
            // Önce data-customer (gerçek isim), yoksa data-customer-id ile "Customer #12345"
            key = (row.getAttribute('data-customer') || '').trim();
            if (!key || key === 'None' || key === 'null' || key === 'undefined') {
                const cid = (row.getAttribute('data-customer-id') || '').trim();
                key = cid ? 'Customer #' + cid : '';
            }
        } else if (criteria === 'date') {
            // order_date td'sinden text oku (örn: "04 Jun 2024")
            const dateTd = row.children[2]; // checkbox(0), ref(1), date(2)
            const raw = dateTd ? dateTd.innerText.trim() : '';
            // "04 Jun 2024" → "June 2024"
            const parsed = new Date(raw);
            key = isNaN(parsed)
                ? raw
                : parsed.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
        }

        if (key !== lastKey) {
            lastKey = key;
            const icon = criteria === 'customer' ? '👤' : '📅';
            const headerRow = document.createElement('tr');
            headerRow.className = 'group-header-row';
            headerRow.innerHTML = `
                <td colspan="7" style="
                    background:#f1f5f9; padding:8px 20px;
                    font-size:11px; font-weight:800; color:#714B67;
                    text-transform:uppercase; letter-spacing:0.8px;
                    border-top:2px solid #e2e8f0; border-bottom:1px solid #e2e8f0;
                    pointer-events:none;">
                    ${icon} ${key || 'Unknown'}
                </td>`;
            tbody.insertBefore(headerRow, row);
        }
    });
}

// ==========================================
// 7. DOM YÜKLENDİ (EVENT LISTENERS)
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    // UI'ı kur ve Tabloyu AJAX ile yükle
    setupBulkUI();
    loadSalesTable();
    loadInitialProducts(); // Eski modal ürün araması için

    // Arama kutusu Event Listener
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            salesState.search = searchInput.value.trim();
            salesState.page   = 1;
            searchTimeout = setTimeout(() => loadSalesTable(), 300); // Debounce
        });
    }

    // Status (Taslak, Onaylı vb.) Filtreleri
    document.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            salesState.status = this.getAttribute('data-filter') || 'all';
            salesState.page   = 1;
            loadSalesTable();
        });
    });

    // Sayfalama (İleri-Geri) Butonları
    const prevBtn = document.getElementById('prevPage');
    const nextBtn = document.getElementById('nextPage');
    if (prevBtn) prevBtn.onclick = () => { if (salesState.page > 1) { salesState.page--; loadSalesTable(); } };
    if (nextBtn) nextBtn.onclick = () => { salesState.page++; loadSalesTable(); };

    // Tarih Aralığı Seçicileri (Yeni sistem)
    if (startDateInput) startDateInput.addEventListener('change', applyFilters);
    if (endDateInput) endDateInput.addEventListener('change', applyFilters);

    if (clearDateBtn) {
        clearDateBtn.onclick = () => {
            if (startDateInput) startDateInput.value = "";
            if (endDateInput) endDateInput.value = "";
            applyFilters();
        };
    }

    // Yan Panel Kapatma
    const overlay = document.getElementById('overlay');
    if (overlay) overlay.onclick = closePanel;

    document.addEventListener('keydown', (e) => {
        if (e.key === "Escape") {
            closePanel();
            closeModal();
        }
    });

    // Tablo Satırına Tıklama (Event Delegation)
    document.addEventListener('click', function(e) {
        const row = e.target.closest('tr.sales-row');
        if (!row) return;

        // Eğer checkbox'a veya onay/iptal butonlarına tıklanmadıysa detayı aç
        if (!e.target.closest('.row-checkbox') && !e.target.closest('.action-buttons')) {
            openOrderDetails(row);
        }
    });



    

    // MODAL: Müşteri Arama
    const mSearch = document.getElementById('modalCustomerSearch');
    if (mSearch) {
        mSearch.addEventListener('input', async (e) => {
            const term = e.target.value.trim();
            if (term.length === 0) {
                loadInitialCustomers();
                return;
            }
            if (term.length < 2) return;
            try {
                const response = await fetch(`/api/search_customers?term=${term}`);
                const data = await response.json();
                renderCustomerOptions(data);
            } catch (e) {
                console.error("Müşteri arama hatası:", e);
            }
        });
    }

    // MODAL: Ürün Seçme (Select Box)
    const mProdSelect = document.getElementById('modalProductSelect');
    if (mProdSelect) {
        mProdSelect.addEventListener('change', function() {
            const selectedOption = this.options[this.selectedIndex];
            const price = selectedOption.dataset.price || 0;
            const priceInput = document.getElementById('modalPrice');
            if (priceInput) priceInput.value = parseFloat(price).toFixed(2);
            calculateNewOrderTotal();
        });
    }

    // MODAL: Ürün Seçme (Autocomplete / Eski Sistemden)
    const productResultsSelect = document.getElementById('productResultsSelect');
    if (productResultsSelect) {
        productResultsSelect.addEventListener('input', function() {
            const selectedOption = this.options[this.selectedIndex];
            if (selectedOption) {
                const productName = selectedOption.value;
                const productPrice = selectedOption.dataset.price;

                document.getElementById('productSearchInput').value = productName;
                const priceInput = document.getElementById('modalPrice');

                if (priceInput && productPrice) {
                    priceInput.value = parseFloat(productPrice).toFixed(2);
                }
                calculateNewOrderTotal();
                this.style.display = 'none';
            }
        });
    }

    const productSearchInput = document.getElementById('productSearchInput');
    if (productSearchInput) {
        productSearchInput.addEventListener('input', function() {
            loadInitialProducts(this.value);
        });
    }

    document.getElementById('modalPrice')?.addEventListener('input', calculateNewOrderTotal);
    document.getElementById('modalQty')?.addEventListener('input', calculateNewOrderTotal);

    // Modal Dışına Tıklayarak Kapatma
    const modal = document.getElementById('newOrderModal');
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
    }
});





