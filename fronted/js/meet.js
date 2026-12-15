
(() => {
    "use strict";

    const MEET_API = window.location.origin;
    const byId = id => document.getElementById(id);
    const isHome = document.body.dataset.meetPage === "home";

    let map = null;
    let markerLayer = null;
    let meets = [];
    let markers = new Map();
    let requestNumber = 0;
    let searchTimer = null;

    // Modal s detaljima meeta
    let detailsMap = null;
    let detailsMarker = null;
    let detailsModal = null;
    let selectedMeet = null;

    // POMOĆNE FUNKCIJE

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function formatDate(value) {
        if (!value) return "";

        const date = new Date(value.replace(" ", "T") + "Z");

        return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("hr-HR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "UTC"
        });
    }

    function message(id, text) {
        const element = byId(id);

        if (!element) return;

        element.textContent = text;
        element.hidden = !text;
    }

    // API

    async function api(path, options = {}) {
        const response = await fetch(MEET_API + path, {
            credentials: "include",
            ...options
        });

        const data = await response.json();

        if (!response.ok) {
            const detail = Array.isArray(data.detail)
                ? data.detail.map(error => error.msg).join(" ")
                : data.detail;

            throw new Error(detail || "Zahtjev nije uspio.");
        }

        return data;
    }

    // GLAVNA KARTA

    function initMap() {
        if (!window.L) {
            message(
                "meet-map-error",
                "Karta se nije učitala. Popis meetova ostaje dostupan."
            );
            return;
        }

        map = L.map("meet-map", {
            scrollWheelZoom: false
        }).setView([44.2, 17.4], 6);

        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).on("tileerror", () => {
            message(
                "meet-map-error",
                "Podloga karte trenutačno nije dostupna. Popis meetova ostaje dostupan."
            );
        }).addTo(map);

        markerLayer = L.layerGroup().addTo(map);
    }

    function pinIcon() {
        return L.divIcon({
            className: "meet-pin-wrapper",
            html: '<span class="meet-pin"></span>',
            iconSize: [30, 40],
            iconAnchor: [15, 40],
            popupAnchor: [0, -38]
        });
    }

    function renderMap(items) {
        if (!map || !markerLayer) return;

        markerLayer.clearLayers();
        markers.clear();

        const bounds = [];
        const locations = new Map();

        // Meetovi na istoj lokaciji dijele jedan pin.
        items.forEach(item => {
            const lat = Number(item.latitude);
            const lng = Number(item.longitude);

            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

            const key = lat + "," + lng;

            if (!locations.has(key)) {
                locations.set(key, {
                    point: [lat, lng],
                    items: []
                });
            }

            locations.get(key).items.push(item);
        });

        locations.forEach(location => {
            const popup = location.items.map(item => {
                return `
                    <article class="meet-popup">
                        <h3>${escapeHTML(item.naziv)}</h3>
                        <p><strong>${escapeHTML(formatDate(item.pocetak))}</strong></p>
                        <p>${escapeHTML(item.mjesto)}, ${escapeHTML(item.adresa || item.drzava)}</p>
                        ${isHome ? `
                            <a href="meet.html#meet-${encodeURIComponent(item.id)}" class="btn btn-burgundy btn-sm">Prikaži meet </a>` : `
                            <button type="button" class="btn btn-burgundy btn-sm" data-details-id="${escapeHTML(item.id)}">Prikaži meet</button>
                        `}
                    </article>
                `;
            }).join("");

            const marker = L.marker(location.point, {
                icon: pinIcon(),
                title: location.items.map(item => item.naziv).join(", "),
                keyboard: true
            }).bindPopup(popup, {
                maxWidth: 330,
                maxHeight: 320
            }).addTo(markerLayer);

            location.items.forEach(item => {
                markers.set(String(item.id), marker);
            });

            bounds.push(location.point);
        });

        if (bounds.length) {
            map.fitBounds(bounds, {
                padding: [35, 35],
                maxZoom: 12
            });
        } else {
            map.setView([44.2, 17.4], 6);
        }
    }

    // KARTICE MEETOVA

    function renderList(items) {
        byId("meet-list").innerHTML = items.map(item => `
            <article id="meet-${escapeHTML(item.id)}" class="meet-card">
                <div class="meet-card-body">
                    <h2 class="h4">${escapeHTML(item.naziv)}</h2>
                    <p class="meet-date">${escapeHTML(formatDate(item.pocetak))}</p>
                    <p>${escapeHTML(item.mjesto)} · ${escapeHTML(item.drzava)}</p>
                    <p>${escapeHTML(item.adresa)}</p>
                </div>

                <div class="meet-card-actions">
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        data-map-id="${escapeHTML(item.id)}"
                    >
                        Prikaži na karti
                    </button>

                    ${!isHome ? `
                        <button
                            type="button"
                            class="btn btn-burgundy"
                            data-details-id="${escapeHTML(item.id)}"
                        >
                            Prikaži meet
                        </button>
                    ` : ""}
                </div>
            </article>
        `).join("");

        message(
            "meet-empty",
            items.length
                ? ""
                : isHome
                    ? "Trenutačno nema nadolazećih meetova."
                    : "Nema meetova za odabrane uvjete."
        );
    }

    // UČITAVANJE MEETOVA

    async function loadMeets() {
        const number = ++requestNumber;

        message("meet-loading", "Učitavanje meetova…");
        message("meet-error", "");
        message("meet-empty", "");

        const params = new URLSearchParams();

        if (!isHome) {
            params.set("q", byId("meet-search").value.trim());
            params.set("city", byId("meet-city").value.trim());
        }

        try {
            const data = await api("/meets?" + params);

            if (number !== requestNumber) return;

            const lastUpdated = byId("meet-last-updated");
            if (lastUpdated) {
                lastUpdated.textContent = `Posljednje ažurirano: ${new Date().toLocaleString("hr-HR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                })}`;
                lastUpdated.hidden = false;
            }

            meets = data.meets;

            renderMap(meets);

            if (isHome) {
                // Na početnoj stranici prikazuju se tri najbliža nadolazeća meeta.
                const nearest = await api("/meets?upcoming=true&limit=3");

                if (number !== requestNumber) return;

                renderList(nearest.meets);
            } else {
                renderList(meets);

                byId("meet-cities").replaceChildren(
                    ...data.cities.map(city => {
                        const option = document.createElement("option");
                        option.value = city;
                        return option;
                    })
                );
            }

            const meetId = window.location.hash.startsWith("#meet-") 
                ? window.location.hash.slice(6) 
                : null;
            if (meetId) {
                const target = document.getElementById("meet-" + meetId);

                if (target) {
                    target.scrollIntoView({
                        block: "center"
                    });

                    if (!isHome) {
                        const item = meets.find(
                            meet => String(meet.id) === meetId
                        );

                        if (item) openMeetDetails(item);
                    }
                }
            }

        } catch (error) {
            if (number !== requestNumber) return;

            meets = [];

            byId("meet-list").replaceChildren();

            markerLayer?.clearLayers();
            markers.clear();

            message(
                "meet-error",
                error.message || "Nije moguće povezati se s poslužiteljem."
            );

        } finally {
            if (number === requestNumber) {
                message("meet-loading", "");
            }
        }
    }

    // MODAL S DETALJIMA MEETA

    function openMeetDetails(item) {
        if (!item || isHome || !detailsModal) return;

        selectedMeet = item;

        byId("meet-details-name").textContent = item.naziv || "";

        byId("meet-details-location").textContent =
            [item.mjesto, item.drzava].filter(Boolean).join(" · ");

        byId("meet-details-start").textContent =
            formatDate(item.pocetak) || "Nije navedeno";

        byId("meet-details-end").textContent =
            formatDate(item.kraj) || "Nije navedeno";

        byId("meet-details-address").textContent =
            item.adresa || "Nije navedena";

        byId("meet-details-capacity").textContent =
            item.max_vozila
                ? item.max_vozila + " vozila"
                : "Nije ograničeno";

        byId("meet-details-description").innerHTML =
            window.sanitizeRichContent(item.opis || "<p>Opis meeta nije dostupan.</p>", true);

        detailsModal.show();
    }

    function initMeetDetailsModal() {
        if (isHome || !byId("meetDetailsModal") || !window.bootstrap) {
            return;
        }

        const modalElement = byId("meetDetailsModal");

        detailsModal = bootstrap.Modal.getOrCreateInstance(modalElement);

        modalElement.addEventListener("shown.bs.modal", () => {
            if (!window.L || !selectedMeet) return;

            const lat = Number(selectedMeet.latitude);
            const lng = Number(selectedMeet.longitude);

            if (!detailsMap) {
                detailsMap = L.map("meet-details-map", {
                    scrollWheelZoom: false
                }).setView([44.2, 17.4], 6);

                L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
                    maxZoom: 19,
                    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                }).addTo(detailsMap);
            }

            detailsMap.invalidateSize();

            if (detailsMarker) {
                detailsMap.removeLayer(detailsMarker);
                detailsMarker = null;
            }

            if (
                Number.isFinite(lat) &&
                Number.isFinite(lng) &&
                Math.abs(lat) <= 90 &&
                Math.abs(lng) <= 180
            ) {
                detailsMap.setView([lat, lng], 15);

                detailsMarker = L.marker([lat, lng], {
                    icon: pinIcon(),
                    title: selectedMeet.naziv
                }).addTo(detailsMap);

                detailsMarker.bindPopup(`
                    <strong>${escapeHTML(selectedMeet.naziv)}</strong>
                    <br>
                    ${escapeHTML(selectedMeet.adresa || "")}
                `);
            } else {
                detailsMap.setView([44.2, 17.4], 6);
            }
        });
    }

    // KLIKOVI NA KARTICAMA

    function listClick(event) {
        const button = event.target.closest("button");

        if (!button || button.disabled) return;

        if (button.dataset.detailsId) {
            const item = meets.find(
                meet => String(meet.id) === button.dataset.detailsId
            );

            if (item) {
                openMeetDetails(item);
            }

            return;
        }

        if (button.dataset.mapId) {
            const marker = markers.get(button.dataset.mapId);

            if (marker && map) {
                map.setView(marker.getLatLng(), 14);
                marker.openPopup();

                byId("meet-map").scrollIntoView({
                    behavior: "smooth",
                    block: "center"
                });
            } else {
                message("meet-error", "Karta trenutačno nije dostupna.");
            }
        }
    }

    // INICIJALIZACIJA

    async function init() {
        try {
            initMap();
        } catch {
            message(
                "meet-map-error",
                "Karta nije dostupna. Popis meetova ostaje dostupan."
            );
        }

        byId("meet-list").addEventListener("click", listClick);
        if (!isHome) {
            byId("meet-map").addEventListener("click", listClick);
        }

        if (!isHome) {
            initMeetDetailsModal();

            byId("meet-filters").addEventListener("submit", event => {
                event.preventDefault();
                clearTimeout(searchTimer);
                loadMeets();
            });

            ["meet-search", "meet-city"].forEach(id => {
                byId(id).addEventListener("input", () => {
                    clearTimeout(searchTimer);
                    searchTimer = setTimeout(loadMeets, 350);
                });
            });

            byId("meet-reset").addEventListener("click", () => {
                byId("meet-filters").reset();
                clearTimeout(searchTimer);
                loadMeets();
            });
        }

        await loadMeets();

        if (isHome) {
            setInterval(() => {
                if (!document.hidden) {
                    loadMeets();
                }
            }, 60000);

            document.addEventListener("visibilitychange", () => {
                if (!document.hidden) {
                    loadMeets();
                }
            });
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        if (isHome || typeof window.currentUser !== "undefined") {
            init();
        } else {
            window.addEventListener("authReady", init, {once: true});
        }
    });

})();
