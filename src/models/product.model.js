import mongoose, { Schema } from "mongoose";

const nutritionalFactSchema = new Schema(
  {
    servingSize: {
      type: String,
      default: "100g",
    },
    energyKcal: {
      type: Number,
      required: true,
    },
    protein: {
      type: Number, // in grams
      required: true,
    },
    carbohydrates: {
      type: Number, // in grams
      required: true,
    },
    dietaryFiber: {
      type: Number, // in grams
      required: true,
    },
    fat: {
      type: Number, // in grams
      default: 0,
    },
  },
  { _id: false }
);

const productSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      index: true,
    },
    slug: {
      type: String,
      required: [true, "Product slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    tagline: {
      type: String,
      required: [true, "Product tagline is required"],
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Product description is required"],
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: {
        values: [
          "bath-aroma",
          "ancient-wellness",
          "diabetic-essentials",
          "dietary-wellness",
        ],
        message: "{VALUE} is not a supported category",
      },
      index: true,
    },
    price: {
      type: Number,
      required: [true, "Product price is required"],
      min: [0, "Price cannot be negative"],
    },
    compareAtPrice: {
      type: Number,
      default: null,
    },
    weightGrams: {
      type: Number,
      required: [true, "Package weight in grams is required"],
    },
    stockQuantity: {
      type: Number,
      required: [true, "Stock quantity is required"],
      default: 100,
      min: [0, "Stock cannot be negative"],
    },
    sku: {
      type: String,
      sparse: true,
      trim: true,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },

    // Key Nutritional Merits / Benefits
    benefits: [
      {
        type: String,
        trim: true,
      },
    ],
    nutritionalFacts: nutritionalFactSchema,

    // Media & Visual Assets
    images: {
      type: [String], // Array of Cloudinary image URLs
      validate: [
        (arr) => arr.length > 0,
        "Product must have at least one image",
      ],
    },
    thumbnail: {
      type: String,
      default: "",
    },
    labReportUrl: {
      type: String, // Cloudinary PDF URL
      default: "",
    },

    // Merchandising & Ratings
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isBestSeller: {
      type: Boolean,
      default: false,
      index: true,
    },
    averageRating: {
      type: Number,
      default: 5.0,
      min: [1, "Rating must be at least 1"],
      max: [5, "Rating cannot exceed 5"],
    },
    totalReviews: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Auto-populate thumbnail from images array if not set; auto-generate SKU if omitted
productSchema.pre("save", function (next) {
  if (!this.thumbnail && this.images && this.images.length > 0) {
    this.thumbnail = this.images[0];
  }
  if (!this.sku && this.slug && this.weightGrams) {
    this.sku = `NR-${this.slug.toUpperCase()}-${this.weightGrams}G`;
  }
  next();
});

export const Product = mongoose.model("Product", productSchema);