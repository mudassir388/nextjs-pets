
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import axios from "axios";

const CreatePage = () => {
  const router = useRouter();

  const [isFormLocked, setIsFormLocked] = useState(false);
  const [initialSignature, setInitialSignature] = useState();
  const [timestamp, setTimestamp] = useState();
  const [public_id, setPublic_id] = useState();
  const [version, setVersion] = useState();
  const [signature, setSignature] = useState();
  const [previewSrc, setPreviewSrc] = useState("/images/fallback.jpg");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    async function go() {
      try {
        const infoPromise = await fetch("/admin/get-signature");
        const infoData = await infoPromise.json();

        if (!infoPromise.ok) {
          throw new Error("Could not prepare image upload.");
        }

        setInitialSignature(infoData.signature);
        setTimestamp(infoData.timestamp);
      } catch (error) {
        console.error("Upload signature error:", error);
        setErrorMessage("Could not prepare image upload.");
      }
    }

    go();
  }, []);

  async function handleFileChange(e) {
    const file = e.target.files[0];

    if (!file) return;

    setErrorMessage("");
    setIsFormLocked(true);

    try {
      const data = new FormData();

      data.append("file", file);
      data.append("api_key", process.env.NEXT_PUBLIC_CLOUDINARYKEY);
      data.append("signature", initialSignature);
      data.append("timestamp", timestamp);

      const cloudinaryResponse = await axios.post(
        `https://api.cloudinary.com/v1_1/${process.env.NEXT_PUBLIC_CLOUDNAME}/auto/upload`,
        data,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
          onUploadProgress: function (e) {
            console.log(e.loaded / e.total);
          },
        }
      );

      setPublic_id(cloudinaryResponse.data.public_id);
      setVersion(cloudinaryResponse.data.version);
      setSignature(cloudinaryResponse.data.signature);

      setPreviewSrc(
        `https://res.cloudinary.com/${process.env.NEXT_PUBLIC_CLOUDNAME}/image/upload/w_190,h_190,c_fill/${cloudinaryResponse.data.public_id}.jpg`
      );
    } catch (error) {
      console.error("Image upload error:", error);
      setErrorMessage("Image upload failed. Please try again.");
      e.target.value = "";
    } finally {
      setIsFormLocked(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (isFormLocked) return;

    setErrorMessage("");
    setIsFormLocked(true);

    try {
      const form = event.currentTarget;

      const data = {
        name: form.elements.name.value.trim(),
        species: form.elements.species.value,
        description: form.elements.description.value.trim(),
        birthYear: form.elements.birthYear.value.trim(),
      };

      if (public_id) {
        data.public_id = public_id;
        data.version = version;
        data.signature = signature;
      }

      const response = await fetch("/admin/store-pet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not add pet.");
      }

      router.replace("/admin");
      router.refresh();
    } catch (error) {
      console.error("Create pet error:", error);
      setErrorMessage(error.message || "Could not add pet.");
      setIsFormLocked(false);
    }
  }

  return (
    <>
      <div className="page-section">
        <div className="page-section-inner">
          <Link href="/admin" className="small-link">
            &laquo; Back to admin dashboard
          </Link>

          <h1 className="page-section-title mb-big">
            Add New Pet
          </h1>

          <form
            onSubmit={handleSubmit}
            id="manage-pet-form"
          >
            {errorMessage && (
              <p className="flash-message" role="alert">
                {errorMessage}
              </p>
            )}

            <input
              className="form-field"
              type="text"
              name="name"
              autoComplete="off"
              placeholder="Pet name"
              required
              maxLength={80}
            />

            <input
              className="form-field"
              type="number"
              name="birthYear"
              placeholder="Year born (e.g. 2019)"
              min="1000"
              max={new Date().getFullYear()}
              step="1"
              required
            />

            <select
              className="form-field"
              name="species"
              defaultValue="dog"
              required
            >
              <option value="dog">Dog</option>
              <option value="cat">Cat</option>
            </select>

            <textarea
              className="form-field"
              name="description"
              placeholder="Description..."
              required
              maxLength={2000}
            />

            <input
              className="form-field"
              id="file-field"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              disabled={isFormLocked}
            />

            <div className="photo-preview">
              <img src={previewSrc} alt="Pet image preview" />
            </div>

            <input id="public_id" type="hidden" name="public_id" />
            <input id="version" type="hidden" name="version" />
            <input id="signature" type="hidden" name="signature" />

            <button
              type="submit"
              style={{ opacity: isFormLocked ? ".5" : "1" }}
              id="submit-btn"
              className="our-btn"
              disabled={isFormLocked}
            >
              {isFormLocked ? "Please wait..." : "Add New Pet"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
};

export default CreatePage;
