
document.addEventListener("DOMContentLoaded", function () {

    const resultMessage = document.getElementById("resultMessage");

    // Get the answers saved after successful assessment submission.
    let a = null;

    try {
        a = JSON.parse(localStorage.getItem("hairAnswers") || "null");
    } catch (error) {
        console.error("Could not read saved hair answers:", error);
    }

    // Check whether assessment answers are available.
    if (!a || !a.hairType) {
        resultMessage.textContent =
            "Your assessment results were not found. Please complete the quiz first.";
        resultMessage.style.color = "red";
        return;
    }

    try {

        // Display hair pattern.
        if (a.hairType) {
            document.getElementById("rType").textContent = a.hairType;

            document.getElementById("rTitle").textContent =
                "Meet your " + a.hairType.toLowerCase() + " hair.";
        }

        // Display hair texture.
        if (a.texture) {
            document.getElementById("rTexture").textContent = a.texture;
        }

        // Display scalp type.
        if (a.scalp) {
            document.getElementById("rScalp").textContent = a.scalp;
        }

        // Display main hair goal.
        if (a.goal) {
            document.getElementById("rGoal").textContent = a.goal;

            document.getElementById("resultSubtitle").textContent =
                "Your main hair goal is " +
                a.goal.toLowerCase() +
                ". Let's build a routine around your needs.";
        }

        // Display ingredients to avoid.
        let avoid = (Array.isArray(a.avoid) ? a.avoid : []).filter(
            function (item) {
                return item !== "No Preference" && item !== "Other";
            }
        );

        if (
            Array.isArray(a.avoid) &&
            a.avoid.includes("Other") &&
            a.otherText
        ) {
            avoid.push(a.otherText);
        }

        if (avoid.length > 0) {
            document.getElementById("sensBox").style.display = "block";

            document.getElementById("sensText").textContent =
                "We'll flag products containing " +
                avoid.join(", ").toLowerCase() +
                ".";
        }

        // Keep assessment ID available for other frontend features.
        const assessmentId = sessionStorage.getItem("assessmentId");

        if (assessmentId) {
            sessionStorage.setItem("assessmentId", assessmentId);
        }

        // Clear the loading/error message.
        resultMessage.textContent = "";

    } catch (error) {
        console.error("Result display error:", error);

        resultMessage.textContent =
            "Could not display your assessment results. Please refresh the page.";

        resultMessage.style.color = "red";
    }

});
