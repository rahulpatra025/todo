import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Mock routes for "Auth" as requested by user template
  // In a real app with Firebase Auth, these might be minimal or used for session validation
  app.post("/api/auth/google", (req, res) => {
    // In this app, Firebase Auth handles Google Login on the client.
    // This endpoint could be used to verify the ID token if needed.
    res.json({ message: "Auth placeholder" });
  });

  app.get("/api/auth/me", (req, res) => {
    res.json({ user: null }); // Client handles auth state via Firebase
  });

  // Task API placeholder (though we'll use Firestore directly for performance)
  app.get("/api/tasks", (req, res) => {
    res.json([]);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
