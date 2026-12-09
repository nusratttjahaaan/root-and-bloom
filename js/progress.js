
const API_URL = "/api/hair-care-logs";

const bars = document.getElementById("bars");
const chartTitle = document.getElementById("chartTitle");
const loadingMessage = document.getElementById("loadingMessage");

let allLogs = [];
let currentMode = "week";

// Get logged-in user
function getUser() {
    try {
        const saved =
            sessionStorage.getItem("loggedInUser") ||
            localStorage.getItem("loggedInUser");

        if (!saved) return null;

        const user = JSON.parse(saved);
        return user.user || user;
    } catch (error) {
        console.error("User loading error:", error);
        return null;
    }
}

// Get authentication token
function getToken() {
    return sessionStorage.getItem("token") ||
           localStorage.getItem("token");
}

const user = getUser();
const userId = Number(user?.user_id || user?.id);
const token = getToken();

function authHeaders() {
    return {
        "Authorization": "Bearer " + getToken()
    };
}

function dateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getDate(dateString) {
    return new Date(dateString + "T00:00:00");
}

function isCompleted(log) {
    return Number(log.is_completed) === 1;
}

function completedLogs(logs) {
    return logs.filter(isCompleted);
}

function getMonday(date) {
    const result = new Date(date);
    const day = result.getDay();

    result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));
    result.setHours(0, 0, 0, 0);

    return result;
}

function getThisWeekLogs() {
    const monday = getMonday(new Date());
    const sunday = new Date(monday);

    sunday.setDate(monday.getDate() + 7);

    return allLogs.filter(log => {
        const date = getDate(log.log_date);
        return date >= monday && date < sunday;
    });
}

function getThisMonthLogs() {
    const now = new Date();

    return allLogs.filter(log => {
        const date = getDate(log.log_date);

        return date.getMonth() === now.getMonth() &&
               date.getFullYear() === now.getFullYear();
    });
}

function calculateStreak() {
    const completedDates = new Set(
        completedLogs(allLogs).map(log => log.log_date)
    );

    const dates = [...completedDates].sort();

    if (dates.length === 0) {
        return { current: 0, best: 0 };
    }

    let best = 0;
    let streak = 0;
    let previousDate = null;

    dates.forEach(dateString => {
        const date = getDate(dateString);

        if (previousDate) {
            const difference =
                (date - previousDate) / (1000 * 60 * 60 * 24);

            streak = difference === 1 ? streak + 1 : 1;
        } else {
            streak = 1;
        }

        best = Math.max(best, streak);
        previousDate = date;
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    let current = 0;

    let checkDate = completedDates.has(dateKey(today))
        ? today
        : yesterday;

    while (completedDates.has(dateKey(checkDate))) {
        current++;

        checkDate = new Date(checkDate);
        checkDate.setDate(checkDate.getDate() - 1);
    }

    return { current, best };
}

function updateStats() {
    const weekLogs = getThisWeekLogs();
    const monthLogs = getThisMonthLogs();

    const completedThisWeek = completedLogs(weekLogs).length;

    const weeklyPercentage = weekLogs.length
        ? Math.round((completedThisWeek / weekLogs.length) * 100)
        : 0;

    document.getElementById("weeklyCompletion").textContent =
        weeklyPercentage + "%";

    document.getElementById("weeklyMessage").textContent =
        completedThisWeek + " activities completed";

    document.getElementById("activitiesDone").textContent =
        completedLogs(monthLogs).length;

    const streak = calculateStreak();

    document.getElementById("currentStreak").textContent =
        streak.current + (streak.current === 1 ? " day" : " days");

    document.getElementById("bestStreak").textContent =
        "Best: " + streak.best + (streak.best === 1 ? " day" : " days");

    updateRoutineBalance(weekLogs);
    updateInsight(weekLogs);
}

function updateRoutineBalance(logs) {
    const completed = completedLogs(logs);

    function countActivities(keywords) {
        return completed.filter(log =>
            keywords.some(word =>
                String(log.activity).toLowerCase().includes(word)
            )
        ).length;
    }

    document.getElementById("washingCount").textContent =
        countActivities(["wash"]) + " of 4";

    document.getElementById("conditioningCount").textContent =
        countActivities(["condition"]) + " of 4";

    document.getElementById("scalpCount").textContent =
        countActivities(["scalp"]) + " of 3";

    document.getElementById("maskCount").textContent =
        countActivities(["mask"]) + " of 2";
}

function updateInsight(logs) {
    const completed = completedLogs(logs);

    const title = document.getElementById("insightTitle");
    const message = document.getElementById("insightText");

    if (completed.length === 0) {
        title.textContent = "Your hair journey starts here!";
        message.textContent =
            "Complete your hair care activities to see your progress.";
        return;
    }

    const counts = {
        washing: completed.filter(log =>
            log.activity.toLowerCase().includes("wash")
        ).length,

        conditioning: completed.filter(log =>
            log.activity.toLowerCase().includes("condition")
        ).length,

        scalp: completed.filter(log =>
            log.activity.toLowerCase().includes("scalp")
        ).length,

        masks: completed.filter(log =>
            log.activity.toLowerCase().includes("mask")
        ).length
    };

    const strongest = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])[0];

    const names = {
        washing: "Washing",
        conditioning: "Conditioning",
        scalp: "Scalp care",
        masks: "Hair masks"
    };

    title.textContent = names[strongest[0]] + " is your strongest habit!";

    message.textContent =
        "You've completed " + completed.length +
        " activities this week. Keep taking care of your hair!";
}

function drawChart(mode) {
    currentMode = mode;

    const now = new Date();
    let labels = [];
    let values = [];

    if (mode === "week") {
        chartTitle.textContent = "This week";

        const monday = getMonday(now);
        const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

        for (let i = 0; i < 7; i++) {
            const date = new Date(monday);
            date.setDate(monday.getDate() + i);

            const key = dateKey(date);

            const dayLogs = allLogs.filter(log =>
                log.log_date === key
            );

            const done = completedLogs(dayLogs).length;

            labels.push(names[i]);

            values.push(dayLogs.length
                ? Math.round((done / dayLogs.length) * 100)
                : 0);
        }
    } else {
        chartTitle.textContent = "This month";

        const year = now.getFullYear();
        const month = now.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        for (let week = 0; week < 5; week++) {
            const startDay = week * 7 + 1;
            const endDay = Math.min(startDay + 6, daysInMonth);

            const weekLogs = allLogs.filter(log => {
                const date = getDate(log.log_date);

                return date.getFullYear() === year &&
                       date.getMonth() === month &&
                       date.getDate() >= startDay &&
                       date.getDate() <= endDay;
            });

            const done = completedLogs(weekLogs).length;

            labels.push("Week " + (week + 1));

            values.push(weekLogs.length
                ? Math.round((done / weekLogs.length) * 100)
                : 0);
        }
    }

    bars.innerHTML = labels.map((label, i) => {
        return `
            <div class="bar-col">
                <div class="bar-wrap">
                    <div class="bar" style="height:${Math.max(values[i], 2)}%"></div>
                </div>
                <span>${label}</span>
            </div>
        `;
    }).join("");
}

// Week / Month buttons
document.querySelectorAll(".seg button").forEach(button => {
    button.addEventListener("click", function () {
        document.querySelectorAll(".seg button").forEach(btn => {
            btn.classList.remove("active");
        });

        this.classList.add("active");
        drawChart(this.dataset.mode);
    });
});

// Load progress from backend
async function loadProgress() {
    if (!Number.isInteger(userId) || userId <= 0 || !token) {
        loadingMessage.textContent =
            "Please log in again to see your progress.";

        bars.innerHTML = "";
        return;
    }

    if (user.name) {
        document.getElementById("userName").textContent = user.name;
    }

    try {
        const response = await fetch(`${API_URL}/${userId}`, {
            method: "GET",
            headers: authHeaders()
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not load activities.");
        }

        allLogs = Array.isArray(data) ? data : data.logs || [];

        loadingMessage.textContent = "";

        updateStats();
        drawChart("week");

    } catch (error) {
        console.error("Progress error:", error);

        loadingMessage.textContent = error.message;
        bars.innerHTML = "";
    }
}

loadProgress();
