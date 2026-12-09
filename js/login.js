
const loginForm = document.getElementById("loginForm");

loginForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const message = document.getElementById("loginMessage");

    try {
        const response = await fetch("/api/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.message || "Login failed.";
            message.style.color = "red";
            return;
        }

        // Save authentication token
        localStorage.setItem("token", data.token);
        sessionStorage.setItem("token", data.token);

        // Save logged-in user
        localStorage.setItem("loggedInUser", JSON.stringify(data.user));
        sessionStorage.setItem("loggedInUser", JSON.stringify(data.user));

        message.textContent = "Login successful!";
        message.style.color = "green";

        setTimeout(() => {
            window.location.href = "dashboard.html";
        }, 700);

    } catch (error) {
        console.error("Login error:", error);
        message.textContent = "Server connection failed.";
        message.style.color = "red";
    }
});
