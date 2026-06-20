/**
 * CRM.JS - Mini Odoo Kanban Borad Yönetimi Mini Odoo Kanban Board Management
 */

let allLeads = []; // State: Sunucudan gelen tüm fırsatlar // State: All opportunities coming from the server

// Sayfa ilk yüklendiğinde verileri çek // Fetch data when the page first loads
document.addEventListener("DOMContentLoaded", () => {
    loadLeads();
});

// 7. FİLTRELEME — Metin arama // 7. FILTERING — Text search
function filterLeads(query) {
    const q = query.toLowerCase().trim();
    const stages = ['new', 'qualified', 'proposition', 'won', 'lost'];

    stages.forEach(stage => {
        let visibleCount = 0;
        const cards = document.querySelectorAll(`#cards-${stage} .kanban-card`);
        cards.forEach(card => {
            const title   = card.querySelector('.card-title')?.innerText.toLowerCase() || '';
            const company = card.querySelector('.card-company')?.innerText.toLowerCase() || '';
            const stageMatch  = activeStagFilter === 'all' || card.id.includes('lead-') && allLeads.find(l => `lead-${l.id}` === card.id)?.status === activeStagFilter;
            const searchMatch = !q || title.includes(q) || company.includes(q);
            const visible = stageMatch && searchMatch;
            card.style.display = visible ? '' : 'none';
            if (visible) visibleCount++;
        });
        document.getElementById(`badge-${stage}`).innerText = visibleCount;
    });
}

// 8. AŞAMAYA GÖRE FİLTRE // 8. FILTER BY STAGE
let activeStagFilter = 'all';

function filterByStage(stage) {
    activeStagFilter = stage;
    const stages = ['all', 'new', 'qualified', 'proposition', 'won', 'lost'];

    // Buton stillerini güncelle // Update button styles
    stages.forEach(s => {
        const btn = document.getElementById(`stageBtn-${s}`);
        if (btn) btn.classList.toggle('active-stage-btn', s === stage);
    });

    // Sütunları göster/soluklaştır // Show or dim columns
    ['new', 'qualified', 'proposition', 'won', 'lost'].forEach(s => {
        const col = document.getElementById(`col-${s}`);
        if (col) col.style.opacity = (stage === 'all' || stage === s) ? '1' : '0.35';
    });

    // Mevcut arama filtresiyle birleştir // Combine with the current search filter
    const q = document.getElementById('searchInput')?.value || '';
    filterLeads(q);
}

// 9. DEĞERE GÖRE SIRALAMA // 9. SORT BY VALUE
const sortState = {}; // her sütun için 'asc' | 'desc' | null // 'asc' | 'desc' | null for each column

function sortColumn(stage) {
    const current = sortState[stage] || null;
    const next = current === 'desc' ? 'asc' : 'desc';
    sortState[stage] = next;

    // Butonu güncelle // Update button
    const btn = document.getElementById(`sort-${stage}`);
    if (btn) {
        btn.classList.remove('asc', 'desc');
        btn.classList.add(next);
        btn.innerText = next === 'desc' ? '↓' : '↑';
    }

    // Kartları sırala // Sort cards
    const container = document.getElementById(`cards-${stage}`);
    const cards = Array.from(container.querySelectorAll('.kanban-card'));

    cards.sort((a, b) => {
        const valA = parseFloat(a.querySelector('.card-value')?.innerText.replace(/[^0-9.]/g, '') || 0);
        const valB = parseFloat(b.querySelector('.card-value')?.innerText.replace(/[^0-9.]/g, '') || 0);
        return next === 'desc' ? valB - valA : valA - valB;
    });

    cards.forEach(card => container.appendChild(card));
}

async function loadLeads() {
    try {
        const res = await fetch('/api/crm/leads');
        allLeads = await res.json();
        renderKanban();
        const q = document.getElementById('searchInput')?.value || '';
        if (q) filterLeads(q);
    } catch (err) {
        console.error("Data loading error:", err);
    }
}

function renderKanban() {
    // Sütun konteynerlerini temizle // Clear column containers
    const stages = ['new', 'qualified', 'proposition', 'won', 'lost'];
    stages.forEach(stage => {
        document.getElementById(`cards-${stage}`).innerHTML = '';
        document.getElementById(`badge-${stage}`).innerText = '0';
    });

    // Her bir lead için kart oluşturup ilgili sütuna yerleştir // Create a card for each lead and place it in the respective column
    allLeads.forEach(lead => {
        const column = document.getElementById(`cards-${lead.status}`);
        if (column) {
            const card = document.createElement('div');
            card.className = `kanban-card card-${lead.status}`;
            card.id = `lead-${lead.id}`;
            card.setAttribute('draggable', 'true');
            
            // Sürükle-Bırak Event Dinleyicileri // Drag & Drop Event Listeners
            card.addEventListener('dragstart', (e) => {
                e.dataTransfer.setData('text/plain', lead.id);
            });

            // Tıklayınca Sağ Paneli Açma // Open Right Panel on Click
            card.addEventListener('click', () => {
                openSidePanel(lead);
            });

            card.innerHTML = `
                <div class="card-title">${lead.name}</div>
                <div class="card-company">${lead.company ? lead.company : 'Individual Customer'}</div>
                <div class="card-footer">
                    <span style="color:#64748b;">${lead.date_str}</span>
                    <span class="card-value">£ ${parseFloat(lead.value_estimate).toFixed(2)}</span>
                </div>
            `;
            column.appendChild(card);
            
            // Sayaç güncelleme // Update counter
            const badge = document.getElementById(`badge-${lead.status}`);
            badge.innerText = parseInt(badge.innerText) + 1;
        }
    });
}

// 2. HTML5 SÜRÜKLE - BIRAK (DRAG AND DROP) MANTIĞI // 2. HTML5 DRAG & DROP LOGIC
function allowDrop(e) {
    e.preventDefault();
    e.currentTarget.classList.add('drag-over');
}

function dragLeave(e) {
    e.currentTarget.classList.remove('drag-over');
}

async function drop(e, targetStatus) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    
    const leadId = e.dataTransfer.getData('text/plain');
    if (!leadId) return;

    // Arayüzde hemen güncelle (Optimistic UI) // Update UI immediately (Optimistic UI)
    const lead = allLeads.find(l => l.id == leadId);
    if (lead && lead.status !== targetStatus) {
        lead.status = targetStatus;
        renderKanban();

        // Veritabanını güncelle // Update the database
        try {
            await fetch('/api/crm/leads/update_status', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: leadId, status: targetStatus })
            });
            
            // Eğer doğrudan 'won' (kazanıldı) sütununa bırakıldıysa otomatik entegrasyonu sor/çalıştır // If dropped directly into the 'won' column, prompt/trigger auto integration
            if (targetStatus === 'won') {
                convertToSaleOrder(leadId);
            }
        } catch (err) {
            console.error("Status update error:", err);
        }
    }
}

// 3. YENİ FIRSAT MODAL KONTROLLERİ // 3. NEW OPPORTUNITY MODAL CONTROLS
function openNewLeadModal() {
    document.getElementById('newLeadModal').style.display = 'flex';
}

function closeNewLeadModal() {
    document.getElementById('newLeadModal').style.display = 'none';
    // Alanları sıfırla // Reset fields
    document.getElementById('formName').value = '';
    document.getElementById('formCompany').value = '';
    document.getElementById('formEmail').value = '';
    document.getElementById('formPhone').value = '';
    document.getElementById('formValue').value = '0.00';
    document.getElementById('formNotes').value = '';
}

async function saveNewLead() {
    const name = document.getElementById('formName').value.trim();
    if (!name) {
        alert("Please fill in the Contact Person field.");
        return;
    }

    const payload = {
        name: name,
        company: document.getElementById('formCompany').value.trim(),
        email: document.getElementById('formEmail').value.trim(),
        phone: document.getElementById('formPhone').value.trim(),
        value_estimate: document.getElementById('formValue').value,
        notes: document.getElementById('formNotes').value.trim()
    };

    try {
        const res = await fetch('/api/crm/leads/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.status === 'success') {
            closeNewLeadModal();
            loadLeads(); // Listeyi yenile // Refresh the list
        } else {
            alert("Error: " + result.message);
        }
    } catch (err) {
        console.error("Save error:", err);
    }
}

// 4. SAĞ DETAY PANELİ YÖNETİMİ // 4. RIGHT DETAIL PANEL MANAGEMENT
function openSidePanel(lead) {
    document.getElementById('crmSidePanel').classList.add('open');
    document.getElementById('sideOverlay').classList.add('open');

    const stageLabelMap = {
        new: ['New Lead', 'stage-new'],
        qualified: ['Qualified', 'stage-qualified'],
        proposition: ['Proposal Sent', 'stage-proposition'],
        won: ['🎉 Won', 'stage-won'],
        lost: ['❌ Lost', 'stage-lost'],
    };
    const [stageLabel, stageCls] = stageLabelMap[lead.status] || ['—', ''];

    const contentArea = document.getElementById('panelDetailsContent');
    contentArea.innerHTML = `
        <div class="detail-section-crm">
            <h4>Contact Information</h4>
            <div class="detail-row-crm">
                <span>Contact Person</span>
                <span>${lead.name}</span>
            </div>
            <div class="detail-row-crm">
                <span>Company</span>
                <span>${lead.company || 'Not Specified'}</span>
            </div>
            <div class="detail-row-crm">
                <span>Email</span>
                <span>${lead.email ? `<a href="mailto:${lead.email}" style="color:#714B67;">${lead.email}</a>` : 'Not Specified'}</span>
            </div>
            <div class="detail-row-crm">
                <span>Phone</span>
                <span>${lead.phone || 'Not Specified'}</span>
            </div>
        </div>

        <div class="detail-section-crm">
            <h4>Opportunity Information</h4>
            <div class="detail-row-crm">
                <span>Stage</span>
                <span><span class="stage-pill ${stageCls}">${stageLabel}</span></span>
            </div>
            <div class="detail-row-crm">
                <span>Estimated Value</span>
                <span style="color:#714B67; font-weight:700; font-size:15px;">£ ${parseFloat(lead.value_estimate).toFixed(2)}</span>
            </div>
            <div class="detail-row-crm">
                <span>Created Date</span>
                <span>${lead.date_str}</span>
            </div>
        </div>

        <div class="detail-section-crm">
            <h4>Meeting Notes</h4>
            <p style="font-size:13px; color:#475569; font-style:italic; margin:0; line-height:1.6;">
                ${lead.notes || 'No notes added yet.'}
            </p>
        </div>
    `;

    const actionArea = document.getElementById('panelActions');
    if (lead.status === 'won') {
        actionArea.innerHTML = `
            <div style="background:#dcfce7; color:#166534; text-align:center; padding:14px;
                        border-radius:10px; font-weight:700; border:1px solid #bbf7d0;">
                🎉 This opportunity has been successfully converted into a sale!
            </div>
            <button onclick="window.location.href='/sales'"
                    style="width:100%; margin-top:10px; padding:12px; background:#714B67; color:white;
                           border:none; border-radius:10px; font-weight:700; cursor:pointer;
                           box-shadow:0 2px 8px rgba(113,75,103,0.25);">
                🛍️ Go to Sales Page
            </button>
        `;
    } else if (lead.status === 'lost') {
        actionArea.innerHTML = `
            <div style="background:#fee2e2; color:#991b1b; text-align:center; padding:14px;
                        border-radius:10px; font-weight:700; border:1px solid #fecaca;">
                ❌ This opportunity has been marked as lost.
            </div>
        `;
    } else {
        actionArea.innerHTML = `
            <button onclick="convertToSaleOrder(${lead.id})"
                    style="width:100%; padding:14px; background:#10b981; color:white; border:none;
                           border-radius:10px; font-weight:700; font-size:14px; cursor:pointer;
                           box-shadow:0 2px 8px rgba(16,185,129,0.25);">
                ✔ Mark as Won & Create Sales Order
            </button>
            <button onclick="markAsLost(${lead.id})"
                    style="width:100%; margin-top:8px; padding:12px; background:none; color:#ef4444;
                           border:1px solid #fee2e2; border-radius:10px; font-weight:700;
                           font-size:13px; cursor:pointer;">
                ✕ Mark as Lost
            </button>
        `;
    }
}

function closeSidePanel() {
    document.getElementById('crmSidePanel').classList.remove('open');
    document.getElementById('sideOverlay').classList.remove('open');
}

// 5. KAYBEDILDI OLARAK İŞARETLE // 5. MARK AS LOST
async function markAsLost(leadId) {
    if (!confirm("Are you sure you want to mark this opportunity as lost?")) return;
    try {
        const res = await fetch('/api/crm/leads/update_status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: leadId, status: 'lost' })
        });
        const result = await res.json();
        if (result.status === 'success') {
            closeSidePanel();
            loadLeads();
        }
    } catch (err) {
        console.error("Error:", err);
    }
}

// 6. CRM -> SALES ENTEGRASYON TETİKLEYİCİSİ // 6. CRM -> SALES INTEGRATION TRIGGER
async function convertToSaleOrder(leadId) {
    if (!confirm("Do you want to mark this opportunity as won and automatically create a Draft Sales Order in the Sales module?")) {
        return;
    }

    try {
        const res = await fetch('/api/crm/leads/convert_to_sale', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: leadId })
        });
        const result = await res.json();
        
        if (result.status === 'success') {
            alert("✅ " + result.message);
            closeSidePanel();
            loadLeads(); // Değişen aşamayı görmek için veriyi yenile // Refresh data to see the changed stage
        } else {
            alert("Error: " + result.message);
        }
    } catch (err) {
        console.error("Conversion to sale error:", err);
    }
}



