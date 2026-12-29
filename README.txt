SONSUZ VİRAJ
Yayınlama: zip içindeki dosyaların tamamını herhangi bir statik siteye yükle
(Cloudflare Pages > Upload assets, Netlify Drop, GitHub Pages...). index.html açılır.
Dosyaya çift tıklayarak açma (file://) çalışmaz; bir web sunucusu gerekir.
Bilgisayarında denemek için: python -m http.server  ->  http://localhost:8000

Çok oyunculu: dosyalar kendi sitende yayınlanınca çalışır (ücretsiz genel MQTT sunucuları: EMQX, HiveMQ).

Araba modelleri (hepsi Ddiaz Design, CC BY-NC-SA 4.0, ticari kullanım yasak):
  2015 Dodge Challenger SRT Hellcat LB★WORKS
  2000 Ford Mustang SVT Cobra R - https://skfb.ly/pRzv9
  2025 Toyota GR Supra ADRO Widebody Kit - https://skfb.ly/pRzT9
  https://sketchfab.com/ddiaz-design
  Uçak: "Cessna 172 Skyhawk" - Teemu_D - https://skfb.ly/pRrTL - CC BY 4.0
Modeller oyun için dönüştürüldü (*.bin); aynı lisansla paylaşılır.

DÜNYA SIRALAMASI: supabase.com'da proje aç, SQL Editor'de çalıştır, sonra config.js'i doldur.
create table scores (id bigint generated always as identity primary key, day int not null,
  name text not null check (char_length(name) <= 14), score int not null check (score between 1 and 5000000));
alter table scores enable row level security;
create policy oku on scores for select to anon using (true);
create policy yaz on scores for insert to anon with check (true);
grant select, insert on scores to anon;

Jet: "Futuristic Stealth Fighter Jet", CGTrader (ürün no 8066281). Yapımcı: hkhan2387 - https://www.cgtrader.com/designers/hkhan2387
