import express          from "express";
import cors             from "cors";
import authRoutes       from "./routes/authRoutes.js";
import communityRoutes  from "./routes/communities.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/auth",    authRoutes);
app.use("/communities", communityRoutes);

export default app;