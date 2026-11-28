import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  createOrder,
  verifyOrderPayment,
  getMyOrders,
  getOrderById,
} from "../controllers/order.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25, // max 25 checkout/verify attempts per IP per 15 min
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many payment attempts. Try again later." },
});

router.use(verifyJWT);

router.post("/", paymentLimiter, createOrder);
router.get("/my-orders", getMyOrders);
router.get("/:orderId", getOrderById);
router.post("/:orderId/verify-payment", paymentLimiter, verifyOrderPayment);

export default router;