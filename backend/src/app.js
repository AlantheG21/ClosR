import express          from "express";
import cors             from "cors";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import authRoutes       from "./routes/authRoutes.js";
import communityRoutes  from "./routes/communities.js";
import postRoutes       from "./routes/posts.js";



const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

const app = express();

app.use(cors());
app.use(express.json());

// Serve uploaded images as static files (TC-05.2: image_url resolves to real file)
app.use("/uploads", express.static(join(__dirname, "..", "uploads")));

app.use("/api/auth",    authRoutes);
app.use("/communities", communityRoutes);
app.use("/posts",       postRoutes);


import validateInviteRoutes from "./routes/validateInvite.js";
app.use("/api/validate-invite", validateInviteRoutes);

export default app;
