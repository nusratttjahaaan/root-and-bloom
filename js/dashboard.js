
document.addEventListener("DOMContentLoaded", function () {

    // ---------- GET LOGGED-IN USER ----------

    let savedUser = null;

    try {
        savedUser = JSON.parse(
            sessionStorage.getItem("loggedInUser") || "null"
        );
    } catch (error) {
        console.error("Could not read logged-in user:", error);
    }

    if (!savedUser) {
        window.location.href = "login.html";
        return;
    }

    const user = savedUser.user || savedUser;
    const userId = user.user_id || user.id;

    if (!userId) {
        alert("Please log in again.");
        window.location.href = "login.html";
        return;
    }

    // ---------- DISPLAY USER NAME ----------

    const userName = document.getElementById("userName");
    const sidebarName = document.getElementById("sidebarName");

    const name = user.name || "User";

    if (userName) {
        userName.textContent = name;
    }

    if (sidebarName) {
        sidebarName.textContent = name;
    }

    // ---------- LOGOUT ----------

    const logoutBtn = document.getElementById("logoutBtn");

    if (logoutBtn) {
        logoutBtn.addEventListener("click", function () {

            sessionStorage.removeItem("loggedInUser");
            sessionStorage.removeItem("assessmentId");

            localStorage.removeItem("hairAnswers");

            window.location.href = "login.html";
        });
    }

    // ---------- LOAD SAVED ASSESSMENT ----------

    const pattern = document.getElementById("dashPattern");
    const texture = document.getElementById("dashTexture");
    const scalp = document.getElementById("dashScalp");

    const title = document.getElementById("dashHairTitle");
    const message = document.getElementById("dashHairMessage");
    const quizLink = document.getElementById("dashQuizLink");

    try {

        // The quiz saves these answers after successful database submission.
        const savedAnswers = localStorage.getItem("hairAnswers");

        if (!savedAnswers) {
            throw new Error("No saved assessment was found.");
        }

        const answers = JSON.parse(savedAnswers);

        if (!answers || !answers.hairType) {
            throw new Error("Assessment answers are incomplete.");
        }

        // ---------- DISPLAY PATTERN ----------

        if (pattern) {
            pattern.textContent = answers.hairType || "—";
        }

        // ---------- DISPLAY TEXTURE ----------

        if (texture) {
            texture.textContent = answers.texture || "—";
        }

        // ---------- DISPLAY SCALP ----------

        if (scalp) {
            scalp.textContent = answers.scalp || "—";
        }

        // ---------- DISPLAY PROFILE MESSAGE ----------

        if (title) {
            title.textContent =
                "Your " + answers.hairType.toLowerCase() + " hair profile";
        }

        if (message) {
            message.textContent =
                "Your main hair goal: " +
                (answers.goal || "Healthy hair");
        }

        if (quizLink) {
            quizLink.textContent = "Retake assessment ›";
        }

        console.log("Dashboard assessment loaded successfully.");

    } catch (error) {

        console.log("Assessment not available:", error.message);

        if (pattern) pattern.textContent = "—";
        if (texture) texture.textContent = "—";
        if (scalp) scalp.textContent = "—";

        if (title) {
            title.textContent = "Discover your hair needs";
        }

        if (message) {
            message.textContent =
                "Complete your hair assessment to get personalized care recommendations.";
        }

        if (quizLink) {
            quizLink.textContent = "Take hair assessment ›";
        }
    }

});
