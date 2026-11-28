import crypto from "crypto";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import { Order } from "../models/order.model.js";
import { Product } from "../models/product.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const getRazorpayInstance = () => {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;

  if (!key_id || !key_secret) {
    throw new ApiError(500, "Payment gateway credentials are not configured");
  }

  return new Razorpay({ key_id, key_secret });
};

/**
 * POST /api/v1/orders
 * Zero-trust order creation: calculates all prices from DB and creates a Razorpay Order.
 */
export const createOrder = asyncHandler(async (req, res) => {
  const { items, shippingAddress } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, "Cart cannot be empty");
  }

  if (items.length > 25) {
    throw new ApiError(400, "Maximum 25 distinct items allowed per order");
  }

  // Validate shipping address strictly
  if (
    !shippingAddress ||
    typeof shippingAddress.name !== "string" ||
    !shippingAddress.name.trim() ||
    typeof shippingAddress.phone !== "string" ||
    !/^[6-9]\d{9}$/.test(shippingAddress.phone.replace(/\D/g, "").slice(-10)) ||
    typeof shippingAddress.street !== "string" ||
    !shippingAddress.street.trim() ||
    typeof shippingAddress.city !== "string" ||
    !shippingAddress.city.trim() ||
    typeof shippingAddress.state !== "string" ||
    !shippingAddress.state.trim() ||
    typeof shippingAddress.postalCode !== "string" ||
    !/^\d{6}$/.test(shippingAddress.postalCode.trim())
  ) {
    throw new ApiError(
      400,
      "Please provide a valid Indian shipping address, 10-digit phone number, and 6-digit PIN code"
    );
  }

  // Merge duplicate productIds and validate quantities (prevents stock bypass via duplicate array entries)
  const qtyMap = new Map();
  for (const rawItem of items) {
    const pid = String(rawItem?.productId || rawItem?.id || "").trim();
    const qty = Number(rawItem?.quantity ?? rawItem?.qty);

    if (!mongoose.Types.ObjectId.isValid(pid)) {
      throw new ApiError(400, "Invalid product identifier in cart");
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
      throw new ApiError(400, "Item quantity must be an integer between 1 and 20");
    }

    qtyMap.set(pid, Math.min(20, (qtyMap.get(pid) || 0) + qty));
  }

  const productIds = Array.from(qtyMap.keys());
  const dbProducts = await Product.find({
    _id: { $in: productIds },
    isAvailable: true,
  });

  if (dbProducts.length !== productIds.length) {
    throw new ApiError(400, "One or more products are unavailable or no longer exist");
  }

  let itemsSubtotal = 0;
  const orderItems = [];

  for (const product of dbProducts) {
    const pid = product._id.toString();
    const requestedQty = qtyMap.get(pid);

    if (product.stockQuantity < requestedQty) {
      throw new ApiError(
        400,
        `Insufficient stock for ${product.name}. Only ${product.stockQuantity} left.`
      );
    }

    const unitPrice = Number(product.price);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new ApiError(500, `Invalid price configuration for ${product.name}`);
    }

    const lineTotal = Math.round(unitPrice * requestedQty * 100) / 100;
    itemsSubtotal += lineTotal;

    orderItems.push({
      product: product._id,
      name: product.name,
      slug: product.slug,
      image: product.thumbnail || product.images?.[0] || "",
      price: unitPrice,
      weightGrams: product.weightGrams || 250,
      quantity: requestedQty,
      lineTotal,
    });
  }

  itemsSubtotal = Math.round(itemsSubtotal * 100) / 100;
  const shippingFee = itemsSubtotal >= 799 ? 0 : 59;
  const totalAmount = Math.round((itemsSubtotal + shippingFee) * 100) / 100;
  const amountInPaise = Math.round(totalAmount * 100);

  if (amountInPaise < 100) {
    throw new ApiError(400, "Minimum order total must be at least ₹1");
  }

  // Create pending order in MongoDB first to generate orderNumber
  const newOrder = new Order({
    user: req.user._id,
    items: orderItems,
    shippingAddress: {
      name: shippingAddress.name.trim(),
      phone: shippingAddress.phone.replace(/\D/g, "").slice(-10),
      street: shippingAddress.street.trim(),
      locality: shippingAddress.locality?.trim() || "",
      city: shippingAddress.city.trim(),
      state: shippingAddress.state.trim(),
      postalCode: shippingAddress.postalCode.trim(),
      country: "India",
    },
    itemsSubtotal,
    discountAmount: 0,
    shippingFee,
    taxAmount: 0,
    totalAmount,
    currency: "INR",
    paymentMethod: "razorpay",
    paymentStatus: "pending",
    orderStatus: "pending",
  });

  await newOrder.validate();

  // Create Razorpay order on Razorpay servers
  const razorpay = getRazorpayInstance();
  const rzpOrder = await razorpay.orders.create({
    amount: amountInPaise,
    currency: "INR",
    receipt: newOrder.orderNumber,
    notes: {
      dbOrderId: newOrder._id.toString(),
      userId: req.user._id.toString(),
    },
  });

  newOrder.gatewayOrderId = rzpOrder.id;
  await newOrder.save();

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        order: newOrder,
        razorpay: {
          orderId: rzpOrder.id,
          amount: rzpOrder.amount,
          currency: rzpOrder.currency,
          keyId: process.env.RAZORPAY_KEY_ID,
        },
      },
      "Order initialized for payment"
    )
  );
});

/**
 * POST /api/v1/orders/:orderId/verify-payment
 * Verifies HMAC-SHA256 signature + fetches payment directly from Razorpay API + atomically deducts stock.
 */
export const verifyOrderPayment = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  if (
    typeof razorpay_order_id !== "string" ||
    typeof razorpay_payment_id !== "string" ||
    typeof razorpay_signature !== "string" ||
    !razorpay_order_id ||
    !razorpay_payment_id ||
    !razorpay_signature
  ) {
    throw new ApiError(400, "Missing Razorpay payment verification parameters");
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  // Strict ownership check (prevents IDOR)
  if (order.user.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Unauthorized access to this order");
  }

  // Idempotency guard: if already verified, return safely without double-deducting stock
  if (order.paymentStatus === "paid") {
    return res
      .status(200)
      .json(new ApiResponse(200, order, "Payment already verified"));
  }

  // Ensure razorpay_order_id matches the exact gatewayOrderId issued for this order
  if (order.gatewayOrderId !== razorpay_order_id) {
    throw new ApiError(400, "Order ID mismatch during payment verification");
  }

  // 1. Cryptographic HMAC-SHA256 Signature Check (Timing-Safe)
  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  const receivedBuf = Buffer.from(razorpay_signature, "utf8");

  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    order.paymentStatus = "failed";
    await order.save();
    throw new ApiError(400, "Payment signature verification failed");
  }

  // 2. Server-to-Server Razorpay API Fetch (Double Verification)
  const razorpay = getRazorpayInstance();
  const paymentDetails = await razorpay.payments.fetch(razorpay_payment_id);

  if (
    paymentDetails.order_id !== order.gatewayOrderId ||
    paymentDetails.currency !== "INR" ||
    Number(paymentDetails.amount) !== Math.round(order.totalAmount * 100) ||
    !["captured", "authorized"].includes(paymentDetails.status)
  ) {
    order.paymentStatus = "failed";
    await order.save();
    throw new ApiError(400, "Payment amount or capture status could not be verified");
  }

  // 3. Atomic Stock Deduction with Rollback Safety
  const deducted = [];
  for (const item of order.items) {
    const updatedProduct = await Product.findOneAndUpdate(
      {
        _id: item.product,
        stockQuantity: { $gte: item.quantity },
      },
      {
        $inc: { stockQuantity: -item.quantity },
      },
      { new: true }
    );

    if (!updatedProduct) {
      // Roll back earlier deductions in this loop if a subsequent item ran out concurrently
      for (const prev of deducted) {
        await Product.findByIdAndUpdate(prev.product, {
          $inc: { stockQuantity: prev.quantity },
        });
      }
      throw new ApiError(
        409,
        `Stock depleted for ${item.name} while processing payment. Please contact support with Payment ID ${razorpay_payment_id} for an immediate refund.`
      );
    }

    deducted.push({ product: item.product, quantity: item.quantity });

    if (updatedProduct.stockQuantity === 0) {
      updatedProduct.isAvailable = false;
      await updatedProduct.save();
    }
  }

  // 4. Mark Order Paid & Confirmed
  order.paymentStatus = "paid";
  order.orderStatus = "confirmed";
  order.gatewayPaymentId = razorpay_payment_id;
  order.gatewaySignature = razorpay_signature;
  order.placedAt = new Date();
  await order.save();

  return res
    .status(200)
    .json(new ApiResponse(200, order, "Payment verified and order confirmed"));
});

/**
 * GET /api/v1/orders/my-orders
 */
export const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .lean();

  return res
    .status(200)
    .json(new ApiResponse(200, orders, "Orders fetched successfully"));
});

/**
 * GET /api/v1/orders/:orderId
 */
export const getOrderById = asyncHandler(async (req, res) => {
  const { orderId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid order ID");
  }

  const order = await Order.findById(orderId).lean();
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (
    order.user.toString() !== req.user._id.toString() &&
    req.user.role !== "admin"
  ) {
    throw new ApiError(403, "Unauthorized access to order");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, order, "Order details fetched"));
});