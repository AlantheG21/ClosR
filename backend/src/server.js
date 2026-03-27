import app from "./app.js";
import { startExpirySubscriber } from "./services/redisExpirySubscriber.js";
import { deleteAllExpiredPosts } from "./services/postService.js";

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

startExpirySubscriber().catch((err) =>
  console.error('Failed to start Redis expiry subscriber:', err)
);

deleteAllExpiredPosts();