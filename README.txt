SONSUZ VİRAJ
Yayınlama: zip içindeki dosyaların tamamını herhangi bir statik siteye yükle
(Cloudflare Pages > Upload assets, Netlify Drop, GitHub Pages...). index.html açılır.
Dosyaya çift tıklayarak açma (file://) çalışmaz; bir web sunucusu gerekir.
Bilgisayarında denemek için: python -m http.server  ->  http://localhost:8000

Çok oyunculu: dosyalar kendi sitende yayınlanınca çalışır (ücretsiz genel MQTT sunucuları: EMQX, HiveMQ).

KAYNAKLAR: Araba modelleri: Ddiaz Design (sketchfab.com/ddiaz-design), CC BY-NC-SA 4.0; ticari kullanılamaz. Savaş jeti: hkhan2387 (cgtrader.com/designers/hkhan2387). Uçaklar: Teemu_D (skfb.ly/pRrTL), zairiq-zairiq-123-pixar-cars-bfdi (skfb.ly/pQYWQ), Mikhail_Zelenov (skfb.ly/ovIRP), CC BY 4.0 (creativecommons.org/licenses/by/4.0). Köy ve çiftlik binaları: KayKit (Kay Lousberg), fabrika: Kenney, CC0. Modeller oyun için dönüştürüldü, rozet ve plakalar kaldırıldı.

DÜNYA SIRALAMASI: supabase.com'da proje aç, SQL Editor'de çalıştır, sonra config.js'i doldur.
create table scores (id bigint generated always as identity primary key, day int not null,
  name text not null check (char_length(name) <= 14), score int not null check (score between 1 and 5000000));
alter table scores enable row level security;
create policy oku on scores for select to anon using (true);
create policy yaz on scores for insert to anon with check (true);
grant select, insert on scores to anon;


Yıldırım GT modeli: Ddiaz Design, https://skfb.ly/pRqzr, CC BY-NC-SA 4.0 (dönüştürüldü, rozet ve yazılar kaldırıldı). gt2000.bin aynı lisansla paylaşılır.

Havalimanı: "International airport - fictional civil airport" https://skfb.ly/pQyzw - hannes.thurnherr, CC BY-NC 4.0 (ticari kullanılamaz), hafifletildi.

Binalar: Jungle Jim (https://skfb.ly/pQ8YF) ve Riyan (https://skfb.ly/pQDu7), CC BY 4.0.
