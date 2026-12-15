const MEETS_PER_PAGE = 10;

const searchInput = document.getElementById("search-meet");
const cityFilter = document.getElementById("filter-city");
const statusFilter = document.getElementById("filter-status");
const resetButton = document.getElementById("reset-filters");

const tableBody = document.getElementById("meet-table-body");
const meetCount = document.getElementById("meet-count");
const paginationContainer = document.getElementById("pagination-buttons");

// Modal za pregled
const viewModalElement = document.getElementById("viewMeetModal");
const meetDetailsContent = document.getElementById("meet-details-content");

// Modal za brisanje
const deleteModalElement = document.getElementById("deleteMeetModal");
const deleteMeetName = document.getElementById("delete-meet-name");
const deleteMeetMessage = document.getElementById("delete-meet-message");
const confirmDeleteButton = document.getElementById("confirm-delete-meet");

let allMeets = [];
let currentPage = 1;
let searchTimeout = null;
let selectedMeetId = null;

// Statusi meetova
const STATUS_LABELS = {
    nacrt: "Nacrt",
    objavljen: "Objavljen",
    arhiviran: "Arhiviran",
    otkazan: "Otkazan",
    zavrsen: "Završen"
};
const STATUS_CLASSES = {
    nacrt: "status-draft",
    objavljen: "status-published",
    arhiviran: "status-archived",
    otkazan: "status-cancelled",
    zavrsen: "status-finished"
};


// Pomoćne funkcije
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };
        return entities[character];
    });
}

function formatDateTime(value) {
    if (!value) {
        return "—";
    }
    const normalizedValue = value.includes("T")
        ? value
        : value.replace(" ", "T");
    const date = new Date(normalizedValue);
    if (Number.isNaN(date.getTime())) {
        return escapeHTML(value);
    }
    return new Intl.DateTimeFormat("hr-HR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    }).format(date);
}

function getLocation(meet) {
    const parts = [meet.mjesto, meet.drzava].filter(Boolean);
    return parts.length ? parts.join(", ") : "—";
}


function getStatusBadge(status) {
    const label = STATUS_LABELS[status] || status;
    const cssClass = STATUS_CLASSES[status] || "status-draft";

    return `
        <span class="status-badge ${cssClass}">
            ${escapeHTML(label)}
        </span>
    `;
}


function getErrorMessage(data, fallback) {
    if (typeof data?.detail === "string") {
        return data.detail;
    }

    return fallback;
}


// Učitavanje meetova s API-ja

async function loadMeets() {
    tableBody.innerHTML = `
        <tr>
            <td colspan="6" class="empty-message">
                Učitavanje meetova...
            </td>
        </tr>
    `;

    const params = new URLSearchParams();

    const searchValue = searchInput.value.trim();
    const cityValue = cityFilter.value;
    const statusValue = statusFilter.value;

    if (searchValue) {
        params.append("q", searchValue);
    }

    if (cityValue) {
        params.append("city", cityValue);
    }

    if (statusValue) {
        params.append("status", statusValue);
    }

    try {
        const response = await fetch(
            `${API_URL}/admin/meets?${params.toString()}`,
            {
                method: "GET",
                credentials: "include",
                headers: {
                    "Accept": "application/json"
                }
            }
        );

        if (response.status === 401) {
            window.location.href = "../login.html";
            return;
        }

        if (response.status === 403) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty-message">
                        Nemate dopuštenje za pregled meetova.
                    </td>
                </tr>
            `;

            meetCount.textContent = "";
            paginationContainer.innerHTML = "";
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                getErrorMessage(data, "Greška pri učitavanju meetova.")
            );
        }

        allMeets = Array.isArray(data.meets) ? data.meets : [];

        populateCityFilter(data.cities || []);

        currentPage = 1;
        renderMeets();

    } catch (error) {
        console.error("Greška pri učitavanju meetova:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="6" class="empty-message">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

        meetCount.textContent = "";
        paginationContainer.innerHTML = "";
    }
}


// Popunjavanje filtera gradovima

function populateCityFilter(cities) {
    const selectedCity = cityFilter.value;

    cityFilter.innerHTML = `
        <option value="">Svi gradovi</option>
    `;

    cities.forEach(city => {
        const option = document.createElement("option");

        option.value = city;
        option.textContent = city;

        cityFilter.appendChild(option);
    });

    if ([...cityFilter.options].some(option => option.value === selectedCity)) {
        cityFilter.value = selectedCity;
    }
}


// Prikaz tablice

function renderMeets() {
    const totalMeets = allMeets.length;
    const totalPages = Math.ceil(totalMeets / MEETS_PER_PAGE);

    if (totalMeets === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="6" class="empty-message">
                    Nije pronađen nijedan meet.
                </td>
            </tr>
        `;
        meetCount.textContent = "";
        paginationContainer.innerHTML = "";
        return;
    }

    if (currentPage > totalPages) {
        currentPage = totalPages;
    }

    const startIndex = (currentPage - 1) * MEETS_PER_PAGE;
    const endIndex = Math.min(startIndex + MEETS_PER_PAGE, totalMeets);

    const visibleMeets = allMeets.slice(startIndex, endIndex);

    tableBody.innerHTML = visibleMeets.map(meet => `
        <tr>
            <td>
                <span class="meet-title">
                    ${escapeHTML(meet.naziv)}
                </span>
            </td>

            <td>
                ${escapeHTML(getLocation(meet))}
            </td>

            <td>
                ${escapeHTML(meet.kreirao_ime || "Nepoznato")}
            </td>

            <td>
                ${getStatusBadge(meet.status)}
            </td>

            <td>
                ${formatDateTime(meet.azurirano)}
            </td>

            <td>
                <button
                    type="button"
                    class="action-btn"
                    title="Pregledaj meet"
                    aria-label="Pregledaj meet"
                    data-action="view"
                    data-id="${Number(meet.id)}"
                >
                    <i class="bi bi-eye"></i>
                </button>

                <a
                    href="meet_editor.html?id=${encodeURIComponent(meet.id)}"
                    class="action-btn"
                    title="Uredi meet"
                    aria-label="Uredi meet"
                >
                    <i class="bi bi-pencil"></i>
                </a>

                <button
                    type="button"
                    class="action-btn"
                    title="Obriši meet"
                    aria-label="Obriši meet"
                    data-action="delete"
                    data-id="${Number(meet.id)}"
                >
                    <i class="bi bi-trash3"></i>
                </button>
            </td>
        </tr>
    `).join("");

    meetCount.textContent = `Stranica ${currentPage} od ${totalPages}`;
    renderPagination(totalPages);
}


// Paginacija
function renderPagination(totalPages) {
    let buttons = "";

    buttons += `
        <button
            class="btn btn-sm btn-outline-secondary me-1"
            data-page="${currentPage - 1}"
            ${currentPage === 1 ? "disabled" : ""}
        >
            <i class="bi bi-chevron-left"></i>
        </button>
    `;

    for (let page = 1; page <= totalPages; page++) {
        buttons += `
            <button
                class="btn btn-sm ${page === currentPage ? "btn-burgundy" : "btn-outline-secondary"} me-1"
                data-page="${page}"
            >
                ${page}
            </button>
        `;
    }

    buttons += `
        <button
            class="btn btn-sm btn-outline-secondary"
            data-page="${currentPage + 1}"
            ${currentPage === totalPages ? "disabled" : ""}
        >
            <i class="bi bi-chevron-right"></i>
        </button>
    `;

    paginationContainer.innerHTML = buttons;
}

paginationContainer.addEventListener("click", event => {
    const button = event.target.closest("button[data-page]");

    if (!button || button.disabled) {
        return;
    }

    const page = Number(button.dataset.page);

    if (!Number.isInteger(page) || page < 1) {
        return;
    }

    currentPage = page;
    renderMeets();
});

function createPaginationButton(label, page, disabled, ariaLabel) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "btn btn-sm btn-outline-secondary";
    button.textContent = label;
    button.disabled = disabled;
    button.setAttribute("aria-label", ariaLabel);

    button.addEventListener("click", () => {
        currentPage = page;
        renderMeets();
    });

    return button;
}


// Pregled detalja meeta

function showMeetDetails(meetId) {
    const meet = allMeets.find(
        item => Number(item.id) === Number(meetId)
    );

    if (!meet) {
        return;
    }

    meetDetailsContent.innerHTML = `
        <div class="mb-3">
            <label class="filter-label">Naziv meeta</label>
            <p>${escapeHTML(meet.naziv)}</p>
        </div>

        <div class="mb-3">
            <label class="filter-label">Opis</label>
            <p>${escapeHTML(meet.opis || "—")}</p>
        </div>

        <div class="mb-3">
            <label class="filter-label">Lokacija</label>
            <p>${escapeHTML(getLocation(meet))}</p>
        </div>

        <div class="mb-3">
            <label class="filter-label">Adresa</label>
            <p>${escapeHTML(meet.adresa || "—")}</p>
        </div>

        <div class="row">
            <div class="col-md-6 mb-3">
                <label class="filter-label">Početak</label>
                <p>${formatDateTime(meet.pocetak)}</p>
            </div>

            <div class="col-md-6 mb-3">
                <label class="filter-label">Završetak</label>
                <p>${formatDateTime(meet.kraj)}</p>
            </div>
        </div>

        <div class="row">
            <div class="col-md-6 mb-3">
                <label class="filter-label">Maksimalan broj vozila</label>
                <p>${escapeHTML(meet.max_vozila ?? "Nije ograničeno")}</p>
            </div>

            <div class="col-md-6 mb-3">
                <label class="filter-label">Status</label>
                <p>${getStatusBadge(meet.status)}</p>
            </div>
        </div>

        <div class="row">
            <div class="col-md-6 mb-3">
                <label class="filter-label">Geografska širina</label>
                <p>${escapeHTML(meet.latitude)}</p>
            </div>

            <div class="col-md-6 mb-3">
                <label class="filter-label">Geografska dužina</label>
                <p>${escapeHTML(meet.longitude)}</p>
            </div>
        </div>
    `;

    const modal = bootstrap.Modal.getOrCreateInstance(viewModalElement);
    modal.show();
}


// Modal za brisanje

function showDeleteMeetModal(meetId) {
    const meet = allMeets.find(
        item => Number(item.id) === Number(meetId)
    );

    if (!meet) {
        return;
    }

    selectedMeetId = meet.id;

    deleteMeetName.textContent = meet.naziv;
    deleteMeetMessage.textContent = "";
    deleteMeetMessage.classList.add("d-none");

    confirmDeleteButton.disabled = false;
    confirmDeleteButton.innerHTML =
        '<i class="bi bi-trash3 me-2"></i>Obriši meet';

    const modal = bootstrap.Modal.getOrCreateInstance(deleteModalElement);
    modal.show();
}


// Potvrda i izvršavanje brisanja


async function deleteMeet() {
    if (selectedMeetId === null) {
        return;
    }

    confirmDeleteButton.disabled = true;
    confirmDeleteButton.innerHTML =
        '<span class="spinner-border spinner-border-sm me-2"></span>Brisanje...';

    deleteMeetMessage.textContent = "";
    deleteMeetMessage.classList.add("d-none");

    try {
        // DOHVAT CSRF TOKENA
        const csrfResponse = await fetch(`${API_URL}/csrf-token`, {
            method: "GET",
            credentials: "include"
        });

        if (!csrfResponse.ok) {
            throw new Error("Sigurnosna provjera nije uspjela.");
        }

        const csrfData = await csrfResponse.json();
        const csrfToken = csrfData.csrf_token;

        if (!csrfToken) {
            throw new Error("Sigurnosni token nije dostupan.");
        }

        // BRISANJE MEETA
        const response = await fetch(
            `${API_URL}/admin/meets/${encodeURIComponent(selectedMeetId)}`,
            {
                method: "DELETE",
                credentials: "include",
                headers: {
                    "Accept": "application/json",
                    "X-CSRF-Token": csrfToken
                }
            }
        );

        if (response.status === 401) {
            window.location.href = "../login.html";
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                getErrorMessage(data, "Brisanje meeta nije uspjelo.")
            );
        }

        const modal = bootstrap.Modal.getOrCreateInstance(deleteModalElement);
        modal.hide();

        selectedMeetId = null;

        await loadMeets();

    } catch (error) {
        console.error("Greška pri brisanju meeta:", error);

        deleteMeetMessage.textContent = error.message;
        deleteMeetMessage.classList.remove("d-none");

    } finally {
        confirmDeleteButton.disabled = false;
        confirmDeleteButton.innerHTML =
            '<i class="bi bi-trash3 me-2"></i>Obriši meet';
    }
}



searchInput.addEventListener("input", () => {
    clearTimeout(searchTimeout);

    searchTimeout = setTimeout(() => {
        loadMeets();
    }, 350);
});


cityFilter.addEventListener("change", () => {
    loadMeets();
});


statusFilter.addEventListener("change", () => {
    loadMeets();
});


resetButton.addEventListener("click", () => {
    searchInput.value = "";
    cityFilter.value = "";
    statusFilter.value = "";

    currentPage = 1;
    loadMeets();
});


// Klik na akcije u tablici

tableBody.addEventListener("click", event => {
    const viewButton = event.target.closest('[data-action="view"]');
    const deleteButton = event.target.closest('[data-action="delete"]');

    if (viewButton) {
        showMeetDetails(viewButton.dataset.id);
        return;
    }

    if (deleteButton) {
        showDeleteMeetModal(deleteButton.dataset.id);
    }
});


// Klik na potvrdu brisanja

confirmDeleteButton.addEventListener("click", deleteMeet);


// Inicijalizacija

document.addEventListener("DOMContentLoaded", () => {
    loadMeets();
});
