import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import sql from "../config/db.js";
import generateCode from "../utils/generateCode.js";
import { sendVerificationEmail, sendPasswordResetEmail } from "../services/emailService.js";

export async function register(req, res) {
  try {
    const { email, inviteCode } = req.body;

    const existing = await sql`SELECT id FROM users WHERE email = ${email}`;
    if (existing.length) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }

    const apartment = await sql`
      SELECT id FROM apartments WHERE invite_code = ${inviteCode}
    `;
    if (!apartment.length) {
      return res.status(400).json({ error: "Invalid apartment code" });
    }

    const code = generateCode();
    const expires = new Date(Date.now() + 10 * 60 * 1000);

    await sql`
      INSERT INTO verification_codes (email, code, expires_at)
      VALUES (${email}, ${code}, ${expires})
    `;

    await sendVerificationEmail(email, code);

    res.json({ message: "Verification code sent" });
  } catch (err) {
    console.error("register error:", err);
    res.status(500).json({ error: "Registration failed. Please try again." });
  }
}

export async function verifyCode(req, res) {
  try {
    const { email, code, password, inviteCode, displayName } = req.body;
    console.log("verifyCode body:", req.body);

    const record = await sql`
      SELECT *
      FROM verification_codes
      WHERE email = ${email}
      AND code = ${code}
      AND expires_at > NOW()
    `;
    if (!record.length) {
      return res.status(400).json({ error: "Invalid or expired code" });
    }

    const apartment = await sql`
      SELECT id FROM apartments WHERE invite_code = ${inviteCode}
    `;
    if (!apartment.length) {
      return res.status(400).json({ error: "Invalid apartment code" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await sql`
      INSERT INTO users (email, password, verified, apartment_id, display_name)
      VALUES (${email}, ${hashedPassword}, true, ${apartment[0].id}, ${displayName || null})
    `;

    await sql`DELETE FROM verification_codes WHERE email = ${email}`;

    res.json({ message: "User registered successfully" });
  } catch (err) {
    console.error("verifyCode error:", err);
    res.status(500).json({ error: "Verification failed. Please try again." });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body;

    const users = await sql`
      SELECT u.id, u.password, u.role, a.name, a.units, a.floors
      FROM users u
      LEFT JOIN apartments a ON u.apartment_id = a.id
      WHERE u.email = ${email}
    `;
    if (!users.length) {
      return res.status(400).json({ error: "User not found" });
    }

    const user = users[0];
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(400).json({ error: "Invalid password" });
    }

    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      token,
      role: user.role,
      apartment: {
        name: user.name,
        units: user.units,
        floors: user.floors,
      },
    });
  } catch (err) {
    console.error("login error:", err);
    res.status(500).json({ error: "Login failed. Please try again." });
  }
}

export async function logout(_req, res) {
  res.json({ message: "Logged out successfully" });
}

export async function getMe(req, res) {
  try {
    const users = await sql`
      SELECT id, email, display_name, apartment_number, residents_count, interests
      FROM users WHERE id = ${req.user.userId}
    `;
    if (!users.length) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json(users[0]);
  } catch (err) {
    console.error("getMe error:", err);
    res.status(500).json({ error: "Failed to fetch profile." });
  }
}

export async function updateProfile(req, res) {
  try {
    const { display_name, apartment_number, residents_count, interests } = req.body;

    const users = await sql`
      UPDATE users
      SET
        display_name     = ${display_name     ?? null},
        apartment_number = ${apartment_number ?? null},
        residents_count  = ${residents_count  ?? null},
        interests        = ${interests        ?? null}
      WHERE id = ${req.user.userId}
      RETURNING id, email, display_name, apartment_number, residents_count, interests
    `;
    if (!users.length) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json(users[0]);
  } catch (err) {
    console.error("updateProfile error:", err);
    res.status(500).json({ error: "Failed to update profile." });
  }
}

export async function deleteAccount(req, res) {
  try {
    const { userId } = req.user;
    const deleted = await sql`DELETE FROM users WHERE id = ${userId} RETURNING id`;
    if (!deleted.length) {
      return res.status(404).json({ error: "User not found" });
    }
    res.json({ message: "Account deleted successfully" });
  } catch (err) {
    console.error("deleteAccount error:", err);
    res.status(500).json({ error: "Failed to delete account." });
  }
}

export async function getUserProfile(req, res) {
  try {
    const { userId } = req.params;

    const users = await sql`
      SELECT id, email, display_name, apartment_number, residents_count, interests
      FROM users WHERE id = ${userId}
    `;
    if (!users.length) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json(users[0]);
  } catch (err) {
    console.error("getUserProfile error:", err);
    res.status(500).json({ error: "Failed to fetch user profile." });
  }
}

export async function forgotPassword(req, res) {
  try {
    const { email } = req.body;

    const users = await sql`SELECT id FROM users WHERE email = ${email}`;
    if (!users.length) {
      return res.status(404).json({ error: "No account found with that email" });
    }

    const code = generateCode();
    const expires = new Date(Date.now() + 10 * 60 * 1000);

    await sql`DELETE FROM verification_codes WHERE email = ${email}`;
    await sql`
      INSERT INTO verification_codes (email, code, expires_at)
      VALUES (${email}, ${code}, ${expires})
    `;

    await sendPasswordResetEmail(email, code);

    res.json({ message: "Password reset code sent to your email" });
  } catch (err) {
    console.error("forgotPassword error:", err);
    res.status(500).json({ error: "Failed to send reset email. Please try again." });
  }
}

export async function resetPassword(req, res) {
  try {
    const { email, code, newPassword } = req.body;

    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }

    const record = await sql`
      SELECT * FROM verification_codes
      WHERE email = ${email} AND code = ${code} AND expires_at > NOW()
    `;
    if (!record.length) {
      return res.status(400).json({ error: "Invalid or expired code" });
    }

    const users = await sql`SELECT password FROM users WHERE email = ${email}`;
    if (!users.length) {
      return res.status(404).json({ error: "User not found" });
    }

    const isSamePassword = await bcrypt.compare(newPassword, users[0].password);
    if (isSamePassword) {
      return res.status(400).json({ error: "New password cannot be the same as your old password" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await sql`UPDATE users SET password = ${hashedPassword} WHERE email = ${email}`;
    await sql`DELETE FROM verification_codes WHERE email = ${email}`;

    res.json({ message: "Password updated successfully" });
  } catch (err) {
    console.error("resetPassword error:", err);
    res.status(500).json({ error: "Failed to reset password. Please try again." });
  }
}
