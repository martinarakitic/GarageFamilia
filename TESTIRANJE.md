# Testiranje projekta GRGxFML

Ovaj dokument objedinjuje očekivane rezultate svih 19 scenarija i dobivene rezultate iz provedenih provjera, razgovora i priloženog dokumenta „Testiranje”. Provjere su provedene lokalno kroz sučelje preglednika, Swagger i Postman. Osjetljivi podaci poput lozinki, CSRF tokena i email adresa nisu uključeni.

## Zapisnik scenarija

| # | Scenarij | Očekivani rezultat | Dobiveni rezultat |
|---|---|---|---|
| 1 | Registracija s valjanim podacima i postojećom državom | `201 Created`; račun je izrađen, lozinka nije vraćena u odgovoru. | **PROŠAO** — API je vratio `status: success` i poruku „Račun je uspješno kreiran.” |
| 2 | Registracija s nevaljanim emailom, prekratkom lozinkom ili nepodudarnim potvrdama | Sučelje odbije registraciju i prikaže poruku o pogrešci; zahtjev se ne šalje i račun se ne izrađuje. | **PROŠAO — klijentska provjera** — obrazac nije poslao zahtjev. API odgovor se ne očekuje jer API nije pozvan. |
| 3 | Registracija s email adresom (ili korisničkim imenom) koje već postoji | `409 Conflict`; postojeći račun ostaje nepromijenjen. | **PROŠAO** — API je vratio `409` i poruku „Korisničko ime ili email već postoje.” |
| 4 | Prijava ispravnim podacima | `200 OK`; sesija se postavlja i odgovor sadrži korisnika i CSRF token. | **PROŠAO** — API je vratio `status: success`, poruku „Uspješna prijava.”, korisničke podatke i CSRF token. |
| 5 | Prijava pogrešnom lozinkom | `401 Unauthorized`; ne otkriva se postoji li račun. | **PROŠAO** — API je vratio `401` i poruku „Neispravni podaci za prijavu.” |
| 6 | Otvaranje `/app/admin/users.html` bez prijave | `401 Unauthorized`; administracijski sadržaj se ne prikazuje. | **PROŠAO** — pristup je odbijen s `401` i porukom „Za pristup je potrebna prijava.” Odgovor je vraćen u JSON formatu unutar prikaza stranice. |
| 7 | Urednik pokuša ažurirati vijest drugog autora (`PATCH /admin/news/{id}`) | Uredniku se odbija pristup i vijest ostaje nepromijenjena (`403 Forbidden` na API-ju). | **PROŠAO — sučelje** — otvorila se prazna forma i prikazalo se da vijesti nije moguće učitati. HTTP status nije zasebno provjeren; promjene nisu spremljene. |
| 8 | Administrator pokuša promijeniti vlastitu ulogu (`PATCH /admin/users/{id}/role`) | `400 Bad Request`; uloga ostaje nepromijenjena. | **PROŠAO** — API je vratio `400` i poruku „Ne možete promijeniti vlastitu ulogu.” |
| 9 | Administrator stvori vijest (`POST /admin/news`) | `201 Created`; nacrt je spremljen i vraća se njegov ID i slug. | **PROŠAO** — API je potvrdio stvaranje nacrta „Testna vijest” (ID `5`, slug `testna-vijest`, status `nacrt`). |
| 10 | Administrator uredi i objavi vijest (`PATCH /admin/news/{id}`) | `200 OK`; promjene su spremljene, objava ima status `objavljeno`. | **REZULTAT POTVRĐEN U SUČELJU, API ZAPIS JE NEJASAN** — korisnica je potvrdila da je vijest objavljena. Sačuvani API odgovor prikazuje `status: nacrt`; zbog razlike između potvrde i odgovora status objave nije jednoznačno potvrđen u API zapisu. |
| 11 | Administrator obriše vijest (`DELETE /admin/news/{id}`) | `200 OK`; vijest je uklonjena, naknadni dohvat daje `404`. | **PROŠAO — brisanje** — API je potvrdio trajno brisanje vijesti „Testna vijest” (ID `5`). Naknadni dohvat s `404` nije potvrđen. |
| 12 | Javni dohvat nacrta (`GET /news/{slug}`) | `404 Not Found`; neobjavljena vijest nije dostupna javno. | **PROŠAO** — javni endpoint vratio je `404` i poruku „Vijest nije pronađena.” Nacrt nije javno dostupan. |
| 13 | Pretraživanje javnih vijesti s nasumičnim pojmom (`GET /news?search=...`) | `200 OK`; `total` je `0`, a `news` je prazno polje. | **PROŠAO** — pretraga bez rezultata vratila je `total: 0` i `news: []`. Dodatna pretraga vratila je jednu vijest (`total: 1`). |
| 14 | Nevaljan API zahtjev, npr. `POST /admin/news` s neispravnim poljima | `422 Unprocessable Entity`; odgovor ne otkriva unesene tajne. | **PROŠAO** — `POST /admin/news` s naslovom kraćim od dopuštenog vratio je `422` i poruku „Podaci nisu ispravni. Provjerite obavezna polja, duljinu i format podataka.” |
| 15 | Zahtjev za upravljanje vijestima bez prijave (`POST /admin/news`) | `401 Unauthorized`; nema promjene podataka. | **PROŠAO** — valjan zahtjev bez prijavljene sesije vratio je `401` i poruku „Za pristup je potrebna prijava.” |
| 16 | Dohvat nepostojeće vijesti (`GET /news/{nepostojeci-slug}`) | `404 Not Found`. | **PROŠAO** — `GET http://127.0.0.1:8000/news/test` vratio je `404 Not Found`. |
| 17 | Nedostupnost Nominatim servisa (`GET /geocoding/search`) | `502 Bad Gateway` s porukom o privremenoj nedostupnosti; sučelje dopušta ručni odabir lokacije. | **PROŠAO — API** — `GET /geocoding/search?q=…&countrycodes=si` vratio je `502 Bad Gateway` dok vanjski servis nije bio dostupan. Poruka/rezervni ručni odabir u sučelju nije potvrđen. |
| 18 | Prijenos nedopuštene datoteke na `/admin/news/{id}/image` | `400 Bad Request` za nevaljan format/sadržaj ili `413` za prekoračenu veličinu; datoteka se ne pohranjuje. | **PROŠAO** — prijenos `requirements.txt` odbijen je s `400`; dopušteni formati su JPG, PNG i WEBP. |
| 19 | Prikaz aplikacije na uskom/mobilnom zaslonu | Nema horizontalnog prelijevanja; elementi ostaju čitljivi i upotrebljivi. | **VIZUALNO PROVJERENO** — priložene su snimke mobilnog prikaza karte i registracijskog obrasca. Administracijski prikaz nije obuhvaćen snimkama. |

> Zahtjevi koji mijenjaju podatke moraju uključivati `X-CSRF-Token` dobiven s `GET /csrf-token` ili nakon prijave. Zahtjevi administracije zahtijevaju odgovarajuću aktivnu sesiju; testne račune i podatke priprema `backend/db/GRGxFAM_testni_podatci.sql`.

## Automatizacija

Automatizirana je jedna ključna poslovna logika: urednik ne može urediti vijest drugog autora. Test je u `tests/test_news_permissions.py` i pokreće se iz korijenske mape naredbom:

```powershell
python -m unittest discover -s tests -v
```

Test koristi mock bazu i ne mijenja stvarne podatke. Testni kod je dodan, ali nije pokrenut u ovom okruženju jer nije pronađena instalirana Python verzija (`py -3` javlja „No installed Python found!”). Zahtijeva Python i projektne ovisnosti iz `requirements.txt`.
