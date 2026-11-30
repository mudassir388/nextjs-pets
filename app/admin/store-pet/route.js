import clientPromise from "../../../lib/mongodb";
import { NextResponse } from "next/server";

const cloudinary = require("cloudinary").v2;
const sanitizeHtml = require("sanitize-html");

const cloudinaryConfig = cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDNAME,
  api_key: process.env.PUBLIC_CLOUDINARYKEY,
  api_secret: process.env.CLOUDINARYSECRET,
  secure: true,
});

const sanitizeOptions = {
  allowedTags: [],
  allowedAttributes: {},
};

function errorResponse(message, status = 400) {
  return NextResponse.json({ message }, { status });
}

export async function POST(request) {
  try {
    const incoming = await request.json();

    // Validate the pet name.
    if (
      typeof incoming.name !== "string" ||
      !sanitizeHtml(incoming.name.trim(), sanitizeOptions).trim()
    ) {
      return errorResponse("Please enter the pet's name.");
    }

    // Validate the description.
    if (
      typeof incoming.description !== "string" ||
      !sanitizeHtml(incoming.description.trim(), sanitizeOptions).trim()
    ) {
      return errorResponse("Please enter a pet description.");
    }

    // Validate the birth year.
    const birthYearText = String(incoming.birthYear ?? "").trim();

    if (!/^\d{4}$/.test(birthYearText)) {
      return errorResponse("Please enter a valid birth year.");
    }

    const birthYear = Number(birthYearText);

    if (birthYear < 1000 || birthYear > new Date().getFullYear()) {
      return errorResponse("Please enter a valid birth year.");
    }

    // Validate the species.
    if (incoming.species !== "cat" && incoming.species !== "dog") {
      return errorResponse("Please select a valid pet species.");
    }

    const ourObject = {
      name: sanitizeHtml(incoming.name.trim(), sanitizeOptions).trim(),
      birthYear,
      species: incoming.species,
      description: sanitizeHtml(
        incoming.description.trim(),
        sanitizeOptions,
      ).trim(),
    };

    // A photo is optional, but if supplied, its signature must be valid.
    if (incoming.public_id) {
      if (
        typeof incoming.public_id !== "string" ||
        typeof incoming.version !== "number" ||
        typeof incoming.signature !== "string"
      ) {
        return errorResponse("Invalid pet image information.");
      }

      const expectedSignature = cloudinary.utils.api_sign_request(
        {
          public_id: incoming.public_id,
          version: incoming.version,
        },
        cloudinaryConfig.api_secret,
      );

      if (expectedSignature !== incoming.signature) {
        return errorResponse("Pet image verification failed.");
      }

      ourObject.photo = incoming.public_id;
    }

    // Save only after every validation has passed.
    const client = await clientPromise;

    await client.db().collection("pets").insertOne(ourObject);

    return NextResponse.json({
      message: "Pet added successfully.",
    });
  } catch (error) {
    console.error("Create pet error:", error);

    return NextResponse.json(
      { message: "Could not add pet. Please try again." },
      { status: 500 },
    );
  }
}
