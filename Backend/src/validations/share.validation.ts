import { z } from "zod"
import { shareTypes } from "../config/shareTypes.config.js"
import mongoose from "mongoose"

const shareValidation = z.object({
  shareType: z.string().trim().toLowerCase().pipe(z.enum(shareTypes)),

  contentId: z
  .string()
  .trim()
  .refine(
    (id) => mongoose.Types.ObjectId.isValid(id),
    { message: "Invalid content ID" }
  )
  .optional()
})

/// .refine() lets us add a custom validation rule.
// The callback must return true (valid) or false (invalid).
// It can validate one field or relationships between multiple fields.
.refine((data) => {//data => entire obj being validated
    if(data.shareType === "content"){
        return !!data.contentId
    }else if(data.shareType === "brain") {
        return !data.contentId
    }
    return false
}, {
    message: "Invalid share configuration",
    path: ["contentId"]
})

export default shareValidation