window.API_URL = window.location.origin;
document.addEventListener("DOMContentLoaded", async () => {
    const logoutButton = document.getElementById("logout-button");
    let currentUser = null;
    let csrfToken = null;
    // DOHVAT CSRF TOKENA
    try {
        const csrfResponse = await fetch(`${API_URL}/csrf-token`, {
            method: "GET",
            credentials: "include"
        });
        if (!csrfResponse.ok) {
            throw new Error("Dohvat CSRF tokena nije uspio.");
        }
        const csrfData = await csrfResponse.json();
        csrfToken = csrfData.csrf_token;
    } catch (error) {
        console.error("Greška prilikom dohvaćanja CSRF tokena:", error);
    }
    // PROVJERA KORISNIČKE SESIJE
    try {
        const response = await fetch(`${API_URL}/me`, {
            method: "GET",
            credentials: "include"
        });
        if (response.ok) {
            const data = await response.json();
            currentUser = data.user;
        }
    } catch (error) {
        console.error("Greška prilikom provjere sesije:", error);
    }
    // DOSTUPNOST PODATAKA DRUGIM SKRIPTAMA
    window.currentUser = currentUser;
    window.csrfToken = csrfToken;
    window.dispatchEvent(new Event("authReady"));
    // ZAŠTITA STRANICA PREMA ULOZI
    const pageRoles = document.body.dataset.pageRoles;
    if (pageRoles) {
        const allowedRoles = pageRoles.split(",").map(role => role.trim());
        if (!currentUser) {
            window.location.href = window.location.pathname.includes("/admin/")
                ? "../login.html"
                : "login.html";
            return;
        }
        if (!allowedRoles.includes(currentUser.uloga)) {
            window.location.href = window.location.pathname.includes("/admin/")
                ? "../index.html"
                : "index.html";
            return;
        }
    }
    // PRIKAZ ELEMENATA NAVIGACIJE
    document.querySelectorAll("[data-auth]").forEach(element => {
        const authType = element.dataset.auth;
        if (authType === "guest") {
            element.hidden = currentUser !== null;
        }
        if (authType === "user") {
            element.hidden = currentUser === null;
        }
    });
    // PRIKAZ ELEMENATA PREMA ULOZI
    document.querySelectorAll("[data-roles]").forEach(element => {
        const allowedRoles = element.dataset.roles
            .split(",")
            .map(role => role.trim());
        element.hidden = !currentUser ||
            !allowedRoles.includes(currentUser.uloga);
    });
    // ODJAVA KORISNIKA
    if (logoutButton) {
        logoutButton.addEventListener("click", async () => {
            if (!csrfToken) {
                alert("Sigurnosna provjera nije uspjela. Osvježite stranicu i pokušajte ponovno.");
                return;
            }
            try {
                const response = await fetch(`${API_URL}/logout`, {
                    method: "POST",
                    headers: {
                        "X-CSRF-Token": csrfToken
                    },
                    credentials: "include"
                });

                if (response.ok) {
                    window.currentUser = null;
                    window.csrfToken = null;

                    window.location.href = window.location.pathname.includes("/admin/")
                        ? "../index.html"
                        : "index.html";
                } else {
                    alert("Odjava nije uspjela.");
                }
            } catch (error) {
                console.error("Greška prilikom odjave:", error);
                alert("Nije moguće povezati se s poslužiteljem.");
            }
        });
    }
});