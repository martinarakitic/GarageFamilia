-- Testni podaci za shemu iz GRGxFAM_baza.sql
-- Skriptu pokrenuti nakon kreiranja tablica.
-- Lozinka za sve testne korisnike: Test1234!

USE GRGxFAM;

START TRANSACTION;

INSERT INTO `drzave` (`id`, `kod`, `naziv`) VALUES
  (1, 'HR', 'Hrvatska'),
  (2, 'SI', 'Slovenija'),
  (3, 'BA', 'Bosna i Hercegovina'),
  (4, 'RS', 'Srbija');

INSERT INTO `kategorije` (`id`, `naziv`, `slug`, `opis`) VALUES
  (1, 'Najave', 'najave', 'Najave nadolazećih susreta'),
  (2, 'Izvještaji', 'izvjestaji', 'Osvrti na održane susrete'),
  (3, 'Tehnika i tuning', 'tehnika-i-tuning', 'Savjeti o vozilima i preinakama'),
  (4, 'Zajednica', 'zajednica', 'Novosti iz automobilske zajednice');

-- Lozinka Test1234! (bcrypt)
INSERT INTO `korisnici`
  (`id`, `uloga_id`, `korisnicko_ime`, `email`, `lozinka_hash`, `ime`, `prezime`, `aktivan`, `drzava_id`)
VALUES
  (1, 3, 'admin_test', 'admin@test.grgxfam.local', '$2y$10$fKar/1bcTuezHUUv43OfEuUDIc7zq6piNBPw46BtRZB/rCUoOKbKK', 'Ana', 'Administrator', 1, 1),
  (2, 2, 'urednik_test', 'urednik@test.grgxfam.local', '$2y$10$fKar/1bcTuezHUUv43OfEuUDIc7zq6piNBPw46BtRZB/rCUoOKbKK', 'Marko', 'Urednik', 1, 1),
  (3, 1, 'vozac_test', 'vozac@test.grgxfam.local', '$2y$10$fKar/1bcTuezHUUv43OfEuUDIc7zq6piNBPw46BtRZB/rCUoOKbKK', 'Luka', 'Testni', 1, 1),
  (4, 1, 'korisnik_neaktivan', 'neaktivan@test.grgxfam.local', '$2y$10$fKar/1bcTuezHUUv43OfEuUDIc7zq6piNBPw46BtRZB/rCUoOKbKK', 'Iva', 'Primjer', 0, 2);

INSERT INTO `meetovi`
  (`id`, `drzava_id`, `kreirao_korisnik_id`, `naziv`, `slug`, `opis`, `mjesto`, `adresa`, `latitude`, `longitude`, `pocetak`, `kraj`, `max_vozila`, `status`)
VALUES
  (1, 1, 2, 'Zagreb Spring Meet', 'zagreb-spring-meet-test', 'Testni proljetni susret ljubitelja automobila.', 'Zagreb', 'Avenija Dubrovnik 15', 45.775000, 15.945000, '2027-04-17 16:00:00', '2027-04-17 21:00:00', 80, 'objavljen'),
  (2, 1, 2, 'Rijeka Cars & Coffee', 'rijeka-cars-coffee-test', 'Neformalno jutarnje okupljanje za testiranje prikaza meetova.', 'Rijeka', 'Delta 5', 45.327100, 14.442200, '2027-05-08 10:00:00', NULL, 40, 'objavljen'),
  (3, 2, 1, 'Ljubljana Test Meet', 'ljubljana-test-meet', 'Testni susret u Sloveniji.', 'Ljubljana', 'Dunajska cesta 18', 46.056900, 14.505800, '2027-06-12 12:00:00', '2027-06-12 18:00:00', NULL, 'nacrt'),
  (4, 3, 2, 'Sarajevo završen susret', 'sarajevo-zavrsen-test-meet', 'Primjer završenog događaja za provjeru arhive.', 'Sarajevo', NULL, 43.856300, 18.413100, '2026-10-10 14:00:00', '2026-10-10 19:00:00', 30, 'zavrsen'),
  (5, 1, 2, 'Split Coastal Meet', 'split-coastal-meet-test', 'Testni susret uz obalu za provjeru prikaza lokacije i detalja događaja.', 'Split', 'Obala kneza Branimira 17', 43.508100, 16.440200, '2027-07-10 15:00:00', '2027-07-10 20:00:00', 60, 'objavljen'),
  (6, 4, 2, 'Beogradski testni meet', 'beogradski-testni-meet', 'Testni susret u Srbiji, spremljen kao nacrt za administratorski prikaz.', 'Beograd', 'Ušće 10', 44.814000, 20.439000, '2027-08-21 11:00:00', '2027-08-21 17:00:00', 50, 'nacrt');

INSERT INTO `vijesti`
  (`id`, `kategorija_id`, `autor_id`, `slika_id`, `naslov`, `slug`, `sazetak`, `sadrzaj`, `status`, `objavljeno_u`)
VALUES
  (1, 1, 2, NULL, 'Najava: Zagreb Spring Meet', 'najava-zagreb-spring-meet-test', 'U Zagrebu se priprema proljetni susret ljubitelja automobila.', '<p>Zagreb će ovog proljeća ugostiti susret ljubitelja automobila na kojem će se okupiti vozači iz Hrvatske i susjednih zemalja. Posjetitelji će moći razgledati različite modele i razgovarati s njihovim vlasnicima.</p><p>Program počinje poslijepodne, a ulaz za posjetitelje je slobodan. Organizatori pozivaju sudionike da poštuju upute na lokaciji i ostave dovoljno prostora za sigurno kretanje.</p>', 'objavljeno', '2026-12-01 10:00:00'),
  (2, 3, 2, NULL, 'Kako pripremiti automobil za susret', 'priprema-automobila-za-susret-test', 'Nekoliko korisnih koraka za bezbrižan dolazak na automobilski susret.', '<p>Dobar dojam počinje urednim i ispravnim vozilom. Prije polaska provjerite tlak u gumama, razinu tekućina i rade li sva svjetla. Ako automobil dugo nije vožen, kratka probna vožnja može otkriti sitne probleme na vrijeme.</p><p>Za izlaganje je dovoljno temeljito oprati karoseriju i očistiti unutrašnjost. Ponesite osnovni pribor za čišćenje te dokumente vozila, a na lokaciji slijedite upute organizatora.</p>', 'objavljeno', '2026-12-03 12:30:00'),
  (3, 2, 1, NULL, 'Izvještaj s testnog susreta', 'izvjestaj-testnog-susreta', 'Osvrt na druženje i automobile predstavljene na susretu.', '<p>Na susretu se okupilo nekoliko desetaka sudionika, od vlasnika starijih klasika do vozača novijih sportskih modela. Različita vozila privukla su pažnju posjetitelja, a vlasnici su rado podijelili priče o obnovi i održavanju.</p><p>Uz razgledavanje, susret je pružio priliku za upoznavanje i razmjenu iskustava. Sudionici su se razišli u dobrom raspoloženju, uz dogovor da se ponovno okupe na sljedećem događaju.</p>', 'nacrt', NULL),
  (4, 4, 2, NULL, 'Povučena testna vijest', 'povucena-testna-vijest', 'Članak o druženju zajednice i planovima za iduće okupljanje.', '<p>Članovi lokalne automobilske zajednice okupili su se na neformalnom druženju posvećenom svojim vozilima i zajedničkim projektima. Razgovaralo se o održavanju automobila, nabavi dijelova i iskustvima s prethodnih susreta.</p><p>Sudionici su predložili nekoliko tema za buduća okupljanja, uključujući osnovnu njegu vozila i predstavljanje projekata u izradi. Vijest je povučena iz javne objave, ali ostaje u testnim podacima radi provjere administracije.</p>', 'povuceno', '2026-11-20 09:00:00'),
  (5, 1, 2, NULL, 'Najava: Split Coastal Meet', 'najava-split-coastal-meet-test', 'Ljetni automobilski susret stiže u Split uz pogled na obalu.', '<p>Split Coastal Meet okupit će ljubitelje automobila na lokaciji uz more. Posjetitelji će imati priliku razgledati pažljivo održavana vozila, upoznati njihove vlasnike i saznati više o pojedinim modelima.</p><p>Susret je otvoren svim zainteresiranima, a organizatori preporučuju raniji dolazak zbog očekivanog interesa. Molimo sudionike da prilikom parkiranja ostave prolaze slobodnima i prate upute na mjestu događaja.</p>', 'objavljeno', '2026-12-08 09:00:00'),
  (6, 4, 1, NULL, 'Novosti iz testne automobilske zajednice', 'novosti-testne-automobilske-zajednice', 'Članovi zajednice pripremaju nova druženja i razmjenu znanja.', '<p>Automobilska zajednica nastavlja planirati susrete na kojima članovi mogu predstaviti svoje projekte i razmijeniti praktične savjete. Posebno zanimanje vlada za teme redovnog održavanja i očuvanja starijih vozila.</p><p>U pripremi je i kalendar budućih okupljanja kako bi se zainteresirani mogli na vrijeme organizirati. Ovaj nacrt sadrži primjer članka za uređivanje prije objave.</p>', 'nacrt', NULL);

COMMIT;
