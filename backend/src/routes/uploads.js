import { Router } from "express";
import multer from "multer";
import path from "path";
import fse from "fs-extra";

export default function uploadsRouter(app) {
  const router = Router();
  const UPLOADS_DIR = app.get("UPLOADS_DIR");

  const storage = multer.diskStorage({
    destination: async (req, _file, cb) => {
      const sub = req.path.includes("/resale") ? "resale" : "images";
      const dir = path.join(UPLOADS_DIR, sub);
      await fse.ensureDir(dir);
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "");
      const name = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
      cb(null, name);
    },
  });

  const upload = multer({ storage });

  router.post("/resale", upload.single("file"), (req, res) => {
    res.json({ url: `/uploads/resale/${req.file.filename}`, filename: req.file.originalname, size: req.file.size });
  });

  router.post("/image", upload.single("file"), (req, res) => {
    res.json({ url: `/uploads/images/${req.file.filename}`, filename: req.file.originalname, size: req.file.size });
  });

  return router;
}
