# Usta Çağır

Üç ayrı uygulama ve bir backend:

| Uygulama        | Klasör        | Adres                   | Kim kullanır         |
|-----------------|---------------|-------------------------|----------------------|
| Müşteri         | musteri-app   | http://localhost:3000   | Hizmet isteyen       |
| Usta            | usta-app      | http://localhost:3001   | Hizmet veren         |
| Yönetim Paneli  | admin-app     | http://localhost:3002   | Admin                |
| Backend API     | backend       | http://localhost:5000   | Hepsi                |

## Kurulum

Node.js 22 LTS gerekir (26 sürümünde better-sqlite3 derlenmez).

1. Backend:
   ```
   cd backend
   npm install
   node scripts/create-admin.js 05550000000 "Yönetici" sifre123
   npm start
   ```
2. Her uygulama için ayrı terminal:
   ```
   cd musteri-app   && npm install && npm start
   cd usta-app      && npm install && npm start
   cd admin-app     && npm install && npm start
   ```

`backend/.env` içindeki `JWT_SECRET` değerini mutlaka değiştirin.

## Akış

1. Usta kayıt olur, kategori seçer, kimlik ve sertifika yükler, "Onaya Gönder" der.
2. Admin Yönetim Paneli'nde ustanın belgelerini görür ve onaylar.
3. Usta onaylandıktan sonra çevrimiçi olur. Yeni talepte ses çalar ve 30 saniye içinde fiyat girerek kabul eder.
4. Müşteri ekranında usta bilgisi ve iş adımları görünür.

## Notlar

- Belgeler veritabanında base64 olarak saklanır. Dosya başına en fazla 5 MB.
- Tarayıcılar ses için kullanıcı tıklamasını ister. Usta ekranındaki "Sesi aç" düğmesine bir kez basın.
- Harita, SMS doğrulama ve ödeme sonraki adımlardır.
