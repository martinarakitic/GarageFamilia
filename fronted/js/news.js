
const API_BASE = window.location.origin;

const newsContainer = document.getElementById("news-container");
const loadingElement = document.getElementById("news-loading");
const emptyElement = document.getElementById("news-empty");
const errorElement = document.getElementById("news-error");
const paginationElement = document.getElementById("news-pagination");
const categoryFilter = document.getElementById("category-filter");
const searchInput = document.getElementById("news-search");
const searchButton = document.getElementById("news-search-button");

let selectedCategory = "";
let searchQuery = "";
let currentPage = 1;

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function getImageURL(path) {
    if (!path) return "";

    const normalized = path.replace(/\\/g, "/");

    if (normalized.startsWith("http://") ||
        normalized.startsWith("https://")) {
        return normalized;
    }

    if (normalized.startsWith("/uploads/")) {
        return API_BASE + normalized;
    }

    if (normalized.startsWith("uploads/")) {
        return `${API_BASE}/${normalized}`;
    }

    return `${API_BASE}/uploads/${normalized.replace(/^\/+/, "")}`;
}

function formatDate(date) {
    if (!date) return "";

    return new Date(date).toLocaleDateString("hr-HR", {
        day: "2-digit",
        month: "long",
        year: "numeric"
    });
}

function renderNews(news) {
    newsContainer.innerHTML = news.map(item => {
        const imageURL = getImageURL(item.slika_putanja);

        return `
            <div class="col">
                <a href="news_detail.html?slug=${encodeURIComponent(item.slug)}"
                   class="home-news-card">

                    ${imageURL ? `
                        <img
                            src="${escapeHTML(imageURL)}"
                            alt="${escapeHTML(item.slika_alt || item.naslov)}"
                            class="home-news-image"
                        >
                    ` : `
                        <div class="home-news-image home-news-no-image">
                            <i class="bi bi-newspaper"></i>
                        </div>
                    `}

                    <div class="home-news-body">

                        <span class="home-news-category">
                            ${escapeHTML(item.kategorija)}
                        </span>

                        <h3>${escapeHTML(item.naslov)}</h3>

                        <p>${escapeHTML(item.sazetak)}</p>

                        <div class="home-news-meta">
                            <span>${escapeHTML(formatDate(item.objavljeno_u))}</span>
                            <span>Pročitaj više <i class="bi bi-arrow-right"></i></span>
                        </div>

                    </div>
                </a>
            </div>
        `;
    }).join("");
}

function renderPagination(totalPages) {
    paginationElement.innerHTML = "";

    const previousButton = document.createElement("button");
    previousButton.type = "button";
    previousButton.className = "btn btn-sm btn-outline-secondary";
    previousButton.innerHTML = '<i class="bi bi-chevron-left"></i>';
    previousButton.disabled = currentPage === 1;
    previousButton.setAttribute("aria-label", "Prethodna stranica");
    previousButton.addEventListener("click", () => {
        currentPage -= 1;
        loadNews();
    });
    paginationElement.appendChild(previousButton);

    for (let page = 1; page <= totalPages; page++) {
        const button = document.createElement("button");
        button.className = page === currentPage
            ? "btn btn-sm btn-burgundy"
            : "btn btn-sm btn-outline-secondary";
        button.textContent = page;
        button.type = "button";
        button.setAttribute("aria-current", page === currentPage ? "page" : "false");

        button.addEventListener("click", () => {
            currentPage = page;
            loadNews();
        });

        paginationElement.appendChild(button);
    }

    const nextButton = document.createElement("button");
    nextButton.type = "button";
    nextButton.className = "btn btn-sm btn-outline-secondary";
    nextButton.innerHTML = '<i class="bi bi-chevron-right"></i>';
    nextButton.disabled = currentPage === totalPages;
    nextButton.setAttribute("aria-label", "Sljedeća stranica");
    nextButton.addEventListener("click", () => {
        currentPage += 1;
        loadNews();
    });
    paginationElement.appendChild(nextButton);
}

async function loadCategories() {
    try {
        const response = await fetch(`${API_BASE}/news/categories`);

        if (!response.ok) {
            throw new Error("Dohvaćanje kategorija nije uspjelo.");
        }

        const data = await response.json();

        categoryFilter.innerHTML =
            '<option value="">Sve kategorije</option>';

        data.categories.forEach(category => {
            const option = document.createElement("option");

            option.value = category.id;
            option.textContent = category.naziv;

            categoryFilter.appendChild(option);
        });

    } catch (error) {
        console.error("Pogreška pri dohvaćanju kategorija:", error);
    }
}

async function loadNews() {
    loadingElement.classList.remove("d-none");
    emptyElement.classList.add("d-none");
    errorElement.classList.add("d-none");

    try {
        const params = new URLSearchParams({
            page: currentPage,
            per_page: 12
        });

        if (selectedCategory) {
            params.append("category_id", selectedCategory);
        }

        if (searchQuery) {
            params.append("search", searchQuery);
        }

        const response = await fetch(
            `${API_BASE}/news?${params.toString()}`
        );

        if (!response.ok) {
            throw new Error("Dohvaćanje novosti nije uspjelo.");
        }

        const data = await response.json();
        currentPage = data.page || currentPage;
        const totalPages = Math.max(1, data.total_pages || 1);

        const lastUpdated = document.getElementById("news-last-updated");
        lastUpdated.textContent = `Posljednje ažurirano: ${new Date().toLocaleString("hr-HR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        })}`;
        lastUpdated.hidden = false;

        if (data.news.length === 0 && currentPage === 1) {
            newsContainer.innerHTML = "";
            paginationElement.innerHTML = "";
            emptyElement.classList.remove("d-none");
            return;
        }

        renderNews(data.news);
        renderPagination(totalPages);

    } catch (error) {
        errorElement.textContent =
            "Došlo je do pogreške pri učitavanju novosti.";

        errorElement.classList.remove("d-none");

        console.error(error);

    } finally {
        loadingElement.classList.add("d-none");
    }
}

function performSearch() {
    searchQuery = searchInput.value.trim();
    currentPage = 1;

    loadNews();
}

categoryFilter.addEventListener("change", () => {
    selectedCategory = categoryFilter.value;
    currentPage = 1;

    loadNews();
});

let searchTimeout;

searchInput.addEventListener("input", () => {
    clearTimeout(searchTimeout);

    searchTimeout = setTimeout(() => {
        performSearch();
    }, 400);
});

searchButton.addEventListener("click", () => {
    clearTimeout(searchTimeout);
    performSearch();
});

searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        clearTimeout(searchTimeout);
        performSearch();
    }
});

loadCategories();
loadNews();
