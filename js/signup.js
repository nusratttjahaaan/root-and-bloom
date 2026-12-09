
const signupForm = document.getElementById("signupForm");

signupForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const fullName = document.getElementById("fullName").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    const message = document.getElementById("signupMessage");

    if (password !== confirmPassword) {
        message.textContent = "Passwords do not match!";
        message.style.color = "red";
        return;
    }

    try {
        const response = await fetch("/api/register", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                fullName,
                email,
                password
            })
        });

        const data = await response.json();

        message.textContent = data.message;
        message.style.color = response.ok ? "green" : "red";

        if (response.ok) {
            // Save the newly registered user's information
            sessionStorage.setItem(
                "loggedInUser",
                JSON.stringify(data.user)
            );

            signupForm.reset();

            setTimeout(function () {
                window.location.href = "quiz.html";
            }, 1000);
        }

    } catch (error) {
        console.error("Signup error:", error);

        message.textContent = "Server connection failed.";
        message.style.color = "red";
    }
});
