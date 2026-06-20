import unittest
from app import app

class MiniOdooTestCase(unittest.TestCase):
    
    def setUp(self):
        # Flask uygulamasını test modunda başlatır
        self.app = app.test_client()
        self.app.testing = True

    def test_login_page_loads(self):
        """Giriş sayfasının sorunsuz yüklendiğini test eder"""
        response = self.app.get('/login')
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'Mini Odoo', response.data)

    def test_unauthorized_redirect(self):
        """Giriş yapmamış bir kullanıcının Dashboard'a erişemeyip login'e yönlendirildiğini doğrular"""
        response = self.app.get('/')
        self.assertEqual(response.status_code, 302) # Redirect kontrolü

if __name__ == '__main__':
    unittest.main()