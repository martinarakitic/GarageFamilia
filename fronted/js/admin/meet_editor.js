
tinymce.init({
    selector: "#meet-description",
    license_key: "gpl",
    language: "en",
    height: 500,
    resize: true,
    menubar: false,
    branding: false,
    promotion: false,

    plugins: [
        "lists",
        "link",
        "image",
        "table",
        "code",
        "autolink",
        "wordcount"
    ],

    toolbar: [
        "undo redo | blocks | bold italic underline strikethrough | alignleft aligncenter alignright alignjustify | bullist numlist | outdent indent",
        "| link image table | removeformat | code"
    ],

    block_formats:
        "Odlomak=p; Naslov 2=h2; Naslov 3=h3; Naslov 4=h4",

    toolbar_mode: "wrap",

    link_default_target: "_blank",
    link_assume_external_targets: true,

    image_caption: true,
    image_title: true,

    table_default_attributes: {
        border: "1"
    },

    table_default_styles: {
        width: "100%"
    },

    paste_as_text: false,
    statusbar: false,

    content_style: `
        body {
            font-family: Montserrat, sans-serif;
            font-size: 14px;
            line-height: 1.8;
            color: #292A2C;
            padding: 15px;
        }

        h2 {
            font-size: 24px;
            font-weight: 700;
            color: #22060B;
            margin-top: 25px;
            margin-bottom: 12px;
        }

        h3 {
            font-size: 19px;
            font-weight: 700;
            color: #22060B;
            margin-top: 20px;
            margin-bottom: 10px;
        }

        h4 {
            font-size: 16px;
            font-weight: 600;
            color: #22060B;
        }

        p {
            margin-bottom: 15px;
        }

        a {
            color: #46101A;
        }

        blockquote {
            border-left: 3px solid #22060B;
            padding-left: 15px;
            color: #8D8D8A;
        }

        img {
            max-width: 100%;
            height: auto;
        }
    `
});

const form = document.getElementById("meet-editor-form");

const nameInput = document.getElementById("meet-name");
const descriptionInput = document.getElementById("meet-description");
const capacityInput = document.getElementById("meet-capacity");
const statusInput = document.getElementById("meet-status");

const startInput = document.getElementById("meet-start");
const endInput = document.getElementById("meet-end");

const countrySelect = document.getElementById("meet-country");
const cityInput = document.getElementById("meet-city");
const addressInput = document.getElementById("meet-address");

const latitudeInput = document.getElementById("meet-latitude");
const longitudeInput = document.getElementById("meet-longitude");

const findLocationButton = document.getElementById("find-location");
const locationMessage = document.getElementById("location-message");

const formMessage = document.getElementById("meet-form-message");
const saveButton = document.getElementById("save-meet-button");

const editorTitle = document.getElementById("editor-title");
const editorDescription = document.getElementById("editor-description");

const meetId = new URLSearchParams(window.location.search).get("id");

let map = null;
let marker = null;
let countries = [];
let selectedLocation = false;
let updatingLocationFields = false;


// POMOĆNE FUNKCIJE

async function getResponseData(response) {
    try {
        return await response.json();
    } catch {
        return {};
    }
}


async function getCsrfToken() {
    if (window.csrfToken) {
        return window.csrfToken;
    }

    const response = await fetch(`${API_URL}/csrf-token`, {
        method: "GET",
        credentials: "include",
        headers: {
            "Accept": "application/json"
        }
    });

    const data = await getResponseData(response);

    if (!response.ok || typeof data.csrf_token !== "string") {
        throw new Error(
            "Sigurnosni token nije moguće dohvatiti. Osvježite stranicu."
        );
    }

    window.csrfToken = data.csrf_token;

    return data.csrf_token;
}


function getErrorMessage(data, fallback) {
    if (typeof data?.detail === "string") {
        return data.detail;
    }

    if (Array.isArray(data?.detail)) {
        return data.detail
            .map(error => error.msg)
            .join(" ");
    }

    return fallback;
}


async function fetchGeocodingResponse(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
        const response = await fetch(url, {
            signal: controller.signal,
            headers: {
                "Accept": "application/json",
                "Accept-Language": "hr"
            }
        });

        if (!response.ok) {
            throw new Error(
                `Geokodiranje trenutačno nije dostupno (HTTP ${response.status}).`
            );
        }

        return response;
    } finally {
        clearTimeout(timeout);
    }
}


async function readGeocodingJson(response) {
    try {
        return await response.json();
    } catch {
        throw new Error(
            "Servis za lokacije vratio je neispravan JSON odgovor. Pokušajte ponovno ili odaberite lokaciju na karti."
        );
    }
}


function getGeocodingErrorMessage(error, fallback) {
    if (error?.name === "AbortError") {
        return "Servis za lokacije ne odgovara. Zahtjev je istekao; pokušajte ponovno ili odaberite lokaciju na karti.";
    }

    if (error instanceof TypeError) {
        return "Nije moguće povezati se sa servisom za lokacije. Provjerite internetsku vezu ili odaberite lokaciju na karti.";
    }

    return error?.message || fallback;
}


function formatGeocodingFetchTime(timestamp) {
    const date = new Date(Number(timestamp) * 1000);
    if (Number.isNaN(date.getTime())) return "vrijeme nije dostupno";
    return date.toLocaleString("hr-HR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}


function showFormMessage(message, type = "error") {
    formMessage.textContent = message;
    formMessage.className = `form-message ${type}`;
}


function clearFormMessage() {
    formMessage.textContent = "";
    formMessage.className = "form-message";
}


function showLocationMessage(message, type = "") {
    locationMessage.textContent = message;
    locationMessage.className = "location-message";

    if (type) {
        locationMessage.classList.add(type);
    }
}


function setLoading(isLoading) {
    saveButton.disabled = isLoading;
    findLocationButton.disabled = isLoading;

    saveButton.innerHTML = isLoading
        ? '<span class="spinner-border spinner-border-sm me-2"></span>Spremanje...'
        : `<i class="bi bi-check-lg me-2"></i>${meetId ? "Spremi promjene" : "Spremi meet"}`;
}


function formatDateTimeForInput(value) {
    if (!value) {
        return "";
    }

    return String(value)
        .replace(" ", "T")
        .slice(0, 16);
}


// UČITAVANJE DRŽAVA

async function loadCountries() {
    try {
        const response = await fetch(`${API_URL}/countries`, {
            method: "GET",
            credentials: "include",
            headers: {
                "Accept": "application/json"
            }
        });

        if (response.status === 401) {
            window.location.href = "../login.html";
            return false;
        }

        const data = await getResponseData(response);

        if (!response.ok) {
            throw new Error(
                getErrorMessage(data, "Države nije moguće učitati.")
            );
        }

        countries = Array.isArray(data.countries)
            ? data.countries
            : [];

        countrySelect.innerHTML = `
            <option value="" selected disabled>
                Odaberite državu
            </option>
        `;

        countries.forEach(country => {
            const option = document.createElement("option");

            option.value = country.id;
            option.textContent = country.naziv;
            option.dataset.code = country.kod;

            countrySelect.appendChild(option);
        });

        return true;

    } catch (error) {
        console.error("Greška pri učitavanju država:", error);

        showFormMessage(error.message);
        return false;
    }
}


// LEAFLET KARTA

function initializeMap() {
    map = L.map("meet-map").setView([45.815, 15.9819], 7);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19
    }).addTo(map);

    map.on("click", event => {
        setMarker(
            event.latlng.lat,
            event.latlng.lng,
            true
        );
    });

    setTimeout(() => {
        map.invalidateSize();
    }, 100);
}


function setMarker(latitude, longitude, reverseGeocode = false) {
    const position = [latitude, longitude];

    if (!marker) {
        marker = L.marker(position, {
            draggable: true
        }).addTo(map);

        marker.on("dragend", () => {
            const newPosition = marker.getLatLng();

            setMarker(
                newPosition.lat,
                newPosition.lng,
                true
            );
        });

    } else {
        marker.setLatLng(position);
    }

    latitudeInput.value = latitude;
    longitudeInput.value = longitude;

    selectedLocation = true;

    map.setView(position, 16);

    showLocationMessage(
        "Lokacija je odabrana. Koordinate su spremljene.",
        "success"
    );

    if (reverseGeocode) {
        reverseGeocodeLocation(latitude, longitude);
    }
}


function clearSelectedLocation() {
    selectedLocation = false;

    latitudeInput.value = "";
    longitudeInput.value = "";

    if (marker) {
        map.removeLayer(marker);
        marker = null;
    }

    showLocationMessage(
        "Lokacija je promijenjena. Ponovno je odaberite na karti."
    );
}


// PRONALAŽENJE ADRESE NA KARTI

async function findLocation() {
    clearFormMessage();

    const address = addressInput.value.trim();
    const city = cityInput.value.trim();
    const countryId = countrySelect.value;

    if (!countryId) {
        showLocationMessage(
            "Prvo odaberite državu.",
            "error"
        );

        countrySelect.focus();
        return;
    }

    if (!city) {
        showLocationMessage(
            "Prvo unesite grad.",
            "error"
        );

        cityInput.focus();
        return;
    }

    if (!address) {
        showLocationMessage(
            "Prvo unesite adresu ili naziv lokacije.",
            "error"
        );

        addressInput.focus();
        return;
    }

    const selectedCountry = countries.find(
        country => String(country.id) === String(countryId)
    );

    if (!selectedCountry) {
        showLocationMessage(
            "Odabrana država nije pronađena.",
            "error"
        );

        return;
    }

    const query = [
        address,
        city,
        selectedCountry.naziv
    ].join(", ");

    const countryCode = selectedCountry.kod.toLowerCase();

    findLocationButton.disabled = true;

    findLocationButton.innerHTML = `
        <span class="spinner-border spinner-border-sm me-2"></span>
        Traženje...
    `;

    try {
        const params = new URLSearchParams({
            q: query,
            countrycodes: countryCode
        });

        const response = await fetchGeocodingResponse(
            `${API_URL}/geocoding/search?${params.toString()}`,
            {
                headers: {
                    "Accept": "application/json",
                    "Accept-Language": "hr"
                }
            }
        );

        if (!response.ok) {
            throw new Error(
                "Pretraživanje lokacije trenutačno nije dostupno."
            );
        }

        const apiResponse = await readGeocodingJson(response);
        const payload = apiResponse.data || apiResponse;
        const results = payload.results;

        if (!Array.isArray(results)) {
            throw new Error(
                "Servis je vratio odgovor neočekivanog formata. Pokušajte ponovno ili odaberite lokaciju na karti."
            );
        }

        if (!results.length) {
            showLocationMessage(
                "Lokacija nije pronađena. Provjerite adresu, grad i državu.",
                "error"
            );

            return;
        }

        const result = results[0];
        const latitude = Number(result?.lat);
        const longitude = Number(result?.lon);

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result) ||
            typeof result.lat !== "string" ||
            typeof result.lon !== "string" ||
            typeof result.display_name !== "string" ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180
        ) {
            throw new Error(
                "Servis je vratio neispravne koordinate. Pokušajte ponovno ili odaberite lokaciju na karti."
            );
        }

        setMarker(
            latitude,
            longitude,
            false
        );

        showLocationMessage(
            `Pronađena lokacija: ${result.display_name}. Posljednje uspješno dohvaćeno: ${formatGeocodingFetchTime(payload.last_successful_fetch)}${payload.cached ? " (spremljeni podaci)" : ""}.`,
            "success"
        );

    } catch (error) {
        console.error("Greška pri pronalaženju lokacije:", error);

        showLocationMessage(
            getGeocodingErrorMessage(
                error,
                "Pretraživanje lokacije nije uspjelo. Pokušajte ponovno ili odaberite lokaciju na karti."
            ),
            "error"
        );

    } finally {
        findLocationButton.disabled = false;

        findLocationButton.innerHTML = `
            <i class="bi bi-search me-2"></i>
            Pronađi na karti
        `;
    }
}


// OBRNUTO GEOKODIRANJE

async function reverseGeocodeLocation(latitude, longitude) {
    try {
        const params = new URLSearchParams({
            lat: latitude,
            lon: longitude
        });

        const response = await fetchGeocodingResponse(
            `${API_URL}/geocoding/reverse?${params.toString()}`,
            {
                headers: {
                    "Accept": "application/json",
                    "Accept-Language": "hr"
                }
            }
        );

        if (!response.ok) {
            throw new Error("Nije moguće dohvatiti podatke o lokaciji.");
        }

        const apiResponse = await readGeocodingJson(response);
        const payload = apiResponse.data || apiResponse;
        const result = payload.result;

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result) ||
            !result.address ||
            typeof result.address !== "object" ||
            Array.isArray(result.address)
        ) {
            throw new Error(
                "Servis je vratio odgovor bez očekivanih podataka o adresi. Koordinate su spremljene; adresu unesite ručno."
            );
        }

        const address = result.address;
        const addressFields = [
            "city", "town", "village", "municipality", "county",
            "country_code", "road", "house_number"
        ];
        const hasInvalidAddressField = addressFields.some(
            field => address[field] !== undefined && typeof address[field] !== "string"
        );

        if (hasInvalidAddressField || (result.name !== undefined && typeof result.name !== "string")) {
            throw new Error(
                "Servis je vratio podatke o adresi u neočekivanom formatu. Koordinate su spremljene; adresu unesite ručno."
            );
        }

        updatingLocationFields = true;

        const city =
            address.city ||
            address.town ||
            address.village ||
            address.municipality ||
            address.county;

        if (city) {
            cityInput.value = city;
        }

        const countryCode = address.country_code?.toUpperCase();

        if (countryCode) {
            const matchingCountry = countries.find(
                country => country.kod.toUpperCase() === countryCode
            );

            if (matchingCountry) {
                countrySelect.value = matchingCountry.id;
            }
        }

        const streetParts = [
            address.road,
            address.house_number
        ].filter(Boolean);

        if (streetParts.length > 0) {
            addressInput.value = streetParts.join(" ");
        } else if (result.name) {
            addressInput.value = result.name;
        }

        updatingLocationFields = false;

        showLocationMessage(
            `Lokacija je uspješno određena na karti. Posljednje uspješno dohvaćeno: ${formatGeocodingFetchTime(payload.last_successful_fetch)}${payload.cached ? " (spremljeni podaci)" : ""}.`,
            "success"
        );

    } catch (error) {
        updatingLocationFields = false;

        console.error("Greška pri određivanju adrese:", error);

        showLocationMessage(
            "Koordinate su spremljene, ali podatke o adresi unesite ručno.",
            "error"
        );
    }
}


// VALIDACIJA TERMINA

function validateDateTime() {
    endInput.setCustomValidity("");

    if (!startInput.value || !endInput.value) {
        return true;
    }

    const start = new Date(startInput.value);
    const end = new Date(endInput.value);

    if (end <= start) {
        endInput.setCustomValidity(
            "Završetak mora biti nakon početka meeta."
        );

        endInput.reportValidity();
        return false;
    }
    return true;
}


function updateEndMinimum() {
    if (startInput.value) {
        endInput.min = startInput.value;
    } else {
        endInput.removeAttribute("min");
    }
    validateDateTime();
}

// UČITAVANJE POSTOJEĆEG MEETA
async function loadMeetForEditing() {
    saveButton.innerHTML = `
        <i class="bi bi-check-lg me-2"></i>
        Spremi promjene
    `;
    try {
        const response = await fetch(`${API_URL}/admin/meets`, {
            method: "GET",
            credentials: "include",
            headers: {
                "Accept": "application/json"
            }
        });
        if (response.status === 401) {
            window.location.href = "../login.html";
            return;
        }
        const data = await getResponseData(response);
        if (!response.ok) {
            throw new Error(
                getErrorMessage(data, "Meet nije moguće učitati.")
            );
        }
        const meet = (data.meets || []).find(
            item => String(item.id) === String(meetId)
        );
        if (!meet) {
            throw new Error("Meet nije pronađen.");
        }
        nameInput.value = meet.naziv || "";
        tinymce.get("meet-description").setContent(meet.opis || "");
        capacityInput.value = meet.max_vozila ?? "";
        statusInput.value = meet.status || "";
        startInput.value = formatDateTimeForInput(meet.pocetak);
        endInput.value = formatDateTimeForInput(meet.kraj);
        updateEndMinimum();
        countrySelect.value = meet.drzava_id ?? "";
        cityInput.value = meet.mjesto || "";
        addressInput.value = meet.adresa || "";
        if (
            meet.latitude !== null &&
            meet.latitude !== undefined &&
            meet.longitude !== null &&
            meet.longitude !== undefined
        ) {
            setMarker(
                Number(meet.latitude),
                Number(meet.longitude),
                false
            );
        }
        showLocationMessage(
            "Lokacija postojećeg meeta je učitana.",
            "success"
        );

    } catch (error) {
        console.error("Greška pri učitavanju meeta:", error);
        showFormMessage(error.message);
    }
}

// UNOS PODATAKA
function collectMeetData() {
    return {
        naziv: nameInput.value.trim(),
        opis: tinymce.get("meet-description").getContent(),
        mjesto: cityInput.value.trim(),
        adresa: addressInput.value.trim(),
        drzava_id: Number(countrySelect.value),
        latitude: Number(latitudeInput.value),
        longitude: Number(longitudeInput.value),
        pocetak: startInput.value,
        kraj: endInput.value,
        max_vozila: Number(capacityInput.value),
        status: statusInput.value
    };
}


// VALIDACIJA FORME
function validateMeetForm() {
    clearFormMessage();
    if (!form.checkValidity()) {
        form.reportValidity();
        return false;
    }
    const description = tinymce.get("meet-description")
        .getContent({ format: "text" })
        .trim();
    if (!description) {
        showFormMessage("Unesite opis meeta.");
        tinymce.get("meet-description").focus();
        return false;
    }
    if (!validateDateTime()) {
        return false;
    }
    if (!selectedLocation || !latitudeInput.value || !longitudeInput.value) {
        showFormMessage(
            "Morate odabrati lokaciju na karti prije spremanja."
        );
        document.getElementById("meet-map").scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
        return false;
    }
    if (
        !Number.isInteger(Number(capacityInput.value)) ||
        Number(capacityInput.value) < 1 ||
        Number(capacityInput.value) > 65535
    ) {
        showFormMessage(
            "Maksimalan broj vozila mora biti cijeli broj između 1 i 65535."
        );
        capacityInput.focus();
        return false;
    }
    const latitude = Number(latitudeInput.value);
    const longitude = Number(longitudeInput.value);
    if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        showFormMessage(
            "Odabrana lokacija nema valjane koordinate."
        );
        return false;
    }
    return true;
}



// SPREMANJE MEETA
async function saveMeet(event) {
    event.preventDefault();
    if (!validateMeetForm()) {
        return;
    }
    const meetData = collectMeetData();
    const isEditing = Boolean(meetId);
    const url = isEditing
        ? `${API_URL}/admin/meets/${encodeURIComponent(meetId)}`
        : `${API_URL}/admin/meets`;
    const method = isEditing ? "PUT" : "POST";
    setLoading(true);
    try {
        const csrfToken = await getCsrfToken();
        const response = await fetch(url, {
            method,
            credentials: "include",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json",
                "X-CSRF-Token": csrfToken
            },
            body: JSON.stringify(meetData)
        });
        if (response.status === 401) {
            window.location.href = "../login.html";
            return;
        }
        const data = await getResponseData(response);
        if (!response.ok) {
            throw new Error(
                getErrorMessage(
                    data,
                    "Došlo je do greške pri spremanju meeta."
                )
            );
        }
        showFormMessage(
            isEditing
                ? "Promjene na meetu uspješno su spremljene."
                : "Meet je uspješno kreiran.",
            "success"
        );
        setTimeout(() => {
            window.location.href = "meet_admin.html";
        }, 1000);
    } catch (error) {
        console.error("Greška pri spremanju meeta:", error);
        showFormMessage(error.message);
    } finally {
        setLoading(false);
    }
}



// EVENT LISTENERI
findLocationButton.addEventListener("click", findLocation);
form.addEventListener("submit", saveMeet);
startInput.addEventListener("change", updateEndMinimum);
endInput.addEventListener("change", validateDateTime);

addressInput.addEventListener("input", () => {
    if (!updatingLocationFields && selectedLocation) {
        clearSelectedLocation();
    }
});

cityInput.addEventListener("input", () => {
    if (!updatingLocationFields && selectedLocation) {
        clearSelectedLocation();
    }
});

countrySelect.addEventListener("change", () => {
    if (!updatingLocationFields && selectedLocation) {
        clearSelectedLocation();
    }
});



// INICIJALIZACIJA
async function initializeEditor() {
    try {
        descriptionInput.required = false;
        const countriesLoaded = await loadCountries();
        if (!countriesLoaded) {
            return;
        }
        initializeMap();
        if (meetId) {
            await loadMeetForEditing();
        }
    } catch (error) {
        console.error("Greška pri inicijalizaciji editora:", error);
        showFormMessage("Editor nije moguće učitati.");
    }
}
document.addEventListener("DOMContentLoaded", initializeEditor);
