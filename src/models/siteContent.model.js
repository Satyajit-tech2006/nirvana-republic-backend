import mongoose, { Schema } from "mongoose";

const nonNegotiableSchema = new Schema(
  {
    title: { type: String, default: "" },
    description: { type: String, default: "" },
  },
  { _id: false }
);

const siteContentSchema = new Schema(
  {
    about: {
      heroHeading: {
        type: String,
        default: "Wellness, returned to its unhurried origin.",
      },
      heroSubheading: {
        type: String,
        default:
          "At Nirvana Republic, we believe wellness should be simple, accessible, and part of everyday life. As a one stop destination for health and wellness, we offer a thoughtfully curated range of products that support your journey towards a healthier lifestyle.",
      },
      storyTitle: {
        type: String,
        default: "Reclaiming the purity of everyday nourishment.",
      },
      storyParagraph1: {
        type: String,
        default:
          "Modern wellness has become needlessly complicated—dominated by artificial isolates, synthetic multivitamins, and mass-market crops blended across continents to mask sub-par yields.",
      },
      storyParagraph2: {
        type: String,
        default:
          "Nirvana Republic was founded on a singular conviction: human vitality thrives when whole botanical foods retain the vitality with which they grow. By forging direct, multi-year contracts with regenerative growers across India, we bridge the gap between conscientious farms and your morning table.",
      },
      storyParagraph3: {
        type: String,
        default:
          "We do not alter the crop. We do not spray for shelf-life extensions. We simple-pack single batches with complete lab traceability so you know exactly what touches your body.",
      },
      storyImageUrl: {
        type: String,
        default: "", // Empty string instructs frontend to use bundled fallback asset
      },
      nonNegotiables: {
        type: [nonNegotiableSchema],
        default: () => [
          {
            title: "Radical Single-Origin Traceability",
            description: "Every harvest batch links directly back to named Indian agricultural clusters.",
          },
          {
            title: "The Strict 42°C Thermal Ceiling",
            description: "Gentle dehydration below 42°C preserves live botanical enzymes and cellular colour.",
          },
          {
            title: "Zero Dilution or Additives",
            description: "No anti-caking agents, synthetic binders, or fillers.",
          },
          {
            title: "Third-Party Purity Assays",
            description: "Every single lot undergoes verifiable screening for heavy metals and pesticides.",
          },
        ],
      },
    },
    contact: {
      facilityName: {
        type: String,
        default: "ISBABC MANUFACTURING",
      },
      addressLine1: {
        type: String,
        default: "Baloda Bazar - Bhatapara Highway",
      },
      addressLine2: {
        type: String,
        default: "Chhattisgarh - 493332, India",
      },
      phone: {
        type: String,
        default: "+91 97708 30055",
      },
      phoneHours: {
        type: String,
        default: "Mon-Sat, 9:00 AM - 6:00 PM IST",
      },
      email: {
        type: String,
        default: "republicnirvana@gmail.com",
      },
      emailSubtext: {
        type: String,
        default: "Orders, inquiries & lab assay verification",
      },
      mapCoordinates: {
        type: String,
        default: "21.6548° N, 81.9492° E",
      },
    },
  },
  { timestamps: true }
);

export const SiteContent = mongoose.model("SiteContent", siteContentSchema);