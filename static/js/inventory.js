// --- 1. GLOBAL DEĞİŞKENLER --- // --- 1. GLOBAL VARIABLES ---
let currentPage = 1;
const perPage = 15;
let currentStatusFilter = 'all';
let currentSortCol = 'name';
let currentSortOrder = 'asc';
let selectedProductName = null;


// --- 2. SAYFA YÜKLENİNCE --- // --- 2. ON PAGE LOAD ---
document.addEventListener("DOMContentLoaded", () => {
    loadSummary();
    loadProducts();
});

// --- 3. FİLTRELEME VE SAYFALAMA --- // --- 3. FILTERING AND PAGINATION ---
function setFilter(status, btnElement) {
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.style.background = 'white';
        btn.style.color = '#475569';
        btn.style.border = '1.5px solid #e2e8f0';
    });

    // Aktif butonu vurgula  // Highlight active button
    btnElement.style.background = '#714B67';
    btnElement.style.color = 'white';
    btnElement.style.border = 'none';

    currentStatusFilter = status;
    currentPage = 1;
    loadProducts();
}



// --- 4. SIRALAMA --- // --- 4. SORTING ---
function handleSort(col) {
    if (currentSortCol === col) {
        currentSortOrder = (currentSortOrder === 'asc') ? 'desc' : 'asc';
    } else {
        currentSortCol = col;
        currentSortOrder = 'asc';
    }
    
    // UI simgelerini güncelle // Update sort icons
    document.querySelectorAll('.sort-span').forEach(el => el.innerText = '↕');
    document.getElementById(`sort-icon-${col}`).innerText = (currentSortOrder === 'asc') ? '↑' : '↓';
    
    loadProducts();
}

// --- 5. ÜRÜNLERİ YÜKLEME (ANA FONKSİYON) --- // --- 5. LOAD PRODUCTS (MAIN FUNCTION) ---
let totalPages = 1;  // ← YENİ global değişken // New global variable 

async function loadProducts() {
    const search = document.getElementById('invSearch')?.value || "";
    const url = `/api/inventory/products?search=${encodeURIComponent(search)}&status=${currentStatusFilter}&sort_by=${currentSortCol}&sort_order=${currentSortOrder}&page=${currentPage}&limit=${perPage}`;

    try {
        const res = await fetch(url);
        const data = await res.json();

        // Toplam sayfa sayısını güncelle // Update total page count
        totalPages = data.total_pages || 1;
        document.getElementById('pageIndicator').innerText = `Page ${currentPage} of ${totalPages}`;

        // Previous/Next butonlarını devre dışı bırak // Enable/disable Previous and Next buttons
        document.querySelector('[onclick="changePage(-1)"]').disabled = currentPage <= 1;
        document.querySelector('[onclick="changePage(1)"]').disabled = currentPage >= totalPages;

        const tbody = document.getElementById('inventoryTableBody');
        tbody.innerHTML = '';

        if (data.products && data.products.length > 0) {
            data.products.forEach(p => {
                let badgeClass = 'badge-green';
                let statusText = 'In Stock';
                if (p.stock_qty <= 0) { badgeClass = 'badge-red'; statusText = 'Out of Stock'; }
                else if (p.stock_qty <= 5) { badgeClass = 'badge-yellow'; statusText = 'Low Stock'; }

                const tr = document.createElement('tr');
                tr.onclick = () => openProductDetails(p.name);
                tr.style.cursor = 'pointer';
                tr.innerHTML = `
                    <td style="padding: 15px;">${p.name}</td>
                    <td>${p.default_code}</td>
                    <td>£ ${p.price.toFixed(2)}</td>
                    <td style="font-weight: bold;">${p.stock_qty}</td>
                    <td>£ ${p.total_value.toFixed(2)}</td>
                    <td><span class="badge ${badgeClass}">${statusText}</span></td>
                `;
                tbody.appendChild(tr);
            });
        } else {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px;">No products found...</td></tr>';
        }
    } catch(e) {
        console.error("Error loading inventory table:", e);
    }
}


function changePage(delta) {
    const newPage = currentPage + delta;
    if (newPage < 1 || newPage > totalPages) return;  // ← son sayfayı da kontrol et // Check page boundaries
    currentPage = newPage;
    loadProducts();
}


// --- 6. PANEL İŞLEMLERİ --- // --- 6. PANEL OPERATIONS ---
async function loadSummary() {
    try {
        const res = await fetch('/api/inventory/summary');
        const data = await res.json();
        document.getElementById('smTotalProducts').innerText = data.total_products || 0;
        document.getElementById('smTotalValue').innerText = '£ ' + (data.total_value || 0).toFixed(2);
        document.getElementById('smCriticalStock').innerText = data.critical_stock || 0;
        document.getElementById('smOutOfStock').innerText = data.out_of_stock || 0;
    } catch(e) { console.error("Failed to load summary data", e); }
}

async function openProductDetails(productName) {
    selectedProductName = productName;
    const res = await fetch(`/api/inventory/product/${encodeURIComponent(productName)}`);
    const p = await res.json();
    
    document.getElementById('panelProductName').innerText = p.name;
    document.getElementById('panelSKU').innerText = p.default_code;
    document.getElementById('panelPrice').innerText = '£ ' + p.price.toFixed(2);
    document.getElementById('panelStock').innerText = p.stock_qty;
    
    const historyBox = document.getElementById('panelHistory');
    historyBox.innerHTML = '';
    
    if (p.history && p.history.length > 0) {
        p.history.forEach(h => {
            const isIN = h.move_type === 'IN';
            historyBox.innerHTML += `
                <div class="history-item">
                    <div style="font-weight:bold; color:${isIN ? '#15803d' : '#b91c1c'}">
                        ${isIN ? '📥 Stock In' : '📤 Stock Out'} (${h.reference || 'Manual Adjustment'})
                    </div>
                    <div style="font-size:11px; color:#94a3b8;">${h.date} | Qty: ${h.qty}</div>
                </div>
            `;
        });
    } else {
        historyBox.innerHTML = '<div style="color:#64748b; text-align:center;">No movements yet.</div>';
    }
    
    document.getElementById('sidePanel').classList.add('active');
    document.getElementById('overlay').style.display = 'block';
}

function closePanel() {
    document.getElementById('sidePanel').classList.remove('active');
    document.getElementById('overlay').style.display = 'none';
}

async function submitStockUpdate() {
    const mode = document.getElementById('updateMode').value;
    const qty = document.getElementById('updateQty').value;
    const reference = document.getElementById('updateRef').value;
    const sku = document.getElementById('panelSKU').innerText;
    
    const res = await fetch('/api/inventory/update_stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ default_code: sku, mode: mode, qty: qty, reference: reference || 'Manual Update' })
    });
    
    const data = await res.json();
    if (data.status === 'success') {
        loadSummary();
        loadProducts();
        openProductDetails(selectedProductName);
    } else {
        alert(data.message);
    }
}



