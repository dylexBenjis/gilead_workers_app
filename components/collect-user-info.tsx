import { UserSchema, userSchema } from "@/lib/schemas/user_schema";
import React, { useEffect, useState } from "react";
import { z } from "zod";
import { User as User_firebase_type } from 'firebase/auth'
import { Upload } from "lucide-react";
import { uploadUserData } from "@/lib/firebase_client";

// Create a validation schema without email
const formSchema = userSchema.omit({ email: true });
type UserFormData = z.infer<typeof formSchema>;

//type for imageProps
type imageProps={
    file:File;
    imageUrls: string;
    name: string;
  }

export const UserForm = ({ user, onSaved }: { user: User_firebase_type | null; onSaved?: () => void }) => {
  // Form State
  const fullUser: UserSchema = userSchema.strip().parse(user)
  const [formData, setFormData] = useState<UserFormData>({
    firstName: fullUser?.firstName || "",
    lastName: fullUser?.lastName || "",
    phoneNumber: fullUser?.phoneNumber || "",
    photoURL: fullUser?.photoURL || "",
    uid: fullUser?.uid || "",
    role: fullUser?.role || "",
    address: fullUser?.address || "",
    postCode: fullUser?.postCode || "",
    nextShifts: fullUser?.nextShifts || [],
  });

  // Errors state mapped by field path
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Image Upload State
  const [image, setImage] = useState<imageProps>({} as imageProps);
  const [uploading, setUploading] = useState<boolean>() 
  const imageInputRef = React.useRef<HTMLInputElement>(null);

  //function for compressiing image
  async function resizeImage(file: File, maxWidth = 400) {
  // 1. Create bitmap directly from File (hardware accelerated)
  const bitmap = await createImageBitmap(file);
  
  // 2. Calculate scaling ratio
  const scale = maxWidth / bitmap.width;
  const width = maxWidth;
  const height = bitmap.height * scale;

  // 3. Draw to offscreen canvas
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if(ctx) {
    ctx.drawImage(bitmap, 0, 0, width, height);
  }

  // 4. Convert back to Blob / File
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
  return new File([blob], file.name, { type: 'image/jpeg' });
}

// Handle image upload
const prepare_image_for_upload = async(e: React.ChangeEvent<HTMLInputElement>) => {

  if (e.target.files) {
    const newImage = e.target.files[0];
    console.log("Selected image:", newImage)
    await resizeImage(newImage)
    .then(
        (resizedImage) => {
        const imageUrls = URL.createObjectURL(resizedImage);
        const uuid = self.crypto.randomUUID()
        //set image var
        setImage({ file: resizedImage, imageUrls: imageUrls, name: `${uuid}${resizedImage.name}` })
        console.log("compressed image:", resizedImage)}
      ).catch((error) => {
        console.error("Error resizing image:", error);
      });
  } 
    e.target.value = ""; // Clear the input value to allow re-uploading the same file;
}
 


  //handle select image button click
const handleButtonClick = () => {
  if (imageInputRef.current) {
    imageInputRef.current.click()
  }
}

//remove image or video file
const removeImage = () => {
  setImage({} as imageProps);
}

//upload image to cloudinary storage
const uploadImageToCloudinary = async () => {
  // if (!image.file) {
  //   console.error("No image file to upload.");
  // }else{
  //     try{      
  //       const token = await getBlobToken();}
  //     }

      const imageFormData = new FormData();
      imageFormData.append("file", image.file)
      imageFormData.append("upload_preset", "pnbiwcfw");
      for (const [key, value] of imageFormData.entries()) {
        console.log(`FormData entry: ${key}:`, value)
      }
      const res = await fetch(
      'https://api.cloudinary.com/v1_1/dgfgdtgkt/image/upload',
      {
        method: 'POST',
        body: imageFormData,
      }
    );
    const uploadedImages = await res.json() 
    return uploadedImages
  }
  // Handle single string field changes
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  // Dynamic Array Helpers: Next Shifts
  const handleNextShiftChange = (index: number, value: string) => {
    const updated = [...(formData.nextShifts || [])];
    updated[index] = value;
    setFormData((prev) => ({ ...prev, nextShifts: updated }));
  };

  const addNextShift = () => {
    setFormData((prev) => ({ ...prev, nextShifts: [...(prev.nextShifts || []), ""] }));
  };

  const removeNextShift = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      nextShifts: (prev.nextShifts || []).filter((_, i) => i !== index),
    }));
  };

  ///////////////////////////////////////////////////////////////////////////////
  // Form Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrors({});
    var photoURL = fullUser?.photoURL || '';
    if (image.file) {
      await uploadImageToCloudinary().then((uploadedImage) => {
        console.log("Uploaded image:", uploadedImage);
        photoURL = uploadedImage.secure_url; // Assuming the response has a secure_url field
      }).catch((error) => {
        console.error("Error uploading image:", error);
      });
    }
    // Combine form state with fixed email for complete schema validation
    console.log("Form data before validation:", formData);
    const fullData = { ...formData, email: fullUser.email, photoURL: photoURL};
    const result = userSchema.safeParse(fullData);

    if (!result.success) {
      // Map Zod errors to field names
      const newErrors: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        const pathKey = issue.path.join(".");
        newErrors[pathKey] = issue.message;
      });
      setErrors(newErrors);
      setIsSubmitting(false);
      return;
    }

    try {
      if (result.data) {
        if (result.data.uid) {
          await uploadUserData(result.data.uid, result.data);
          onSaved?.();
        }
      }
    } catch (error) {
      console.error("Error submitting form:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl mx-auto p-6 pt-[calc(1.5rem+var(--safe-top))] pb-[calc(1.5rem+var(--safe-bottom))] space-y-6"
    >
      <h2 className="text-xl font-bold text-foreground">User Profile</h2>
      

      {/* First Name & Last Name */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
            First Name *
          </label>
          <input
            type="text"
            name="firstName"
            value={formData.firstName}
            onChange={handleChange}
            placeholder="John"
            className="w-full px-3 py-2 bg-input-background text-foreground border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {errors.firstName && (
            <p className="mt-1 text-xs text-red-500">{errors.firstName}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
            Last Name *
          </label>
          <input
            type="text"
            name="lastName"
            value={formData.lastName}
            onChange={handleChange}
            placeholder="Doe"
            className="w-full px-3 py-2 bg-input-background text-foreground border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {errors.lastName && (
            <p className="mt-1 text-xs text-red-500">{errors.lastName}</p>
          )}
        </div>
      </div>

      {/* Phone Number & Role */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
            Phone Number
          </label>
          <input
            type="tel"
            name="phoneNumber"
            value={formData.phoneNumber || ""}
            onChange={handleChange}
            placeholder="+1 234 567 890"
            className="w-full px-3 py-2 bg-input-background text-foreground border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {errors.phoneNumber && (
            <p className="mt-1 text-xs text-red-500">{errors.phoneNumber}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
            Role
          </label>
          <input
            type="text"
            name="role"
            value={formData.role || ""}
            onChange={handleChange}
            placeholder="Nurse, Manager, etc."
            className="w-full px-3 py-2 bg-input-background text-foreground border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {errors.role && (
            <p className="mt-1 text-xs text-red-500">{errors.role}</p>
          )}
        </div>
      </div>

      {/* Photo URL */}
      {/* <div>
        <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
          Photo URL
        </label>
        <input
          type="text"
          name="photoURL"
          value={formData.photoURL || ""}
          onChange={handleChange}
          placeholder="https://example.com/photo.jpg"
          className="w-full px-3 py-2 bg-input-background text-foreground border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
        />
        {errors.photoURL && (
          <p className="mt-1 text-xs text-red-500">{errors.photoURL}</p>
        )}
      </div> */}
       {/* Image */}
            <div className="space-y-4">
              <h2 className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Display Picture</h2>
              <div className="grid gap-4">
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-8 text-center">
                  <Upload className="mb-4 h-10 w-10 text-muted-foreground" />
                  <h3 className="mb-2 text-sm font-medium">Upload a picture of yourself</h3>
                  {/* <p className="mb-4 text-sm text-muted-foreground">
                    Drag and drop your image here or click to browse
                  </p> */}
                  <input
                    id="image"
                    type="file"
                    ref={imageInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={prepare_image_for_upload}
                  />
                    <button type='button' className="w-auto px-3 py-2 bg-primary text-primary-foreground font-semibold rounded-xl text-sm hover:opacity-90 transition-all disabled:opacity-50" onClick={()=>{handleButtonClick()}}>
                      Select picture
                    </button>
                {image.imageUrls && (
                  <div className="flex flex-col items-center justify-center  p-8 text-center">
                    
                      <div className="flex relative aspect-square bg-gray-200 rounded-md">
                        <img
                          src={image.imageUrls || "/placeholder.svg"}
                          alt={`display picture`}
                          className="h-full w-full rounded-md object-contain"
                        />
                        <button type='button' onClick={()=>{removeImage()}} className="absolute cursor-pointer justify-center items-center right-[-5] top-[-5] bg-red-600 h-6.25 w-6.25 rounded-full text-white">X</button>
                      </div>
                    
                  </div>
                )}
                </div>

              </div>
            </div>




            
      {/* Address */}
      <div>
        <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
          Post Code
        </label>
        <input
          type="text"
          name="postCode"
          value={formData.postCode || ""}
          onChange={handleChange}
          placeholder="123456"
          className="w-full px-3 py-2 bg-input-background text-foreground border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
        />
        {errors.postCode && (
          <p className="mt-1 text-xs text-red-500">{errors.postCode}</p>
        )}
      </div>

      {/* Address */}
      <div>
        <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
          Address
        </label>
        <input
          type="text"
          name="address"
          value={formData.address || ""}
          onChange={handleChange}
          placeholder="123 Main St, City, Country"
          className="w-full px-3 py-2 bg-input-background text-foreground border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
        />
        {errors.address && (
          <p className="mt-1 text-xs text-red-500">{errors.address}</p>
        )}
      </div>



      {/* Submit Button */}
      <div className="mt-15">
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-3 bg-primary text-primary-foreground font-semibold rounded-xl text-sm hover:opacity-90 transition-all disabled:opacity-50"
      >
        {isSubmitting ? "Saving..." : "Save Profile"}
      </button>
      </div>
    </form>
  );
};