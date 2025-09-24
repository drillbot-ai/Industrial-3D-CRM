import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { readJson, writeJson } from "../src/util/db.js";

export default function companyRouter(app) {
  const DATA_DIR = app.get("DATA_DIR");
  const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");
  const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
  
  const router = Router();

  // Configuración de multer para subir logos
  const logoStorage = multer.diskStorage({
    destination: (req, file, cb) => {
      const logoPath = path.join(UPLOADS_DIR, "logos");
      if (!fs.existsSync(logoPath)) {
        fs.mkdirSync(logoPath, { recursive: true });
      }
      cb(null, logoPath);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `company-logo-${Date.now()}${ext}`);
    }
  });

  const uploadLogo = multer({
    storage: logoStorage,
    limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
    fileFilter: (req, file, cb) => {
      const allowedTypes = /jpeg|jpg|png|gif|svg/i;
      const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
      const mimetype = allowedTypes.test(file.mimetype);
      
      if (mimetype && extname) {
        return cb(null, true);
      } else {
        cb(new Error('Only image files are allowed (jpeg, jpg, png, gif, svg)'));
      }
    }
  });

  // GET - Obtener información de la empresa
  router.get("/", async (req, res) => {
    try {
      const settings = await readJson(SETTINGS_FILE, {});
      
      const companyData = {
        name: settings.company || settings.brand || "",
        slogan: settings.slogan || "",
        logo: settings.logoUrl || "",
        industry: settings.industry || "",
        size: settings.companySize || "",
        email: settings.email || "",
        phone: settings.phone || "",
        website: settings.website || "",
        address: settings.addressLine1 || "",
        addressLine2: settings.addressLine2 || "",
        city: settings.city || "",
        state: settings.state || "",
        zipCode: settings.zip || "",
        country: settings.country || "",
        description: settings.description || ""
      };

      res.json(companyData);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // PUT - Actualizar información de la empresa
  router.put("/", async (req, res) => {
    try {
      const settings = await readJson(SETTINGS_FILE, {});
      
      const {
        name, slogan, logo, industry, size, email, phone, website,
        address, addressLine2, city, state, zipCode, country, description
      } = req.body;

      // Actualizar los campos en settings
      const updatedSettings = {
        ...settings,
        company: name || settings.company || "",
        brand: name || settings.brand || "", // Mantener compatibilidad
        slogan: slogan || "",
        logoUrl: logo || settings.logoUrl || "",
        industry: industry || "",
        companySize: size || "",
        email: email || "",
        phone: phone || "",
        website: website || "",
        addressLine1: address || "",
        addressLine2: addressLine2 || "",
        city: city || "",
        state: state || "",
        zip: zipCode || "",
        country: country || "",
        description: description || ""
      };

      await writeJson(SETTINGS_FILE, updatedSettings);
      
      const responseData = {
        name: updatedSettings.company,
        slogan: updatedSettings.slogan,
        logo: updatedSettings.logoUrl,
        industry: updatedSettings.industry,
        size: updatedSettings.companySize,
        email: updatedSettings.email,
        phone: updatedSettings.phone,
        website: updatedSettings.website,
        address: updatedSettings.addressLine1,
        addressLine2: updatedSettings.addressLine2,
        city: updatedSettings.city,
        state: updatedSettings.state,
        zipCode: updatedSettings.zip,
        country: updatedSettings.country,
        description: updatedSettings.description
      };

      res.json(responseData);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST - Subir logo de la empresa
  router.post('/upload-logo', uploadLogo.single('logo'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      const logoUrl = `/uploads/logos/${req.file.filename}`;
      
      // Update settings with new logo
      const settings = await readJson(SETTINGS_FILE, {});
      const updatedSettings = {
        ...settings,
        logoUrl: logoUrl
      };

      await writeJson(SETTINGS_FILE, updatedSettings);

      res.json({
        success: true,
        logoUrl: logoUrl,
        message: 'Logo uploaded successfully'
      });
    } catch (error) {
      console.error('Error uploading logo:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // DELETE - Eliminar logo de la empresa
  router.delete('/logo', async (req, res) => {
    try {
      const settings = await readJson(SETTINGS_FILE, {});
      
      // Eliminar archivo físico si existe
      if (settings.logoUrl && settings.logoUrl.startsWith('/uploads/')) {
        const logoPath = path.join(DATA_DIR, settings.logoUrl.replace('/uploads/', 'uploads/'));
        if (fs.existsSync(logoPath)) {
          fs.unlinkSync(logoPath);
        }
      }

      // Actualizar settings
      const updatedSettings = {
        ...settings,
        logoUrl: ""
      };

      await writeJson(SETTINGS_FILE, updatedSettings);

      res.json({
        success: true,
        message: 'Logo removed successfully'
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}