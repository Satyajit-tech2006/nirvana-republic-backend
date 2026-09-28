import { Router } from "express";
import { getSiteContent, updateSiteContent } from "../controllers/siteContent.controller.js";
import { verifyJWT, verifyAdmin } from "../middlewares/auth.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";

const router = Router();

router.route("/")
  .get(getSiteContent)
  .patch(
    verifyJWT,
    verifyAdmin,
    upload.single("storyImage"),
    updateSiteContent
  );

export default router;