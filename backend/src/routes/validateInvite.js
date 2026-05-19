import express from "express";
import { validateInviteCode } from "../controllers/validateInvite.js";

const router = express.Router();

router.post("/", validateInviteCode);

export default router;
