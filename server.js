
require("dotenv").config();

const express = require("express");
const db = require("./config/db");
const crypto = require("crypto");
const { promisify } = require("util");

const scrypt = promisify(crypto.scrypt);
const app = express();
const PORT = process.env.PORT || 3000;

const TOKEN_SECRET =
    process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");

if (!process.env.JWT_SECRET) {
    console.warn("WARNING: JWT_SECRET is not set. Login tokens will not survive server restarts.");
}

app.use(express.json({ limit: "5mb" }));

// -------------------- ADMIN PAGE --------------------

app.get("/admin.html", (req, res) => {
    res.sendFile(__dirname + "/admin.html");
});

// -------------------- AUTHENTICATION --------------------

function createToken(user) {
    const payload = {
        userId: user.user_id,
        email: user.email,
        role: user.role || "user",
        exp: Math.floor(Date.now() / 1000) + (60 * 60 * 24)
    };

    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");

    const signature = crypto
        .createHmac("sha256", TOKEN_SECRET)
        .update(encoded)
        .digest("base64url");

    return encoded + "." + signature;
}

function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            message: "Please log in to access this resource."
        });
    }

    const parts = authHeader.substring(7).split(".");

    if (parts.length !== 2) {
        return res.status(401).json({ message: "Invalid login token." });
    }

    try {
        const [encoded, receivedSignature] = parts;

        const expectedSignature = crypto
            .createHmac("sha256", TOKEN_SECRET)
            .update(encoded)
            .digest();

        const receivedBuffer = Buffer.from(receivedSignature, "base64url");

        if (
            receivedBuffer.length !== expectedSignature.length ||
            !crypto.timingSafeEqual(receivedBuffer, expectedSignature)
        ) {
            return res.status(401).json({ message: "Invalid login token." });
        }

        const payload = JSON.parse(
            Buffer.from(encoded, "base64url").toString("utf8")
        );

        if (!payload.userId || payload.exp < Math.floor(Date.now() / 1000)) {
            return res.status(401).json({
                message: "Your login session has expired. Please log in again."
            });
        }

        req.user = payload;
        next();
    } catch (error) {
        return res.status(401).json({ message: "Invalid login token." });
    }
}

function authorizeUser(req, res, next) {
    const requestedUserId = Number(
        req.params.userId ||
        req.body.user_id ||
        req.query.user_id
    );

    if (
        !Number.isInteger(requestedUserId) ||
        requestedUserId !== Number(req.user.userId)
    ) {
        return res.status(403).json({
            message: "You are not allowed to access another user's data."
        });
    }

    next();
}

async function authorizeAdmin(req, res, next) {
    try {
        const [users] = await db.execute(
            `SELECT role FROM users WHERE user_id = ? LIMIT 1`,
            [req.user.userId]
        );

        if (!users.length || users[0].role !== "admin") {
            return res.status(403).json({
                message: "Admin access only."
            });
        }

        next();
    } catch (error) {
        console.error("Admin authorization error:", error.message);
        res.status(500).json({
            message: "Could not verify admin access."
        });
    }
}

// -------------------- PRODUCT HELPERS --------------------

async function getBrandId(brandName, connection = db) {
    const name = String(brandName || "").trim();

    if (!name || name.length > 100) {
        throw new Error("Please enter a valid brand name.");
    }

    const [existing] = await connection.execute(
        `SELECT brand_id FROM brands WHERE brand_name = ? LIMIT 1`,
        [name]
    );

    if (existing.length) {
        return existing[0].brand_id;
    }

    try {
        const [result] = await connection.execute(
            `INSERT INTO brands (brand_name) VALUES (?)`,
            [name]
        );

        return result.insertId;
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            const [rows] = await connection.execute(
                `SELECT brand_id FROM brands WHERE brand_name = ? LIMIT 1`,
                [name]
            );

            if (rows.length) return rows[0].brand_id;
        }

        throw error;
    }
}

function validateProduct(body) {
    const name = String(body.name || "").trim();
    const brand = String(body.brand || "").trim();
    const category = String(body.category || "").trim();
    const reason = String(body.reason || "").trim();
    const price = Number(body.price);

    if (!name || !brand || !category) {
        throw new Error("Please fill in the product name, brand and category.");
    }

    if (name.length > 150 || brand.length > 100 || category.length > 100) {
        throw new Error("One or more product fields are too long.");
    }

    if (!Number.isFinite(price) || price < 0 || price > 99999999) {
        throw new Error("Please enter a valid product price.");
    }

    if (reason.length > 255) {
        throw new Error("Product description must be 255 characters or fewer.");
    }

    const image = body.img || "";

    if (image && typeof image !== "string") {
        throw new Error("Invalid product image.");
    }

    if (
        image &&
        !image.startsWith("data:image/") &&
        !/^https?:\/\/\S+$/i.test(image)
    ) {
        throw new Error("Please provide a valid image.");
    }

    if (image.length > 4 * 1024 * 1024) {
        throw new Error("Image is too large. Please use an image under 4 MB.");
    }

    return { name, brand, category, price, reason, image };
}

// -------------------- 1. HEALTH CHECK --------------------

app.get("/api/health", async (req, res) => {
    try {
        const connection = await db.getConnection();
        connection.release();

        res.json({
            message: "Backend and MySQL connected successfully!",
            database: process.env.DB_NAME
        });
    } catch (error) {
        console.error("Health check error:", error.message);
        res.status(500).json({
            message: "Database connection failed."
        });
    }
});

// -------------------- 2. PUBLIC PRODUCTS --------------------

app.get("/api/products", async (req, res) => {
    try {
        const [products] = await db.execute(`
            SELECT p.product_id, p.product_name,
                   p.product_name AS name, p.description,
                   p.price, p.category, p.brand_id,
                   b.brand_name AS brand,
                   p.image_url, p.short_description
            FROM products p
            LEFT JOIN brands b ON p.brand_id = b.brand_id
            WHERE p.is_active = 1
            ORDER BY p.product_id
        `);

        res.json(products);
    } catch (error) {
        console.error("Products error:", error.message);
        res.status(500).json({
            message: "Could not load products."
        });
    }
});

// -------------------- 3. REGISTER --------------------

app.post("/api/register", async (req, res) => {
    try {
        const { fullName, email, password } = req.body;

        if (
            typeof fullName !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !fullName.trim() ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Please fill in all fields."
            });
        }

        if (fullName.trim().length > 100 || email.trim().length > 254) {
            return res.status(400).json({
                message: "Name or email is too long."
            });
        }

        if (password.length < 8 || password.length > 128) {
            return res.status(400).json({
                message: "Password must be between 8 and 128 characters."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({
                message: "Please enter a valid email address."
            });
        }

        const salt = crypto.randomBytes(16);
        const hashedPassword = await scrypt(password, salt, 64);
        const passwordHash =
            salt.toString("hex") + ":" + hashedPassword.toString("hex");

        await db.execute(
            `INSERT INTO users (name, email, password) VALUES (?, ?, ?)`,
            [fullName.trim(), normalizedEmail, passwordHash]
        );

        res.status(201).json({
            message: "Account created successfully!"
        });
    } catch (error) {
        console.error("Signup error:", error.message);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "This email is already registered."
            });
        }

        res.status(500).json({
            message: "Registration failed. Please try again."
        });
    }
});

// -------------------- 4. LOGIN --------------------

app.post("/api/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Please enter your email and password."
            });
        }

        const [users] = await db.execute(
            `SELECT user_id, name, email, password, role
             FROM users WHERE email = ? LIMIT 1`,
            [email.trim().toLowerCase()]
        );

        if (!users.length) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const user = users[0];
        const storedParts = user.password.split(":");

        if (storedParts.length !== 2) {
            return res.status(500).json({
                message: "Stored password format is invalid."
            });
        }

        const salt = Buffer.from(storedParts[0], "hex");
        const storedHash = Buffer.from(storedParts[1], "hex");

        if (salt.length !== 16 || storedHash.length !== 64) {
            return res.status(500).json({
                message: "Stored password format is invalid."
            });
        }

        const enteredHash = await scrypt(password, salt, 64);

        if (!crypto.timingSafeEqual(storedHash, enteredHash)) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const safeUser = {
            user_id: user.user_id,
            name: user.name,
            email: user.email,
            role: user.role || "user"
        };

        res.json({
            message: "Login successful!",
            token: createToken(safeUser),
            user: safeUser
        });
    } catch (error) {
        console.error("Login error:", error.message);
        res.status(500).json({
            message: "Login failed. Please try again."
        });
    }
});

// -------------------- 5. SUBMIT HAIR ASSESSMENT --------------------

app.post("/api/assessments", authenticateToken, async (req, res) => {
    let connection;

    try {
        const userId = Number(req.body.user_id);
        const answers = req.body.answers;

        if (!Number.isInteger(userId) || userId !== Number(req.user.userId)) {
            return res.status(403).json({
                message: "You cannot submit an assessment for another user."
            });
        }

        if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
            return res.status(400).json({
                message: "Please provide valid assessment answers."
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [questions] = await connection.execute(
            `SELECT question_id, question_key, question_type
             FROM assessment_questions ORDER BY question_order`
        );

        if (!questions.length) {
            throw new Error("No assessment questions were found.");
        }

        const preparedAnswers = [];

        for (const question of questions) {
            const questionKey = question.question_key;
            const selectedAnswer = answers[questionKey];

            if (
                selectedAnswer === undefined ||
                selectedAnswer === null ||
                selectedAnswer === ""
            ) {
                throw new Error("Please answer all assessment questions.");
            }

            const normalizedType = String(question.question_type || "")
                .toLowerCase().replace(/[_\s-]/g, "");

            const isMulti =
                normalizedType.includes("multi") ||
                normalizedType.includes("checkbox");

            let selectedOptions;

            if (isMulti) {
                if (!Array.isArray(selectedAnswer) || !selectedAnswer.length) {
                    throw new Error(
                        "Please select an answer for " + questionKey + "."
                    );
                }
                selectedOptions = selectedAnswer;
            } else {
                if (
                    typeof selectedAnswer !== "string" ||
                    !selectedAnswer.trim()
                ) {
                    throw new Error(
                        "Please select an answer for " + questionKey + "."
                    );
                }
                selectedOptions = [selectedAnswer];
            }

            for (const optionText of selectedOptions) {
                if (typeof optionText !== "string" || !optionText.trim()) {
                    throw new Error("Invalid assessment answer.");
                }

                const [options] = await connection.execute(
                    `SELECT option_id, option_text
                     FROM assessment_options
                     WHERE question_id = ? AND option_text = ?
                     LIMIT 1`,
                    [question.question_id, optionText.trim()]
                );

                if (!options.length) {
                    throw new Error(
                        "Invalid option for question: " + questionKey
                    );
                }

                let answerText = null;

                if (
                    options[0].option_text.toLowerCase() === "other" &&
                    typeof answers.otherText === "string"
                ) {
                    answerText = answers.otherText.trim().substring(0, 500);
                }

                preparedAnswers.push({
                    question_id: question.question_id,
                    option_id: options[0].option_id,
                    answer_text: answerText
                });
            }
        }

        const [assessmentResult] = await connection.execute(
            `INSERT INTO user_assessments (user_id, completed_at)
             VALUES (?, NOW())`,
            [userId]
        );

        for (const answer of preparedAnswers) {
            await connection.execute(
                `INSERT INTO assessment_answers
                 (assessment_id, question_id, option_id, answer_text)
                 VALUES (?, ?, ?, ?)`,
                [
                    assessmentResult.insertId,
                    answer.question_id,
                    answer.option_id,
                    answer.answer_text
                ]
            );
        }

        await connection.commit();

        res.status(201).json({
            message: "Hair assessment submitted successfully!",
            assessment_id: assessmentResult.insertId
        });
    } catch (error) {
        if (connection) await connection.rollback();

        console.error("Assessment submission error:", error.message);

        if (
            error.message.startsWith("Please") ||
            error.message.startsWith("Invalid")
        ) {
            return res.status(400).json({ message: error.message });
        }

        res.status(500).json({
            message: "Could not submit your hair assessment."
        });
    } finally {
        if (connection) connection.release();
    }
});

// -------------------- 6. GET PROFILE --------------------

app.get(
    "/api/profile/:userId",
    authenticateToken,
    authorizeUser,
    async (req, res) => {
        try {
            const userId = Number(req.params.userId);

            const [users] = await db.execute(
                `SELECT user_id, name, email FROM users WHERE user_id = ?`,
                [userId]
            );

            if (!users.length) {
                return res.status(404).json({ message: "User not found." });
            }

            const [profiles] = await db.execute(
                `SELECT ht.type_name AS hairPattern,
                        st.type_name AS scalpType,
                        hp.hair_texture AS hairTexture,
                        hp.washing_frequency AS washingFrequency
                 FROM hair_profiles hp
                 LEFT JOIN hair_types ht ON hp.hair_type_id = ht.hair_type_id
                 LEFT JOIN scalp_types st ON hp.scalp_type_id = st.scalp_type_id
                 WHERE hp.user_id = ? LIMIT 1`,
                [userId]
            );

            const [problems] = await db.execute(
                `SELECT p.problem_name
                 FROM user_problems up
                 JOIN hair_problems p ON up.problem_id = p.problem_id
                 WHERE up.user_id = ?`,
                [userId]
            );

            const [sensitivityRows] = await db.execute(
                `SELECT s.sensitivity_name
                 FROM user_sensitivities us
                 JOIN sensitivities s ON us.sensitivity_id = s.sensitivity_id
                 WHERE us.user_id = ?`,
                [userId]
            );

            const [allSensitivities] = await db.execute(
                `SELECT sensitivity_name FROM sensitivities
                 ORDER BY sensitivity_name`
            );

            res.json({
                user: users[0],
                profile: profiles[0] || null,
                concern: problems.length ? problems[0].problem_name : "",
                sensitivities: sensitivityRows.map(row => row.sensitivity_name),
                availableSensitivities: allSensitivities.map(
                    row => row.sensitivity_name
                )
            });
        } catch (error) {
            console.error("Profile load error:", error.message);
            res.status(500).json({
                message: "Could not load profile information."
            });
        }
    }
);

// -------------------- 7. UPDATE PROFILE --------------------

app.put(
    "/api/profile/:userId",
    authenticateToken,
    authorizeUser,
    async (req, res) => {
        let connection;

        try {
            const userId = Number(req.params.userId);

            const {
                name, email, hairPattern, scalpType,
                concern, washingFrequency, sensitivities
            } = req.body;

            if (
                typeof name !== "string" ||
                typeof email !== "string" ||
                typeof hairPattern !== "string" ||
                typeof scalpType !== "string" ||
                typeof concern !== "string" ||
                typeof washingFrequency !== "string" ||
                !name.trim() || !email.trim() ||
                !hairPattern || !scalpType || !concern || !washingFrequency
            ) {
                return res.status(400).json({
                    message: "Please complete all profile fields."
                });
            }

            if (
                name.trim().length > 100 ||
                email.trim().length > 254 ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
            ) {
                return res.status(400).json({
                    message: "Please enter a valid name and email."
                });
            }

            if (!Array.isArray(sensitivities) || sensitivities.length > 50) {
                return res.status(400).json({
                    message: "Invalid sensitivities."
                });
            }

            const [hairTypes] = await db.execute(
                `SELECT hair_type_id FROM hair_types WHERE type_name = ?`,
                [hairPattern]
            );

            const [scalpTypes] = await db.execute(
                `SELECT scalp_type_id FROM scalp_types WHERE type_name = ?`,
                [scalpType]
            );

            const [problems] = await db.execute(
                `SELECT problem_id FROM hair_problems WHERE problem_name = ?`,
                [concern]
            );

            if (!hairTypes.length || !scalpTypes.length || !problems.length) {
                return res.status(400).json({
                    message: "One of the selected hair profile options is invalid."
                });
            }

            const sensitivityIds = [];

            for (const sensitivity of sensitivities) {
                if (typeof sensitivity !== "string") {
                    return res.status(400).json({
                        message: "Invalid sensitivity."
                    });
                }

                const [rows] = await db.execute(
                    `SELECT sensitivity_id FROM sensitivities
                     WHERE sensitivity_name = ?`,
                    [sensitivity]
                );

                if (!rows.length) {
                    return res.status(400).json({
                        message: "Invalid sensitivity."
                    });
                }

                sensitivityIds.push(rows[0].sensitivity_id);
            }

            connection = await db.getConnection();
            await connection.beginTransaction();

            await connection.execute(
                `UPDATE users SET name = ?, email = ? WHERE user_id = ?`,
                [name.trim(), email.trim().toLowerCase(), userId]
            );

            const [existingProfiles] = await connection.execute(
                `SELECT profile_id FROM hair_profiles
                 WHERE user_id = ? LIMIT 1`,
                [userId]
            );

            if (existingProfiles.length) {
                await connection.execute(
                    `UPDATE hair_profiles
                     SET hair_type_id = ?, scalp_type_id = ?, washing_frequency = ?
                     WHERE profile_id = ?`,
                    [
                        hairTypes[0].hair_type_id,
                        scalpTypes[0].scalp_type_id,
                        washingFrequency,
                        existingProfiles[0].profile_id
                    ]
                );
            } else {
                await connection.execute(
                    `INSERT INTO hair_profiles
                     (user_id, hair_type_id, scalp_type_id, washing_frequency)
                     VALUES (?, ?, ?, ?)`,
                    [
                        userId,
                        hairTypes[0].hair_type_id,
                        scalpTypes[0].scalp_type_id,
                        washingFrequency
                    ]
                );
            }

            await connection.execute(
                `DELETE FROM user_problems WHERE user_id = ?`,
                [userId]
            );

            await connection.execute(
                `INSERT INTO user_problems (user_id, problem_id) VALUES (?, ?)`,
                [userId, problems[0].problem_id]
            );

            await connection.execute(
                `DELETE FROM user_sensitivities WHERE user_id = ?`,
                [userId]
            );

            for (const sensitivityId of sensitivityIds) {
                await connection.execute(
                    `INSERT INTO user_sensitivities
                     (user_id, sensitivity_id) VALUES (?, ?)`,
                    [userId, sensitivityId]
                );
            }

            await connection.commit();

            res.json({
                message: "Profile updated successfully!",
                user: {
                    user_id: userId,
                    name: name.trim(),
                    email: email.trim().toLowerCase()
                }
            });
        } catch (error) {
            if (connection) await connection.rollback();

            console.error("Profile update error:", error.message);

            if (error.code === "ER_DUP_ENTRY") {
                return res.status(409).json({
                    message: "This email is already being used."
                });
            }

            res.status(500).json({
                message: "Could not update profile."
            });
        } finally {
            if (connection) connection.release();
        }
    }
);

// -------------------- 8. GET CALENDAR ACTIVITIES --------------------

app.get(
    "/api/hair-care-logs/:userId",
    authenticateToken,
    authorizeUser,
    async (req, res) => {
        try {
            const userId = Number(req.params.userId);

            const [logs] = await db.execute(
                `SELECT log_id, user_id, activity,
                        DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date,
                        notes,
                        TIME_FORMAT(activity_time, '%H:%i') AS activity_time,
                        is_completed
                 FROM hair_care_logs
                 WHERE user_id = ?
                 ORDER BY log_date, activity_time, log_id`,
                [userId]
            );

            res.json(logs);
        } catch (error) {
            console.error("Calendar load error:", error.message);
            res.status(500).json({
                message: "Could not load calendar activities."
            });
        }
    }
);

// -------------------- 9. ADD CALENDAR ACTIVITY --------------------

app.post("/api/hair-care-logs", authenticateToken, async (req, res) => {
    try {
        const {
            user_id, activity, log_date, activity_time, notes
        } = req.body;

        const userId = Number(user_id);

        const allowedActivities = [
            "Hair mask", "Hair wash", "Conditioning",
            "Scalp oil", "Scalp massage"
        ];

        if (userId !== Number(req.user.userId)) {
            return res.status(403).json({
                message: "You cannot add activities for another user."
            });
        }

        if (
            !allowedActivities.includes(activity) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(log_date || "")
        ) {
            return res.status(400).json({
                message: "Please provide a valid activity and date."
            });
        }

        if (
            activity_time &&
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(activity_time)
        ) {
            return res.status(400).json({
                message: "Invalid activity time."
            });
        }

        if (notes != null && String(notes).length > 1000) {
            return res.status(400).json({
                message: "Notes must be 1000 characters or fewer."
            });
        }

        const [result] = await db.execute(
            `INSERT INTO hair_care_logs
             (user_id, activity, log_date, notes, activity_time, is_completed)
             VALUES (?, ?, ?, ?, ?, 0)`,
            [
                userId, activity, log_date,
                notes ? String(notes).trim() : null,
                activity_time || null
            ]
        );

        const [rows] = await db.execute(
            `SELECT log_id, user_id, activity,
                    DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date,
                    notes,
                    TIME_FORMAT(activity_time, '%H:%i') AS activity_time,
                    is_completed
             FROM hair_care_logs
             WHERE log_id = ? AND user_id = ?`,
            [result.insertId, userId]
        );

        res.status(201).json({
            message: "Activity added successfully!",
            activity: rows[0]
        });
    } catch (error) {
        console.error("Calendar add error:", error.message);
        res.status(500).json({
            message: "Could not add activity."
        });
    }
});

// -------------------- 10. UPDATE CALENDAR ACTIVITY --------------------

app.patch(
    "/api/hair-care-logs/:logId",
    authenticateToken,
    async (req, res) => {
        try {
            const logId = Number(req.params.logId);
            const userId = Number(req.body.user_id);
            const isCompleted = Number(req.body.is_completed);

            if (userId !== Number(req.user.userId)) {
                return res.status(403).json({
                    message: "You cannot update another user's activity."
                });
            }

            if (
                !Number.isInteger(logId) || logId <= 0 ||
                ![0, 1].includes(isCompleted)
            ) {
                return res.status(400).json({
                    message: "Invalid activity update."
                });
            }

            const [result] = await db.execute(
                `UPDATE hair_care_logs SET is_completed = ?
                 WHERE log_id = ? AND user_id = ?`,
                [isCompleted, logId, userId]
            );

            if (!result.affectedRows) {
                return res.status(404).json({
                    message: "Activity not found."
                });
            }

            res.json({
                message: "Activity status updated successfully!"
            });
        } catch (error) {
            console.error("Calendar update error:", error.message);
            res.status(500).json({
                message: "Could not update activity status."
            });
        }
    }
);

// -------------------- 11. ADMIN DASHBOARD --------------------

app.get(
    "/api/admin/summary",
    authenticateToken,
    authorizeAdmin,
    async (req, res) => {
        try {
            const [[userCount]] = await db.execute(
                `SELECT COUNT(*) AS total FROM users`
            );

            const [[productCount]] = await db.execute(
                `SELECT COUNT(*) AS total FROM products WHERE is_active = 1`
            );

            const [[assessmentCount]] = await db.execute(
                `SELECT COUNT(*) AS total FROM user_assessments`
            );

            res.json({
                totalUsers: userCount.total,
                totalProducts: productCount.total,
                totalAssessments: assessmentCount.total
            });
        } catch (error) {
            console.error("Admin summary error:", error.message);
            res.status(500).json({
                message: "Could not load admin statistics."
            });
        }
    }
);

app.get(
    "/api/admin/users",
    authenticateToken,
    authorizeAdmin,
    async (req, res) => {
        try {
            const [users] = await db.execute(
                `SELECT user_id, name, email, role
                 FROM users ORDER BY user_id DESC`
            );

            res.json(users);
        } catch (error) {
            console.error("Admin users error:", error.message);
            res.status(500).json({
                message: "Could not load users."
            });
        }
    }
);

app.get(
    "/api/admin/products",
    authenticateToken,
    authorizeAdmin,
    async (req, res) => {
        try {
            const [products] = await db.execute(
                `SELECT p.product_id, p.product_name,
                        p.description, p.price, p.category,
                        p.brand_id, b.brand_name AS brand,
                        p.image_url, p.short_description, p.is_active
                 FROM products p
                 LEFT JOIN brands b ON p.brand_id = b.brand_id
                 WHERE p.is_active = 1
                 ORDER BY p.product_id DESC`
            );

            res.json(products);
        } catch (error) {
            console.error("Admin products error:", error.message);
            res.status(500).json({
                message: "Could not load products."
            });
        }
    }
);

app.post(
    "/api/admin/products",
    authenticateToken,
    authorizeAdmin,
    async (req, res) => {
        try {
            const product = validateProduct(req.body);
            const brandId = await getBrandId(product.brand);

            const [result] = await db.execute(
                `INSERT INTO products
                 (product_name, description, price, category,
                  brand_id, image_url, short_description, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
                [
                    product.name,
                    product.reason,
                    product.price,
                    product.category,
                    brandId,
                    product.image || null,
                    product.reason || null
                ]
            );

            res.status(201).json({
                message: "Product added successfully!",
                product_id: result.insertId
            });
        } catch (error) {
            console.error("Admin product add error:", error.message);

            if (error.message.startsWith("Please") ||
                error.message.startsWith("One or") ||
                error.message.startsWith("Image") ||
                error.message.startsWith("Product")) {
                return res.status(400).json({ message: error.message });
            }

            res.status(500).json({
                message: "Could not add product."
            });
        }
    }
);

app.put(
    "/api/admin/products/:id",
    authenticateToken,
    authorizeAdmin,
    async (req, res) => {
        try {
            const productId = Number(req.params.id);

            if (!Number.isInteger(productId) || productId <= 0) {
                return res.status(400).json({
                    message: "Invalid product ID."
                });
            }

            const product = validateProduct(req.body);
            const brandId = await getBrandId(product.brand);

            const [result] = await db.execute(
                `UPDATE products
                 SET product_name = ?, description = ?, price = ?,
                     category = ?, brand_id = ?, image_url = ?,
                     short_description = ?
                 WHERE product_id = ? AND is_active = 1`,
                [
                    product.name,
                    product.reason,
                    product.price,
                    product.category,
                    brandId,
                    product.image || null,
                    product.reason || null,
                    productId
                ]
            );

            if (!result.affectedRows) {
                return res.status(404).json({
                    message: "Product not found."
                });
            }

            res.json({ message: "Product updated successfully!" });
        } catch (error) {
            console.error("Admin product update error:", error.message);

            if (error.message.startsWith("Please") ||
                error.message.startsWith("One or") ||
                error.message.startsWith("Image") ||
                error.message.startsWith("Product")) {
                return res.status(400).json({ message: error.message });
            }

            res.status(500).json({
                message: "Could not update product."
            });
        }
    }
);

app.delete(
    "/api/admin/products/:id",
    authenticateToken,
    authorizeAdmin,
    async (req, res) => {
        try {
            const productId = Number(req.params.id);

            if (!Number.isInteger(productId) || productId <= 0) {
                return res.status(400).json({
                    message: "Invalid product ID."
                });
            }

            const [result] = await db.execute(
                `UPDATE products SET is_active = 0
                 WHERE product_id = ? AND is_active = 1`,
                [productId]
            );

            if (!result.affectedRows) {
                return res.status(404).json({
                    message: "Product not found."
                });
            }

            res.json({ message: "Product deleted successfully!" });
        } catch (error) {
            console.error("Admin product delete error:", error.message);
            res.status(500).json({
                message: "Could not delete product."
            });
        }
    }
);

// -------------------- 12. DERMATOLOGISTS API --------------------

app.get("/api/dermatologists", async (req, res) => {
    try {
        const [doctors] = await db.execute(`
            SELECT
                dermatologist_id AS id,
                dermatologist_name AS name,
                specialty,
                experience_years AS years,
                city,
                image_url,
                description
            FROM dermatologists
            WHERE is_active = 1
            ORDER BY dermatologist_id
        `);

        res.json(doctors);

    } catch (error) {
        console.error("Dermatologists error:", error.message);

        res.status(500).json({
            message: "Could not load dermatologists."
        });
    }
});

// -------------------- 13. BLOCK SENSITIVE FILES --------------------

app.use((req, res, next) => {
    const blocked = [
        "/config",
        "/node_modules",
        "/.env",
        "/package.json",
        "/package-lock.json",
        "/server.js",
        "/.git"
    ];

    if (
        blocked.some(item =>
            req.path === item || req.path.startsWith(item + "/")
        )
    ) {
        return res.sendStatus(404);
    }

    next();
});

// -------------------- 14. FRONTEND --------------------

app.use(express.static(__dirname));

// -------------------- 15. UNKNOWN API ROUTES --------------------

app.use("/api", (req, res) => {
    res.status(404).json({
        message: "API route not found."
    });
});

// -------------------- 16. ERROR HANDLER --------------------

app.use((error, req, res, next) => {
    console.error("Unexpected server error:", error.message);

    if (res.headersSent) return next(error);

    res.status(500).json({
        message: "An unexpected server error occurred."
    });
});

// -------------------- 17. START SERVER --------------------

app.listen(PORT, () => {
    console.log(`Root & Bloom running at http://localhost:${PORT}`);
});
