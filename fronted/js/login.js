window.API_URL = window.location.origin;
document.addEventListener("DOMContentLoaded", () => {
    const loginForm = document.getElementById("login-form");
    const loginMessage = document.getElementById("login-message");
    if (!loginForm) return;
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const login = document.getElementById("email_username").value.trim();
        const password = document.getElementById("password").value;
        loginMessage.textContent = "";
        try {
            // DOHVAT CSRF TOKENA
            const csrfResponse = await fetch(`${API_URL}/csrf-token`, {
                method: "GET",
                credentials: "include"
            });
            if (!csrfResponse.ok) {
                loginMessage.textContent =
                    "Sigurnosna provjera nije uspjela. Osvježite stranicu.";
                return;
            }
            const csrfData = await csrfResponse.json();
            const csrfToken = csrfData.csrf_token;
            if (!csrfToken) {
                loginMessage.textContent =
                    "Nije moguće izvršiti sigurnosnu provjeru.";
                return;
            }
            // PRIJAVA
            const response = await fetch(`${API_URL}/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-Token": csrfToken
                },
                credentials: "include",
                body: JSON.stringify({
                    login: login,
                    password: password
                })
            });
            const data = await response.json();
            if (!response.ok) {
                if (response.status === 503) {
                    loginMessage.textContent =
                        "Poslužitelj trenutačno ne može pristupiti bazi podataka.";
                } else {
                    loginMessage.textContent =
                        data.detail || "Prijava nije uspjela.";
                }
                return;
            }
            // POHRANA NOVOG CSRF TOKENA
            if (data.csrf_token) {
                window.csrfToken = data.csrf_token;
            }
            window.currentUser = data.user;
            window.location.href = "index.html";
        } catch (error) {
            console.error("Greška prilikom prijave:", error);
            loginMessage.textContent =
                "Nije moguće povezati se s poslužiteljem.";
        }
    });
});