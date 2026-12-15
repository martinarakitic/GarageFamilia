const API_BASE = window.location.origin;

const newsContainer = document.getElementById("home-news-container");
const loadingElement = document.getElementById("home-news-loading");
const emptyElement = document.getElementById("home-news-empty");
const errorElement = document.getElementById("home-news-error");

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
    if (!path || typeof path !== "string") return "";
    const normalized = path.replace(/\\/g, "/").trim();
    let imageURL;
    if (/^https?:\/\//i.test(normalized)) {
        imageURL = normalized;
    } else if (normalized.startsWith("/uploads/")) {
        imageURL = `${API_BASE}${normalized}`;
    } else if (normalized.startsWith("uploads/")) {
        imageURL = `${API_BASE}/${normalized}`;
    } else {
        imageURL = `${API_BASE}/uploads/${normalized.replace(/^\/+/, "")}`;
    }
    try {
        const parsedURL = new URL(imageURL);
        if (!["http:", "https:"].includes(parsedURL.protocol)) {
            return "";
        }
        if (parsedURL.origin !== new URL(API_BASE).origin &&
            !/^https?:\/\//i.test(normalized)) {
            return "";
        }
        return parsedURL.href;
    } catch {
        return "";
    }
}

function formatDate(date) {
    if (!date) return "";
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
        return "";
    }
    return parsedDate.toLocaleDateString("hr-HR", {
        day: "2-digit",
        month: "long",
        year: "numeric"
    });
}

function renderLatestNews(news) {
    newsContainer.innerHTML = news.map(item => {
        const imageURL = getImageURL(item.slika_putanja);
        return `
            <a href="news_detail.html?slug=${encodeURIComponent(item.slug)}"
               class="home-news-card">
                ${imageURL ? `
                    <img
                        src="${escapeHTML(imageURL)}"
                        alt="${escapeHTML(item.slika_alt || item.naslov)}"
                        class="home-news-image"
                        loading="lazy"
                        referrerpolicy="no-referrer"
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
        `;
    }).join("");
}

async function loadLatestNews() {
    loadingElement.hidden = false;
    emptyElement.hidden = true;
    errorElement.hidden = true;
    newsContainer.innerHTML = "";
    try {
        const params = new URLSearchParams({
            page: 1,
            per_page: 3
        });
        const response = await fetch(
            `${API_BASE}/news?${params.toString()}`
        );
        if (!response.ok) {
            throw new Error("Dohvaćanje novosti nije uspjelo.");
        }
        const data = await response.json();
        if (!Array.isArray(data.news) || data.news.length === 0) {
            emptyElement.hidden = false;
            return;
        }
        renderLatestNews(data.news);
    } catch (error) {
        console.error("Pogreška pri dohvaćanju najnovijih novosti:", error);
        newsContainer.innerHTML = "";
        errorElement.textContent =
            "Došlo je do pogreške pri učitavanju novosti.";
        errorElement.hidden = false;
    } finally {
        loadingElement.hidden = true;
    }
}
loadLatestNews();