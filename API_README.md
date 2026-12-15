# API GRGxFML

Ovaj dokument opisuje HTTP API koji isporučuje FastAPI aplikacija GRGxFML. API i web-sučelje poslužuju se s istog hosta.

## Osnovno

- Lokalni osnovni URL: `http://127.0.0.1:8000`
- Produkcija: osnovni URL je domena instalacije i mora koristiti HTTPS.
- Podaci i odgovori: JSON, osim prijenosa slike (`multipart/form-data`) i odgovora bez sadržaja (`204`).
- API koristi sesijsku autentikaciju putem kolačića `grgxfam_session`; nema bearer/JWT tokena.
- U razvojnom načinu dokumentacija FastAPI-ja dostupna je na `/docs`, a OpenAPI JSON na `/openapi.json`. U produkcijskom načinu te su adrese isključene.

Za lokalno pokretanje i konfiguraciju baze pogledajte [README.md](README.md).

## Sesija i CSRF zaštita

Prijava se odvija kroz sesijski kolačić. Svaki `POST`, `PUT`, `PATCH` i `DELETE` zahtjev mora sadržavati CSRF token u zaglavlju `X-CSRF-Token`. Token uzmite s `GET /csrf-token`. Nakon prijave API izdaje novi token, pa koristite token iz odgovora prijave.

Primjer u pregledniku:

```js
const csrfResponse = await fetch('/csrf-token', { credentials: 'same-origin' });
const { data } = await csrfResponse.json();
const csrfToken = data.csrf_token;

const loginResponse = await fetch('/login', {
  method: 'POST',
  credentials: 'same-origin',
  headers: {
    'Content-Type': 'application/json',
    'X-CSRF-Token': csrfToken,
  },
  body: JSON.stringify({ login: 'korisnik', password: 'lozinka' }),
});
const loginPayload = await loginResponse.json();
const newCsrfToken = loginPayload.data.csrf_token;
```

Za sljedeće mutirajuće zahtjeve koristite `newCsrfToken` i isti sesijski kolačić. Klijenti izvan preglednika trebaju sačuvati kolačić iz `Set-Cookie` odgovora i slati ga natrag uz zahtjeve. Nedostajući ili nevažeći CSRF token vraća `403`.

Uloge su `korisnik`, `urednik` i `administrator`. Javne rute ne zahtijevaju prijavu. Urednik i administrator mogu čitati vijesti i kategorije. Urednik može stvarati nacrte, uređivati vlastite vijesti i upravljati njihovim slikama; administrator može uređivati sve vijesti, mijenjati statuse i trajno ih brisati. Samo administrator može stvarati, mijenjati ili brisati kategorije, upravljati meetovima i korisnicima te koristiti geokodiranje.

## Odgovori i pogreške

Uspješan JSON odgovor tipično sadrži `status: "success"` i `data` s originalnim sadržajem odgovora. Zbog kompatibilnosti mogu biti prisutna i izvorna polja na najvišoj razini. Primjer:

```json
{
  "status": "success",
  "data": {
    "csrf_token": "..."
  },
  "csrf_token": "..."
}
```

Pogreške koriste JSON omotnicu:

```json
{
  "status": "error",
  "error": { "code": 401, "message": "Korisnik nije prijavljen." },
  "detail": "Korisnik nije prijavljen."
}
```

Uobičajeni HTTP statusi: `400` neispravan zahtjev, `401` nije prijavljen, `403` zabranjen pristup ili CSRF provjera, `404` zapis nije pronađen, `409` sukob (npr. zauzeto korisničko ime), `413` prevelik zahtjev/slika, `422` nevaljani ulazni podaci, `502` vanjski servis lokacija nije dostupan, `503` baza nije dostupna. Validacijska pogreška `422` namjerno ne vraća poslane vrijednosti.

## Rute

### Status i pomoćni podaci

| Metoda | Putanja | Pristup | Opis |
|---|---|---|---|
| `GET` | `/` | Javno | Osnovna poruka API-ja. |
| `GET` | `/health` | Javno | Provjera dostupnosti aplikacije. |
| `GET` | `/csrf-token` | Javno | Dohvaća ili stvara CSRF token sesije. |
| `GET` | `/countries` | Javno | Vraća popis država za obrasce. |

### Prijava i profil

| Metoda | Putanja | Pristup | Opis |
|---|---|---|---|
| `POST` | `/register` | Javno + CSRF | Registrira korisnika; vraća `201`. |
| `POST` | `/login` | Javno + CSRF | Prijavljuje korisnika, stvara sesiju i vraća CSRF token. |
| `GET` | `/me` | Prijavljen | Vraća osnovne podatke prijavljenog korisnika. |
| `GET` | `/me/profile` | Prijavljen | Dohvaća profil korisnika. |
| `PATCH` | `/me/profile` | Prijavljen + CSRF | Ažurira poslana polja profila. |
| `POST` | `/change-password` | Prijavljen + CSRF | Mijenja lozinku i poništava postojeće sesije. |
| `POST` | `/logout` | Javno + CSRF | Briše trenutnu sesiju. |

Tijelo registracije (JSON):

```json
{
  "firstName": "Ana",
  "lastName": "Horvat",
  "username": "ana123",
  "email": "ana@example.com",
  "password": "PrimjerLozinke1!",
  "confirmPassword": "PrimjerLozinke1!",
  "drzava_id": 1
}
```

`firstName`, `lastName`, `username`, `email`, `password` i `confirmPassword` obavezni su; tekstualna polja moraju biti unutar definiranih duljina, lozinka ima 8–128 znakova, a `drzava_id` mora biti pozitivan ID postojeće države.

Prijava prima `{"login":"korisničko ime ili email","password":"..."}`. Promjena lozinke prima `current_password`, `new_password` i `confirm_new_password`. Ažuriranje profila prima djelomični objekt s `korisnicko_ime`, `email`, `ime`, `prezime`, `drzava_id` i/ili `grad`.

### Meetovi

| Metoda | Putanja | Pristup | Opis |
|---|---|---|---|
| `GET` | `/meets` | Javno | Popis javnih meetova. Parametri: `q`, `city`, `upcoming`, `limit` (1–100). |
| `GET` | `/admin/meets` | Administrator | Popis meetova, uključujući nacrte. Parametri: `q`, `city`, `status`. |
| `POST` | `/admin/meets` | Administrator + CSRF | Stvara meet; vraća `201`. |
| `PUT` | `/admin/meets/{meet_id}` | Administrator + CSRF | Zamjenjuje podatke meeta. |
| `PATCH` | `/admin/meets/{meet_id}/status` | Administrator + CSRF | Mijenja status meeta. |
| `DELETE` | `/admin/meets/{meet_id}` | Administrator + CSRF | Briše meet; vraća `204` bez tijela. |

Tijelo za stvaranje ili ažuriranje meeta:

```json
{
  "naziv": "Susret u Zagrebu",
  "opis": "<p>Opis susreta</p>",
  "mjesto": "Zagreb",
  "adresa": "Ulica grada Vukovara 1",
  "drzava_id": 1,
  "latitude": 45.815,
  "longitude": 15.9819,
  "pocetak": "2026-07-10T18:00:00",
  "kraj": "2026-07-10T22:00:00",
  "max_vozila": 100,
  "status": "objavljen"
}
```

Datumi su lokalno vrijeme Europe/Zagreb bez UTC pomaka, a `kraj` mora biti nakon `pocetak`. Status je jedan od `nacrt`, `objavljen`, `arhiviran`, `otkazan`, `zavrsen`. Opis se čisti od nedopuštenog HTML-a. Dodatna JSON Schema i primjeri nalaze se u `backend/schemas/meet-create.schema.json` i susjednim datotekama.

Za promjenu statusa tijelo je `{"status":"otkazan"}`. Odgovor popisa sadrži `meets` i `cities`.

### Vijesti i kategorije vijesti

| Metoda | Putanja | Pristup | Opis |
|---|---|---|---|
| `GET` | `/news/categories` | Javno | Kategorije s javno objavljenim vijestima. |
| `GET` | `/news` | Javno | Objavljene vijesti. Parametri: `page` (zadano 1), `per_page` (zadano 12, 1–100), `category_id`, `search`. |
| `GET` | `/news/{slug}` | Javno | Pojedinačna objavljena vijest. |
| `GET` | `/admin/news` | Urednik/administrator | Popis vijesti. Parametri: `q`, `status_filter`, `category_id`, `page`, `per_page` (zadano 20). |
| `POST` | `/admin/news` | Urednik/administrator + CSRF | Stvara vijest; vraća `201`. Urednik može stvoriti samo nacrt. |
| `GET` | `/admin/news/{news_id}` | Urednik/administrator | Dohvaća vijest za uređivanje. |
| `PATCH` | `/admin/news/{news_id}` | Urednik (vlastita vijest) ili administrator + CSRF | Ažurira poslana polja; status mijenja samo administrator. |
| `DELETE` | `/admin/news/{news_id}` | Administrator + CSRF | Trajno briše vijest. |
| `POST` | `/admin/news/{news_id}/image` | Urednik (vlastita vijest) ili administrator + CSRF | Učitava ili zamjenjuje naslovnu sliku (`multipart/form-data`). |
| `DELETE` | `/admin/news/{news_id}/image` | Urednik (vlastita vijest) ili administrator + CSRF | Uklanja naslovnu sliku. |
| `GET` | `/admin/categories` | Urednik/administrator | Popis kategorija; parametri `q`, `page`, `per_page`. |
| `POST` | `/admin/categories` | Administrator + CSRF | Stvara kategoriju. |
| `PUT` | `/admin/categories/{category_id}` | Administrator + CSRF | Ažurira naziv kategorije. |
| `DELETE` | `/admin/categories/{category_id}` | Administrator + CSRF | Briše kategoriju. |

Tijelo za stvaranje vijesti:

```json
{
  "title": "Naslov vijesti",
  "category_id": 1,
  "summary": "Kratki sažetak.",
  "content": "<p>Sadržaj vijesti.</p>",
  "status": "nacrt"
}
```

Status je `nacrt`, `objavljeno` ili `povuceno`; pri ažuriranju su sva polja opcionalna. HTML sadržaj vijesti pročišćava se na poslužitelju. Urednik može uređivati vlastite vijesti, ali ne može mijenjati njihov status ni trajno ih brisati; administrator može uređivati i brisati sve vijesti te mijenjati njihove statuse.

Za prijenos slike pošaljite multipart polje `file` i neobavezno polje `alt_text`. Dozvoljeni su JPG, PNG i WEBP do 5 MB. Uspješan prijenos vraća metapodatke slike i URL oblika `/uploads/img/<naziv-datoteke>`.

Tijelo kategorije je `{"name":"Najave"}`. Naziv mora imati 2–80 znakova.

### Administracija korisnika

| Metoda | Putanja | Pristup | Opis |
|---|---|---|---|
| `GET` | `/admin/users` | Administrator | Popis korisnika. Parametri: `page`, `per_page` (1–100), `search`, `uloga_id` (1–3), `aktivan` (0 ili 1). |
| `PATCH` | `/admin/users/{user_id}/role` | Administrator + CSRF | Mijenja ulogu; tijelo `{"uloga_id":1}` (1 korisnik, 2 urednik, 3 administrator). |
| `PATCH` | `/admin/users/{user_id}/status` | Administrator + CSRF | Aktivira/deaktivira račun; tijelo `{"aktivan":false}`. |

Odgovor popisa korisnika uključuje `users` i `pagination`. Administrator ne može promijeniti vlastitu ulogu ili deaktivirati vlastiti račun niti ukloniti/deaktivirati posljednjeg aktivnog administratora.

### Geokodiranje

| Metoda | Putanja | Pristup | Opis |
|---|---|---|---|
| `GET` | `/geocoding/search` | Administrator | Pretražuje lokaciju; obavezni parametri `q` (3–300 znakova) i `countrycodes` (dvoslovni kod države). |
| `GET` | `/geocoding/reverse` | Administrator | Obrnuto geokodiranje; obavezni parametri `lat` (-90–90) i `lon` (-180–180). |

Odgovor pretrage sadrži `results`, `cached` i `last_successful_fetch`; obrnuto geokodiranje vraća `result` umjesto `results`. Rezultati dolaze iz Nominatim servisa i mogu se vratiti iz cachea.

## Primjeri poziva

Dohvat javnih meetova:

```http
GET /meets?city=Zagreb&upcoming=true&limit=20 HTTP/1.1
Host: 127.0.0.1:8000
```

Ažuriranje profila nakon prijave:

```http
PATCH /me/profile HTTP/1.1
Host: 127.0.0.1:8000
Content-Type: application/json
Cookie: grgxfam_session=<sesijski-kolacic>
X-CSRF-Token: <csrf-token>

{"grad":"Zagreb"}
```

## Ugovor pojedinačnih krajnjih točaka

Ovaj odjeljak navodi primjer zahtjeva i uspješnog odgovora te moguće pogreške za svaku API rutu. Primjeri uspješnih JSON odgovora prikazuju kanonsko polje `data`; aplikacija zbog kompatibilnosti zadržava i izvorna polja odgovora na najvišoj razini. Sve pogreške vraćaju omotnicu iz odjeljka **Odgovori i pogreške**. Zahtjevi koji mijenjaju podatke (`POST`, `PUT`, `PATCH`, `DELETE`) trebaju `X-CSRF-Token`, osim ako je odgovor `204` bez tijela.

### Status i pomoćni podaci

Razvojna dokumentacijska sučelja postoje samo kada je `APP_ENV=development`; u produkciji su isključena.

#### `GET /docs`
- **Ovlasti/parametri:** samo razvojno okruženje; nema parametara ni tijela.
- **Primjer zahtjeva:** `GET /docs`.
- **Uspješan odgovor:** Swagger UI HTML.
- **Moguće pogreške:** `404` u produkciji; `500` neočekivana pogreška poslužitelja.

#### `GET /openapi.json`
- **Ovlasti/parametri:** samo razvojno okruženje; nema parametara ni tijela.
- **Primjer zahtjeva:** `GET /openapi.json`.
- **Uspješan odgovor:** OpenAPI JSON dokument.
- **Moguće pogreške:** `404` u produkciji; `500` neočekivana pogreška poslužitelja.

#### `GET /redoc`
- **Ovlasti/parametri:** samo razvojno okruženje; nema parametara ni tijela.
- **Primjer zahtjeva:** `GET /redoc`.
- **Uspješan odgovor:** ReDoc HTML.
- **Moguće pogreške:** `404` u produkciji; `500` neočekivana pogreška poslužitelja.

#### `GET /`
- **Ovlasti:** javno. **Parametri/tijelo:** nema.
- **Primjer zahtjeva:** `GET / HTTP/1.1`.
- **Uspješan odgovor:** `307 Temporary Redirect`, zaglavlje `Location: /app/`.
- **Moguće pogreške:** `500` neočekivana pogreška poslužitelja.

#### `GET /health`
- **Ovlasti:** javno. **Parametri/tijelo:** nema.
- **Primjer zahtjeva:** `GET /health HTTP/1.1`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"healthy"}}`.
- **Moguće pogreške:** `500` neočekivana pogreška poslužitelja.

#### `GET /csrf-token`
- **Ovlasti:** javno; stvara ili vraća token vezan uz sesijski kolačić.
- **Parametri/tijelo:** nema.
- **Primjer zahtjeva:** `GET /csrf-token HTTP/1.1`.
- **Uspješan odgovor:** `{"status":"success","data":{"csrf_token":"<token>"}}`.
- **Moguće pogreške:** `500` neočekivana pogreška poslužitelja.

#### `GET /countries`
- **Ovlasti:** javno. **Parametri/tijelo:** nema.
- **Primjer zahtjeva:** `GET /countries HTTP/1.1`.
- **Uspješan odgovor:** `{"status":"success","data":{"countries":[{"id":1,"kod":"HR","naziv":"Hrvatska"}]}}`.
- **Moguće pogreške:** `500` dohvat nije uspio; `503` baza nije dostupna.

### Prijava i profil

#### `POST /register`
- **Ovlasti:** javno + CSRF.
- **Parametri:** JSON tijelo s obaveznim `firstName` (1–80), `lastName` (1–80), `username` (3–50), `email` (valjana adresa, do 190), `password` i `confirmPassword` (8–128, samostalno podudaraju se), `drzava_id` (postojeći pozitivan ID).
- **Primjer zahtjeva:** `POST /register` s `{"firstName":"Ana","lastName":"Horvat","username":"ana123","email":"ana@example.com","password":"PrimjerLozinke1!","confirmPassword":"PrimjerLozinke1!","drzava_id":1}`.
- **Uspješan odgovor (`201`):** `{"status":"success","data":{"status":"success","message":"Račun je uspješno kreiran."}}`.
- **Moguće pogreške:** `403` nevaljan/nedostajući CSRF; `409` korisničko ime ili email već postoje; `422` nevaljana polja, lozinke se ne podudaraju ili država ne postoji; `500` registracija nije uspjela; `503` baza nije dostupna.

#### `POST /login`
- **Ovlasti:** javno + CSRF.
- **Parametri:** JSON `login` (korisničko ime ili email, 1–190) i `password` (1–128).
- **Primjer zahtjeva:** `POST /login` s `{"login":"ana123","password":"PrimjerLozinke1!"}`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","message":"Uspješna prijava.","csrf_token":"<novi-token>","user":{"id":1,"korisnicko_ime":"ana123","email":"ana@example.com","uloga":"korisnik"}}}`. Poslužitelj postavlja sesijski kolačić.
- **Moguće pogreške:** `401` netočni podaci za prijavu; `403` račun je deaktiviran ili CSRF nije valjan; `422` nevaljano tijelo; `500` prijava nije uspjela; `503` baza nije dostupna.

#### `GET /me`
- **Ovlasti:** prijavljena sesija. **Parametri/tijelo:** nema.
- **Primjer zahtjeva:** `GET /me` uz sesijski kolačić.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","user":{"id":1,"korisnicko_ime":"ana123","email":"ana@example.com","aktivan":1,"uloga":"korisnik"}}}`.
- **Moguće pogreške:** `401` nema valjane prijavljene sesije/račun nije dostupan; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `GET /me/profile`
- **Ovlasti:** prijavljena aktivna sesija. **Parametri/tijelo:** nema.
- **Primjer zahtjeva:** `GET /me/profile` uz sesijski kolačić.
- **Uspješan odgovor:** `{"status":"success","data":{"success":true,"profile":{"korisnicko_ime":"ana123","email":"ana@example.com","ime":"Ana","prezime":"Horvat","drzava_id":1}}}`.
- **Moguće pogreške:** `401` nije prijavljen/račun nedostupan; `404` profil nije pronađen; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `PATCH /me/profile`
- **Ovlasti:** prijavljena aktivna sesija + CSRF.
- **Parametri:** djelomični JSON objekt; dopuštena polja `korisnicko_ime` (3–50), `email` (valjana adresa), `ime`/`prezime` (1–80), `drzava_id` (pozitivan ID postojeće države), `grad` (prima se, ali se trenutačno ne sprema). Pošaljite barem jedno polje koje se sprema.
- **Primjer zahtjeva:** `PATCH /me/profile` s `{"grad":"Zagreb","ime":"Ana-Marija"}`.
- **Uspješan odgovor:** `{"status":"success","data":{"success":true,"message":"Profil je uspješno ažuriran."}}`.
- **Moguće pogreške:** `400` nema polja za ažuriranje; `401` nije prijavljen; `403` CSRF nije valjan; `409` korisničko ime/email već se koristi; `422` nevaljano polje ili država; `500` ažuriranje nije uspjelo; `503` baza nije dostupna.

#### `POST /change-password`
- **Ovlasti:** prijavljena aktivna sesija + CSRF.
- **Parametri:** JSON `current_password`, `new_password` i `confirm_new_password`; nove lozinke moraju se podudarati i imati 8–128 znakova.
- **Primjer zahtjeva:** `POST /change-password` s `{"current_password":"StaraLozinka1!","new_password":"NovaLozinka2!","confirm_new_password":"NovaLozinka2!"}`.
- **Uspješan odgovor:** `{"status":"success","data":{"success":true,"message":"Lozinka je uspješno promijenjena."}}`; postojeće sesije se poništavaju.
- **Moguće pogreške:** `400` trenutna lozinka nije ispravna ili nova je jednaka staroj; `401` nije prijavljen; `403` CSRF nije valjan; `404` račun nije pronađen; `422` tijelo/lozinke nisu valjani; `500` promjena nije uspjela; `503` baza nije dostupna.

#### `POST /logout`
- **Ovlasti:** javno + CSRF; briše trenutnu sesiju ako postoji.
- **Parametri/tijelo:** nema.
- **Primjer zahtjeva:** `POST /logout` uz sesijski kolačić i `X-CSRF-Token`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","message":"Uspješno ste se odjavili."}}`.
- **Moguće pogreške:** `403` CSRF nije valjan; `500` neočekivana pogreška poslužitelja.

### Meetovi

#### `GET /meets`
- **Ovlasti:** javno.
- **Parametri:** `q` (tekst do 200 znakova), `city` (do 100), `upcoming` (boolean, zadano `false`), `limit` (1–100, neobavezno).
- **Primjer zahtjeva:** `GET /meets?city=Zagreb&upcoming=true&limit=20`.
- **Uspješan odgovor:** `{"status":"success","data":{"meets":[],"cities":["Zagreb"]}}` (vraćaju se samo objavljeni meetovi).
- **Moguće pogreške:** `422` parametar izvan dopuštenog raspona/neispravan boolean; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `GET /admin/meets`
- **Ovlasti:** administrator.
- **Parametri:** `q` (do 200), `city` (do 100), `status` (`nacrt`, `objavljen`, `arhiviran`, `otkazan`, `zavrsen`), svi neobavezni.
- **Primjer zahtjeva:** `GET /admin/meets?status=nacrt` uz sesiju.
- **Uspješan odgovor:** `{"status":"success","data":{"meets":[],"cities":["Zagreb"]}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator; `422` nevaljan parametar; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `POST /admin/meets`
- **Ovlasti:** administrator + CSRF.
- **Parametri:** tijelo zahtjeva u obliku `MeetData`: `naziv` (3–150), `opis` (1–10000), `mjesto` (1–100), `adresa` (1–200), `drzava_id` (>0), `latitude` (-90–90), `longitude` (-180–180), `pocetak`/`kraj` kao lokalni datum-vrijeme bez UTC pomaka, `max_vozila` (1–65535), `status` iz dopuštenog skupa navedenog gore.
- **Primjer zahtjeva:** `POST /admin/meets` s `{"naziv":"Susret u Zagrebu","opis":"<p>Opis susreta</p>","mjesto":"Zagreb","adresa":"Ulica grada Vukovara 1","drzava_id":1,"latitude":45.815,"longitude":15.9819,"pocetak":"2027-07-10T18:00:00","kraj":"2027-07-10T22:00:00","max_vozila":100,"status":"objavljen"}`.
- **Uspješan odgovor (`201`):** `{"status":"success","data":{"success":true,"id":12}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator ili CSRF nije valjan; `422` nevaljana polja, datum s pomakom ili kraj prije početka; `409` nevaljana/povezana referenca; `500` stvaranje nije uspjelo; `503` baza nije dostupna.

#### `PUT /admin/meets/{meet_id}`
- **Ovlasti:** administrator + CSRF. **Parametri:** `meet_id` u putanji (>0); potpuno tijelo kao za `POST /admin/meets`.
- **Primjer zahtjeva:** `PUT /admin/meets/12` s istim tijelom kao u primjeru stvaranja.
- **Uspješan odgovor:** `{"status":"success","data":{"success":true,"id":12}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator/CSRF; `404` meet ne postoji; `409` nevaljana referenca; `422` ID ili tijelo nije valjano; `500` ažuriranje nije uspjelo; `503` baza nije dostupna.

#### `PATCH /admin/meets/{meet_id}/status`
- **Ovlasti:** administrator + CSRF. **Parametri:** `meet_id` (>0) i JSON `status` (`nacrt`, `objavljen`, `arhiviran`, `otkazan`, `zavrsen`).
- **Primjer zahtjeva:** `PATCH /admin/meets/12/status` s `{"status":"otkazan"}`.
- **Uspješan odgovor:** `{"status":"success","data":{"success":true,"id":12,"status":"otkazan"}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator/CSRF; `404` meet ne postoji; `422` nevaljan ID ili status; `500` izmjena nije uspjela; `503` baza nije dostupna.

#### `DELETE /admin/meets/{meet_id}`
- **Ovlasti:** administrator + CSRF. **Parametri:** `meet_id` (>0).
- **Primjer zahtjeva:** `DELETE /admin/meets/12` uz sesiju i CSRF zaglavlje.
- **Uspješan odgovor (`204`):** bez tijela.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator/CSRF; `404` meet ne postoji; `409` brisanje onemogućuju povezani zapisi; `422` nevaljan ID; `500` brisanje nije uspjelo; `503` baza nije dostupna.

### Javne vijesti

#### `GET /news/categories`
- **Ovlasti:** javno. **Parametri/tijelo:** nema.
- **Primjer zahtjeva:** `GET /news/categories`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","categories":[{"id":1,"naziv":"Najave"}]}}`.
- **Moguće pogreške:** `500` dohvat nije uspio; `503` baza nije dostupna.

#### `GET /news`
- **Ovlasti:** javno.
- **Parametri:** `page` (zadano 1, >=1), `per_page` (zadano 12, 1–100), `category_id` (>0, opcionalno), `search` (do 100 znakova, opcionalno).
- **Primjer zahtjeva:** `GET /news?page=1&per_page=12&search=Zagreb`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","page":1,"per_page":12,"total":0,"total_pages":0,"news":[]}}`.
- **Moguće pogreške:** `422` nevaljan parametar; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `GET /news/{slug}`
- **Ovlasti:** javno. **Parametri:** `slug` u putanji (1–220 znakova).
- **Primjer zahtjeva:** `GET /news/najava-susreta-u-zagrebu`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","news":{"id":3,"naslov":"Najava susreta u Zagrebu","slug":"najava-susreta-u-zagrebu","sazetak":"Kratka najava.","sadrzaj":"<p>Vidimo se.</p>","kategorija":"Najave","autor":"ana123","slika_putanja":null,"slika_alt":null}}}`.
- **Moguće pogreške:** `404` objavljena vijest nije pronađena; `422` slug nije valjan; `500` dohvat nije uspio; `503` baza nije dostupna.

### Uređivanje vijesti

#### `GET /admin/news`
- **Ovlasti:** urednik ili administrator; urednik vidi samo vlastite vijesti.
- **Parametri:** `q` (do 100), `status_filter` (`nacrt`, `objavljeno`, `povuceno`), `category_id` (>0), `page` (zadano 1), `per_page` (zadano 20, 1–100); svi opcionalni.
- **Primjer zahtjeva:** `GET /admin/news?status_filter=nacrt&page=1&per_page=20` uz sesiju.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","page":1,"per_page":20,"total":0,"total_pages":0,"news":[]}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` uloga nema pristup; `422` nevaljan parametar; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `POST /admin/news`
- **Ovlasti:** urednik ili administrator + CSRF. Urednik smije stvoriti samo nacrt.
- **Parametri:** JSON `title` (3–200), `category_id` (>0), `summary` (1–500), `content` (1–50000; HTML se pročišćava), `status` (`nacrt` ili `objavljeno`, zadano `nacrt`).
- **Primjer zahtjeva:** `POST /admin/news` s `{"title":"Najava susreta","category_id":1,"summary":"Kratka najava.","content":"<p>Vidimo se u Zagrebu.</p>","status":"nacrt"}`.
- **Uspješan odgovor (`201`):** `{"status":"success","data":{"status":"success","message":"Vijest je uspješno kreirana.","news":{"id":3,"title":"Najava susreta","slug":"najava-susreta","category_id":1,"author_id":2,"status":"nacrt"}}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nema ovlast, CSRF nije valjan ili urednik pokušava objaviti; `404` kategorija ne postoji; `422` nevaljano polje; `500` spremanje nije uspjelo; `503` baza nije dostupna.

#### `GET /admin/news/{news_id}`
- **Ovlasti:** urednik ili administrator; urednik samo vlastitu vijest. **Parametri:** `news_id` (>0).
- **Primjer zahtjeva:** `GET /admin/news/3` uz sesiju.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","news":{"id":3,"category_id":1,"author_id":2,"image_id":null,"title":"Najava susreta","slug":"najava-susreta","summary":"Kratka najava.","content":"<p>Vidimo se.</p>","status":"nacrt","category":"Najave","author":"ana123","image_path":null}}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` urednik nije autor; `404` vijest ne postoji; `422` nevaljan ID; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `PATCH /admin/news/{news_id}`
- **Ovlasti:** administrator ili urednik (samo vlastita vijest) + CSRF. Urednik ne može slati polje `status`.
- **Parametri:** `news_id` (>0); djelomični JSON s `title` (3–200), `category_id` (>0), `summary` (1–500), `content` (1–50000) i/ili `status` (`nacrt`, `objavljeno`, `povuceno` za administratora).
- **Primjer zahtjeva:** `PATCH /admin/news/3` s `{"summary":"Ažurirana najava."}`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","message":"Vijest je uspješno ažurirana.","news":{"id":3,"title":"Najava susreta","slug":"najava-susreta","category_id":1,"author_id":2,"status":"nacrt"}}}`.
- **Moguće pogreške:** `400` nema promjenjivih polja ili sadržaj ostaje prazan; `401` nije prijavljen; `403` nema ovlasti/CSRF ili urednik pokušava promijeniti status; `404` vijest/kategorija ne postoji; `422` nevaljano polje; `500` ažuriranje nije uspjelo; `503` baza nije dostupna.

#### `DELETE /admin/news/{news_id}`
- **Ovlasti:** samo administrator + CSRF. **Parametri:** `news_id` (>0).
- **Primjer zahtjeva:** `DELETE /admin/news/3` uz sesiju i CSRF zaglavlje.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","message":"Vijest je trajno obrisana.","deleted_news":{"id":3,"title":"Najava susreta"}}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator/CSRF; `404` vijest ne postoji; `422` nevaljan ID; `500` brisanje nije uspjelo; `503` baza nije dostupna.

#### `POST /admin/news/{news_id}/image`
- **Ovlasti:** urednik ili administrator (urednik samo za vlastitu vijest) + CSRF.
- **Parametri:** `news_id` (>0); multipart polje `file` obavezno (JPG/PNG/WEBP, do 5 MB); `alt_text` opcionalan (do 255 znakova).
- **Primjer zahtjeva:** `curl -X POST http://127.0.0.1:8000/admin/news/3/image -b cookies.txt -H "X-CSRF-Token: TOKEN" -F "file=@slika.jpg" -F "alt_text=Automobilski susret"`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","message":"Slika je uspješno učitana.","image":{"id":8,"path":"img/abc123.jpg","url":"/uploads/img/abc123.jpg","original_name":"slika.jpg","mime_type":"image/jpeg","size_bytes":120000,"alt_text":"Automobilski susret"}}}`.
- **Moguće pogreške:** `400` format nije dopušten/datoteka je prazna ili neispravna; `401` nije prijavljen; `403` nema ovlasti/CSRF; `404` vijest ne postoji; `413` slika je veća od 5 MB; `422` multipart polja nisu valjana; `500` spremanje datoteke nije uspjelo; `503` baza nije dostupna.

#### `DELETE /admin/news/{news_id}/image`
- **Ovlasti:** urednik ili administrator (urednik samo za vlastitu vijest) + CSRF. **Parametri:** `news_id` (>0).
- **Primjer zahtjeva:** `DELETE /admin/news/3/image` uz sesiju i CSRF zaglavlje.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","message":"Slika je uspješno uklonjena."}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nema ovlasti/CSRF; `404` vijest ne postoji ili nema povezanu sliku; `422` nevaljan ID; `500` uklanjanje nije uspjelo; `503` baza nije dostupna.

### Kategorije vijesti

#### `GET /admin/categories`
- **Ovlasti:** urednik ili administrator (samo čitanje).
- **Parametri:** `q` (do 100 znakova), `page` (>=1, opcionalno; bez njega nema paginacije), `per_page` (zadano 20, 1–100).
- **Primjer zahtjeva:** `GET /admin/categories?q=naj&page=1&per_page=20` uz sesiju.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","total":1,"categories":[{"id":1,"naziv":"Najave","slug":"najave","opis":null}],"page":1,"per_page":20,"total_pages":1}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` uloga nema pristup; `422` nevaljan parametar; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `POST /admin/categories`
- **Ovlasti:** administrator + CSRF. **Parametri:** JSON `name` (2–80 znakova; mora tvoriti valjan slug).
- **Primjer zahtjeva:** `POST /admin/categories` s `{"name":"Najave"}`.
- **Uspješan odgovor (`201`):** `{"status":"success","data":{"status":"success","message":"Kategorija je uspješno dodana.","category":{"id":1,"name":"Najave","slug":"najave"}}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator/CSRF; `409` kategorija s nazivom već postoji; `422` nevaljan naziv; `500` spremanje nije uspjelo; `503` baza nije dostupna.

#### `PUT /admin/categories/{category_id}`
- **Ovlasti:** administrator + CSRF. **Parametri:** `category_id` (>0) i JSON `name` (2–80, valjan slug).
- **Primjer zahtjeva:** `PUT /admin/categories/1` s `{"name":"Događanja"}`.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","message":"Kategorija je uspješno ažurirana.","category":{"id":1,"name":"Događanja","slug":"dogadanja"}}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator/CSRF; `404` kategorija ne postoji; `409` druga kategorija koristi naziv; `422` nevaljan ID/naziv; `500` ažuriranje nije uspjelo; `503` baza nije dostupna.

#### `DELETE /admin/categories/{category_id}`
- **Ovlasti:** administrator + CSRF. **Parametri:** `category_id` (>0).
- **Primjer zahtjeva:** `DELETE /admin/categories/1` uz sesiju i CSRF zaglavlje.
- **Uspješan odgovor:** `{"status":"success","data":{"status":"success","message":"Kategorija je uspješno obrisana.","deleted_category":{"id":1,"name":"Najave"}}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator/CSRF; `404` kategorija ne postoji; `409` postoje povezane vijesti; `422` nevaljan ID; `500` brisanje nije uspjelo; `503` baza nije dostupna.

### Administracija korisnika

#### `GET /admin/users`
- **Ovlasti:** administrator.
- **Parametri:** `page` (zadano 1, >=1), `per_page` (zadano 20, 1–100), `search` (do 200 znakova), `uloga_id` (1–3), `aktivan` (0 ili 1); zadnja tri opcionalna.
- **Primjer zahtjeva:** `GET /admin/users?page=1&per_page=20&uloga_id=2&aktivan=1` uz sesiju.
- **Uspješan odgovor:** `{"status":"success","data":{"success":true,"users":[],"pagination":{"page":1,"per_page":20,"total":0,"total_pages":0}}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator; `422` nevaljan parametar; `500` dohvat nije uspio; `503` baza nije dostupna.

#### `PATCH /admin/users/{user_id}/role`
- **Ovlasti:** administrator + CSRF. **Parametri:** `user_id` (>0); tijelo `uloga_id` (`1` korisnik, `2` urednik, `3` administrator).
- **Primjer zahtjeva:** `PATCH /admin/users/7/role` s `{"uloga_id":2}`.
- **Uspješan odgovor:** `{"status":"success","data":{"success":true,"message":"Korisnička uloga uspješno je promijenjena.","user_id":7,"uloga_id":2}}`.
- **Moguće pogreške:** `400` vlastita uloga ili posljednji aktivni administrator; `401` nije prijavljen; `403` nije administrator/CSRF; `404` korisnik ne postoji; `422` nevaljan ID/uloga; `500` promjena nije uspjela; `503` baza nije dostupna.

#### `PATCH /admin/users/{user_id}/status`
- **Ovlasti:** administrator + CSRF. **Parametri:** `user_id` (>0); JSON `aktivan` boolean.
- **Primjer zahtjeva:** `PATCH /admin/users/7/status` s `{"aktivan":false}`.
- **Uspješan odgovor:** `{"status":"success","data":{"success":true,"message":"Korisnički račun uspješno je deaktiviran.","user_id":7,"aktivan":false}}`.
- **Moguće pogreške:** `400` vlastiti račun ili posljednji aktivni administrator; `401` nije prijavljen; `403` nije administrator/CSRF; `404` korisnik ne postoji; `422` nevaljan ID/status; `500` promjena nije uspjela; `503` baza nije dostupna.

### Geokodiranje

#### `GET /geocoding/search`
- **Ovlasti:** administrator. **Parametri:** obavezni `q` (3–300 znakova) i `countrycodes` (dvoslovni ISO kod).
- **Primjer zahtjeva:** `GET /geocoding/search?q=Trg%20bana%20Jela%C4%8Di%C4%87a&countrycodes=hr` uz sesiju.
- **Uspješan odgovor:** `{"status":"success","data":{"results":[{"lat":"45.8131","lon":"15.9775","display_name":"Trg bana Josipa Jelačića, Zagreb, Hrvatska"}],"cached":false,"last_successful_fetch":1797350000.0}}` (rezultati ovise o Nominatimu; prazan niz znači da nije pronađen rezultat).
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator; `422` parametri ne prolaze provjeru; `502` Nominatim nije dostupan ili vraća neispravan odgovor; `500` neočekivana pogreška.

#### `GET /geocoding/reverse`
- **Ovlasti:** administrator. **Parametri:** obavezni `lat` (-90–90) i `lon` (-180–180).
- **Primjer zahtjeva:** `GET /geocoding/reverse?lat=45.8131&lon=15.9775` uz sesiju.
- **Uspješan odgovor:** `{"status":"success","data":{"result":{"name":"Trg bana Jelačića","address":{"city":"Zagreb","country_code":"hr"}},"cached":false,"last_successful_fetch":1797350000.0}}`.
- **Moguće pogreške:** `401` nije prijavljen; `403` nije administrator; `422` koordinate nedostaju ili su izvan raspona; `502` Nominatim nije dostupan ili vraća neispravan odgovor; `500` neočekivana pogreška.

### Poslužene slike

#### `GET /uploads/{path}`
- **Ovlasti:** javno čitanje datoteke slike; podržana je i metoda `HEAD`. Putanja je naziv slike spremljene nakon prijenosa (JPG, PNG ili WEBP).
- **Primjer zahtjeva:** `GET /uploads/img/abc123.jpg`.
- **Uspješan odgovor:** bajtovi slike, odgovarajući `Content-Type` (npr. `image/jpeg`); nije JSON.
- **Moguće pogreške:** `404` slika ne postoji ili putanja nije dopuštena; `405` metoda nije dopuštena.

