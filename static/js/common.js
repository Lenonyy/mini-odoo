

// ==========================================
// 4b. Logout
// ==========================================



// static/js/common.js - Ortak UI Bileşenleri
document.addEventListener("DOMContentLoaded", () => {
    initProfileDropdown();
});

/**
 * Tüm sayfalarda yer alan sağ üst profil dropdown menüsünü yönetir.
 */
function initProfileDropdown() {
    const profileBtn = document.getElementById('userProfileBtn');
    const dropdown = document.getElementById('profileDropdown');

    if (profileBtn && dropdown) {
        profileBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            dropdown.classList.toggle('show');
        });

        document.addEventListener('click', () => {
            dropdown.classList.remove('show');
        });
    }
}







