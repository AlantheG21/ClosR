import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import sql from "../config/db.js";
import generateCode from "../utils/generateCode.js";
import { sendVerificationEmail } from "../services/emailService.js";

export async function register(req, res) {
  const { email, password } = req.body;

  const hashedPassword = await bcrypt.hash(password, 10);

  const code = generateCode();

  const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 min

  await sql`
    INSERT INTO verification_codes (email, code, expires_at)
    VALUES (${email}, ${code}, ${expires})
  `;

  await sendVerificationEmail(email, code);

  res.json({ message: "Verification code sent to email" });
}

export async function verifyCode(req, res) {
  const { email, code, password } = req.body;

  const record = await sql`
    SELECT * FROM verification_codes
    WHERE email = ${email} AND code = ${code}
  `;

  if (!record.length) {
    return res.status(400).json({ error: "Invalid code" });
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await sql`
    INSERT INTO users (email, password, verified)
    VALUES (${email}, ${hashedPassword}, true)
  `;

  res.json({ message: "User registered successfully" });
}

export async function login(req, res) {
  const { email, password } = req.body;

  const users = await sql`
    SELECT * FROM users WHERE email=${email}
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

  res.json({ token });
}

export function logout(req, res) {
  res.json({ message: "Logged out" });
}