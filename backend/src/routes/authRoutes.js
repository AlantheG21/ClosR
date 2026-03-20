import express from "express";
import {
  register,
  verifyCode,
  login,
  logout,
  getMe
} from "../controllers/authController.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

router.post("/register", register);
router.post("/verify", verifyCode);
router.post("/login", login);
router.post("/logout", logout);
router.get("/me", authenticateToken, getMe);

export default router;