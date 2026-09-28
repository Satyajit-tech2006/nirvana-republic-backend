import { SiteContent } from "../models/siteContent.model.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadBufferToCloudinary } from "../utils/cloudinary.js";

// Helper: Safely parse JSON strings passed through multipart/form-data
const safeJsonParse = (value, fallback) => {
  if (!value) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

// @desc    Get site content (About Us & Contact details)
// @route   GET /api/v1/content
// @access  Public
export const getSiteContent = asyncHandler(async (req, res) => {
  let content = await SiteContent.findOne();

  // If not seeded, initialize with schema defaults
  if (!content) {
    content = await SiteContent.create({});
  }

  return res
    .status(200)
    .json(new ApiResponse(200, content, "Site content fetched successfully"));
});

// @desc    Update site content (Text fields & optional story image upload)
// @route   PATCH /api/v1/content
// @access  Private/Admin
export const updateSiteContent = asyncHandler(async (req, res) => {
  let content = await SiteContent.findOne();
  if (!content) {
    content = new SiteContent({});
  }

  // Support both nested req.body.about (JSON) and parsed FormData string
  const incomingAbout = safeJsonParse(req.body.about, req.body.about || {});
  const incomingContact = safeJsonParse(req.body.contact, req.body.contact || {});

  // 1. Handle story image upload to Cloudinary
  if (req.file) {
    const uploadResult = await uploadBufferToCloudinary(
      req.file.buffer,
      "nirvana_republic/site_assets"
    );
    if (uploadResult?.secure_url) {
      content.about.storyImageUrl = uploadResult.secure_url;
    }
  }

  // 2. Update About section fields
  if (incomingAbout) {
    if (incomingAbout.heroHeading !== undefined) {
      content.about.heroHeading = String(incomingAbout.heroHeading).trim();
    }
    if (incomingAbout.heroSubheading !== undefined) {
      content.about.heroSubheading = String(incomingAbout.heroSubheading).trim();
    }
    if (incomingAbout.storyTitle !== undefined) {
      content.about.storyTitle = String(incomingAbout.storyTitle).trim();
    }
    if (incomingAbout.storyParagraph1 !== undefined) {
      content.about.storyParagraph1 = String(incomingAbout.storyParagraph1).trim();
    }
    if (incomingAbout.storyParagraph2 !== undefined) {
      content.about.storyParagraph2 = String(incomingAbout.storyParagraph2).trim();
    }
    if (incomingAbout.storyParagraph3 !== undefined) {
      content.about.storyParagraph3 = String(incomingAbout.storyParagraph3).trim();
    }
    if (incomingAbout.storyImageUrl !== undefined && !req.file) {
      content.about.storyImageUrl = String(incomingAbout.storyImageUrl).trim();
    }
    if (incomingAbout.nonNegotiables !== undefined) {
      const parsedPillars = safeJsonParse(incomingAbout.nonNegotiables, incomingAbout.nonNegotiables);
      if (Array.isArray(parsedPillars)) {
        content.about.nonNegotiables = parsedPillars;
      }
    }
  }

  // 3. Update Contact section fields
  if (incomingContact) {
    if (incomingContact.facilityName !== undefined) {
      content.contact.facilityName = String(incomingContact.facilityName).trim();
    }
    if (incomingContact.addressLine1 !== undefined) {
      content.contact.addressLine1 = String(incomingContact.addressLine1).trim();
    }
    if (incomingContact.addressLine2 !== undefined) {
      content.contact.addressLine2 = String(incomingContact.addressLine2).trim();
    }
    if (incomingContact.phone !== undefined) {
      content.contact.phone = String(incomingContact.phone).trim();
    }
    if (incomingContact.phoneHours !== undefined) {
      content.contact.phoneHours = String(incomingContact.phoneHours).trim();
    }
    if (incomingContact.email !== undefined) {
      content.contact.email = String(incomingContact.email).trim();
    }
    if (incomingContact.emailSubtext !== undefined) {
      content.contact.emailSubtext = String(incomingContact.emailSubtext).trim();
    }
    if (incomingContact.mapCoordinates !== undefined) {
      content.contact.mapCoordinates = String(incomingContact.mapCoordinates).trim();
    }
  }

  await content.save();

  return res
    .status(200)
    .json(new ApiResponse(200, content, "Site content updated successfully"));
});