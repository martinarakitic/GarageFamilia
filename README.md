# GRGxFML

GRGxFML je web-aplikacija za organizaciju automobilskih susreta (car meetova). Korisnici mogu pregledavati meetove na karti i prijaviti vozila, a urednici i administratori upravljaju sadržajem.

## Korisničke uloge

| Uloga | Opis i mogućnosti |
|---|---|
| **Korisnik** (`korisnik`) | Registrirani korisnik može pregledavati javne meetove i vijesti, uređivati svoj profil te promijeniti lozinku. |
| **Urednik** (`urednik`) | Može pregledavati vijesti te stvarati nacrte i uređivati vlastite vijesti; može učitati ili ukloniti njihove slike. Ne može trajno brisati vijesti, mijenjati njihov status ni upravljati korisničkim računima ili kategorijama. |
| **Administrator** (`administrator`) | Ima uredničke mogućnosti te može stvarati, uređivati, objavljivati, povlačiti i brisati meetove; upravljati kategorijama vijesti; pregledavati korisničke račune te mijenjati njihove uloge i aktivnost. |

Prijava je potrebna za uređivanje profila i sve uredničke ili administratorske radnje. Ovlasti se provjeravaju na backendu.

## Preduvjeti

- Python 3.10 ili noviji
- MySQL 8.0
- Git (ako projekt preuzimate kloniranjem)

## Instalacija i lokalno pokretanje

Koraci u nastavku koriste PowerShell i izvode se iz korijenske mape projekta.

1. Klonirajte projekt i uđite u njegovu mapu:

   ```powershell
   git clone <URL-repozitorija>
   cd GRGxFML
   ```

   Ako već imate projekt, otvorite njegovu korijensku mapu.

2. Napravite i aktivirajte Python virtualno okruženje:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

   Ako PowerShell blokira aktivaciju skripte, možete instalirati pakete izravno naredbom `\.venv\Scripts\python.exe -m pip install -r requirements.txt` i pokretati aplikaciju s `\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload`.

3. Instalirajte Python pakete:

   ```powershell
   python -m pip install --upgrade pip
   pip install -r requirements.txt
   ```

4. U MySQL-u izradite praznu bazu, primjerice `grgxfam`, i uvezite strukturu tablica iz korijenske mape projekta:

   ```powershell
   mysql -u root -p -e "CREATE DATABASE grgxfam CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   Get-Content .\backend\db\GRGxFAM_baza.sql | mysql -u root -p grgxfam
   ```

   Zamijenite `root` korisnikom koji ima ovlasti za izradu baze. Ako naredba `mysql` nije dostupna u terminalu, pokrenite iste SQL datoteke kroz MySQL Workbench ili dodajte MySQL `bin` mapu u `PATH`.

5. U korijenu projekta izradite lokalnu datoteku `file.env` (nije dio repozitorija) i upišite postavke za lokalni MySQL:

   ```dotenv
   APP_ENV=development
   DB_HOST=localhost
   DB_PORT=3306
   DB_NAME=grgxfam
   DB_USER=root
   DB_PASSWORD=unesite_svoju_lozinku
   COOKIE_HTTPS_ONLY=false
   ```

   Postavite `DB_USER` i `DB_PASSWORD` na MySQL korisnika i lozinku koje ste odabrali. Aplikacija čita `file.env` pri pokretanju. Lokalni način rada (`APP_ENV=development`) potreban je za HTTP pristup bez HTTPS-a.

6. Pokrenite backend iz korijenske mape:

   ```powershell
   uvicorn backend.main:app --reload
   ```

7. Otvorite aplikaciju u pregledniku:

   1. Web-aplikacija: <http://127.0.0.1:8000/app/index.html>
   2. Provjera dostupnosti: <http://127.0.0.1:8000/health>
   3. API dokumentacija: <http://127.0.0.1:8000/docs>

Zaustavite poslužitelj s `Ctrl+C` u terminalu. Učitavanje stranica i API-ja koristi isti poslužitelj; nemojte otvarati HTML datoteke izravno s diska.

### Početni testni podaci

Po želji, nakon uvoza strukture možete uvesti `backend/db/GRGxFAM_testni_podatci.sql` u praznu bazu za lokalni razvoj. Skripta sadrži testne korisnike i sadržaj; lozinka testnih korisnika navedena je u komentaru na početku datoteke. Nemojte koristiti testne račune u produkciji.

## Konfiguracija

Obavezne varijable u `file.env` su `DB_HOST`, `DB_USER`, `DB_PASSWORD` i `DB_NAME`. `DB_PORT` zadano je `3306`. `APP_ENV=development` uključuje lokalni HTTP način i razvojnu API dokumentaciju. Ako `APP_ENV` nije postavljen na `development`, aplikacija radi u produkcijskom načinu i zahtijeva HTTPS. `COOKIE_HTTPS_ONLY` dodatno može uključiti HTTPS oznaku za kolačić sesije.

## Struktura projekta

- `backend/` – FastAPI API, poslovna logika, pristup bazi i uploadane slike.
- `backend/repositories/` – SQL upiti.
- `backend/services/` – poslovna pravila i transakcije.
- `backend/db/` – SQL datoteke za strukturu baze i testne podatke.
- `fronted/` – HTML, CSS i JavaScript sučelja.
- `img/` – logotipi i statičke slike brenda.

## API dokumentacija

Opis vlastitog HTTP API-ja, ruta, autentikacije, CSRF zaštite i primjera zahtjeva nalazi se u [API_README.md](API_README.md).

## JSON Schema za stvaranje meeta

Zahtjev `POST /admin/meets` opisan je JSON Schemom u `backend/schemas/meet-create.schema.json`. Uz shemu se nalaze valjani i nevaljani primjeri. Provjera se pokreće iz korijena projekta:

```powershell
python backend/schemas/validate_meet_examples.py
```

Očekivani rezultat je `Valjani primjer: PROŠAO` i `Nevaljani primjer: ODBIJEN`, nakon čega se ispisuju polja koja krše shemu. Ovisnost `jsonschema` instalira se zajedno s ostalim paketima iz `requirements.txt`. Pydantic model `MeetData` dodatno provjerava valjanost datuma, redoslijed početka i kraja te lokalno vrijeme za Zagreb bez UTC pomaka.

## Vanjski servis za lokacije

Uređivač meeta koristi javni OpenStreetMap Nominatim servis za traženje i obrnuto geokodiranje lokacija. Zahtjevi prolaze kroz backend `/geocoding` rute; frontend ne zove servis izravno. Backend postavlja vremensko ograničenje od 8 sekundi, sprema valjane odgovore u memorijski cache na 24 sata i ograničava nove pozive na najviše jedan u sekundi. Ako servis ne odgovori ili vrati neispravne podatke, lokacija se može odabrati ručno na karti. Pravila javnog servisa: <https://operations.osmfoundation.org/policies/nominatim/>.

## Glavne biblioteke

- FastAPI, Starlette i Pydantic: API rute, HTTP obrada i validacija ulaza.
- MySQL Connector/Python: pristup MySQL bazi.
- python-dotenv: lokalno učitavanje konfiguracije.
- APScheduler: periodičko arhiviranje završenih meetova.
- pwdlib s Argon2 i bcrypt: hashiranje i provjera lozinki.
- Pillow: obrada uploadanih slika.
- nh3: čišćenje HTML sadržaja vijesti.
- python-multipart: obrada obrazaca i datoteka za upload.
- email-validator: provjera email adresa.
- jsonschema: provjera primjera zahtjeva prema JSON Schemi.
- Uvicorn: ASGI poslužitelj za lokalno pokretanje.

Potpuni popis instalabilnih Python paketa i podržanih verzija nalazi se u [`requirements.txt`](requirements.txt).




