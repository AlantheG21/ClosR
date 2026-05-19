import express from "express";
import {
  register,
  verifyCode,
  login,
  logout,
  getMe,
  updateProfile,
  deleteAccount,
  getUserProfile,
  forgotPassword,
  resetPassword
} from "../controllers/authController.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

router.post("/register", register);
router.post("/verify", verifyCode);
router.post("/login", login);
router.post("/logout", logout);
router.get("/me", authenticateToken, getMe);
router.delete("/me", authenticateToken, deleteAccount);
router.patch("/profile", authenticateToken, updateProfile);
router.get("/users/:userId", authenticateToken, getUserProfile);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

export default router;