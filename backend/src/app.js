import express    from "express";
import cors       from "cors";
import authRoutes from "./routes/authRoutes.js";
import postRoutes from "./routes/posts.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/auth",    authRoutes);
app.use("/posts",       postRoutes);


import validateInviteRoutes from "./routes/validateInvite.js";
app.use("/api/validate-invite", validateInviteRoutes);

export default app;
