let allCustomers = [];
let currentSortCol = 'name';
let currentSortOrder = 'asc';
let currentPage = 1;
const perPage = 15;
let totalPages = 1;
document.addEventListener("DOMContentLoaded", () => {
    fetchCustomersFromDB();
    loadCustomers();
    fetchCountries();
});

// Veritabanından veriyi bir kez çek ve değişkene ata // Fetch data from database once and store it in memory
async function fetchCustomersFromDB() {
    try {
        console.log("Step 1: Sending request to /api/customers...");
        const res = await fetch('/api/customers');
        
        if (!res.ok) {
            console.error("ERROR: Server returned an error code (500 or 404):", res.status);
            return;
        }

        const data = await res.json();
        console.log("Step 2: Data successfully received from API:", data);
        
        allCustomers = data.customers || [];
        console.log("Step 3: Number of customers loaded into memory:", allCustomers.length);
        
        updateSummaryCards();
        loadCustomers();
    } catch(e) {
        console.error("ERROR: JavaScript fetch request failed:", e);
    }
}

// Tabloyu filtreleyip, sıralayıp ekrana basar // Filter, sort and render table data

async function loadCustomers() {
    const search = document.getElementById('custSearch')?.value || "";
    const url = `/api/customers?search=${encodeURIComponent(search)}&sort_by=${currentSortCol}&sort_order=${currentSortOrder}&page=${currentPage}&limit=${perPage}`;

    try {
        const res = await fetch(url);
        const data = await res.json();

        // 1. Sayfa bilgisini güncelle // 1. Update page information
        totalPages = data.total_pages || 1;
        document.getElementById('pageIndicator').innerText = `Page ${currentPage} of ${totalPages}`;

        // 2. Butonları seç // 2. Select buttons
        const prevBtn = document.querySelector('[onclick="changePage(-1)"]');
        const nextBtn = document.querySelector('[onclick="changePage(1)"]');

        // 3. Prev Butonu Mantığı // 3. Previous button logic
        if (currentPage <= 1) {
            prevBtn.disabled = true;
            prevBtn.style.background = 'white'; // Pasifken beyaz // White when disabled
            prevBtn.style.color = '#475569';
            prevBtn.style.border = '1px solid #cbd5e1';
        } else {
            prevBtn.disabled = false;
            prevBtn.style.background = '#714B67'; // Aktifken mor // Purple when active
            prevBtn.style.color = 'white';
            prevBtn.style.border = 'none';
        }

        // 4. Next Butonu Mantığı // 4. Next button logic
        if (currentPage >= totalPages) {
            nextBtn.disabled = true;
            nextBtn.style.background = 'white'; // Pasifken beyaz // White when disabled
            nextBtn.style.color = '#475569';
            nextBtn.style.border = '1px solid #cbd5e1';
        } else {
            nextBtn.disabled = false;
            nextBtn.style.background = '#714B67'; // Aktifken mor // Purple when active
            nextBtn.style.color = 'white';
            nextBtn.style.border = 'none';
        }

        // 5. Üst kartlardaki özet verileri doldur // 5. Populate summary cards
        if (data.summary) {
            document.getElementById('smTotalCustomers').innerText = data.summary.total_customers || 0;
            document.getElementById('smTotalCountries').innerText = data.summary.total_countries || 0;
        }

        // 6. Tabloyu temizle ve verileri bas // 6. Clear table and render data
        const tbody = document.getElementById('customerTableBody');
        tbody.innerHTML = '';

        if (data.customers && data.customers.length > 0) {
            data.customers.forEach(c => {
                const tr = document.createElement('tr');
                tr.style.borderBottom = '1px solid #f1f5f9';
                tr.innerHTML = `
                    <td style="padding: 15px; font-weight: 500; color:#1e293b;">${c.name}</td>
                    <td style="color: #64748b;">${c.country || '-'}</td>
                    <td>${c.email || '-'}</td>
                    <td>${c.phone || '-'}</td>
                    <td><span class="badge" style="background:#f1f5f9; padding: 4px 8px; border-radius: 4px; font-size: 12px; color:#475569;">#${c.external_id || '0'}</span></td>
                `;
                tbody.appendChild(tr);
            });
        } else {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px;">No customers found...</td></tr>';
        }
    } catch(e) {
        console.error("Error loading customer list:", e);
    }
}



// Sayfa Değiştirme Tetikleyicisi // Page change handler
function changePage(delta) {
    const newPage = currentPage + delta;
    if (newPage < 1 || newPage > totalPages) return;
    currentPage = newPage;
    loadCustomers();
}

// Sütun Sıralama Tetikleyicisi // Column sorting handler
function handleSort(col) {
    if (currentSortCol === col) {
        currentSortOrder = (currentSortOrder === 'asc') ? 'desc' : 'asc';
    } else {
        currentSortCol = col;
        currentSortOrder = 'asc';
    }
    
    document.querySelectorAll('.sort-span').forEach(el => el.innerText = '↕');
    document.getElementById(`sort-icon-${col}`).innerText = (currentSortOrder === 'asc') ? '↑' : '↓';
    
    currentPage = 1; // Sıralama değişince 1. sayfaya geri dön // Return to first page when sorting changes
    loadCustomers();
}



function updateSummaryCards() {
    document.getElementById('smTotalCustomers').innerText = allCustomers.length;
    
    // Kaç farklı ülke var hesapla // Calculate number of unique countries
    const countries = new Set(allCustomers.map(c => c.country).filter(Boolean));
    document.getElementById('smTotalCountries').innerText = countries.size;
}



// Paneli (Modalı) Açma Fonksiyonu // Open panel (modal)

function openAddCustomerModal() {
    document.getElementById('customerModalWrapper').style.display = 'flex';
}

// Paneli (Modalı) Kapatma Fonksiyonu // Close panel (modal)
function closeAddCustomerModal() {
    document.getElementById('customerModalWrapper').style.display = 'none';
    document.getElementById('addCustomerForm').reset(); // Kapatınca içindeki verileri temizle // Clear form fields when closing
}

// Form Gönderildiğinde Çalışacak GERÇEK KAYIT Fonksiyonu // Actual save function executed when form is submitted
async function submitNewCustomer(event) {
    event.preventDefault(); // Sayfanın yenilenmesini engeller // Prevent page refresh
     
    // Formdaki verileri doğru ID'ler ile çekiyoruz // Retrieve form values using correct element IDs
    const data = {
        name: document.getElementById('newCustName').value,
        country: document.getElementById('newCustCountry').value,
        email: document.getElementById('newCustEmail').value,
        phone: document.getElementById('newCustPhone').value
    };
    
    try {
        const res = await fetch('/api/customers/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await res.json();
        
        if(result.status === 'success') {
            closeAddCustomerModal(); // Modalı şıkça kapat // Close modal
            fetchCustomersFromDB();  // Tabloyu ve üstteki sayıları otomatik güncelle // Refresh table and summary cards
        } else {
            alert("Customer could not be saved: " + result.error);
        }
    } catch(e) {
        console.error("Save error:", e);
        alert("A connection error occurred.");
    }
}




// Ülkeleri Sabit Olarak Ekleme Fonksiyonu (İnternet veya API çökme sorununu tamamen engeller) // Add countries locally (avoids API/internet dependency)
function fetchCountries() {
    // Sık kullanılan ülkeleri alfabetik bir dizi (array) olarak tanımlıyoruz // Commonly used countries sorted alphabetically
    const countryNames = [
        "Germany", "United States", "Argentina", "Australia", 
        "Azerbaijan", "United Arab Emirates", "United Kingdom", "Brazil", 
        "China", "France", "South Korea", "India", "Netherlands", "Spain", 
        "Italy", "Japan", "Canada", "Egypt", "Russia", "Saudi Arabia", 
        "Turkey", "Greece"
    ];
    
    const selectElement = document.getElementById('newCustCountry');
    
    // Yükleniyor yazısı yerine artık profesyonel bir karşılama var // Replace loading text with default option
    selectElement.innerHTML = '<option value="" disabled selected>Select Country...</option>'; 
    
    // Dizideki her bir ülkeyi select elemanının içine option olarak ekliyoruz // Add each country as an option element
    countryNames.forEach(country => {
        const option = document.createElement('option');
        option.value = country;
        option.textContent = country;
        selectElement.appendChild(option);
    });
}


