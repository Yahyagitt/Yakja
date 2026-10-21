import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    // Stable identity managed by Clerk.
    clerkUserId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
    },

    // Profile snapshots from Clerk.
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    email: {//the reason why email is not unique is because people can have multiple accounts with same email address but with different usernames. When we use Clerk, a user can go directly to their user profile settings page (which Clerk provides out-of-the-box via components like <UserProfile/>) and manually add secondary email addresses, link an additional Google/GitHub account, or change their primary email.
      type: String,
      trim: true,
      lowercase: true,
    },

    firstName: {
      type: String,
      trim: true,
    },

    lastName: {
      type: String,
      trim: true,
    },

    imageUrl: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

// Keep the existing model and collection name.
// Content and sharing documents reference "users".
const userModel = mongoose.model("users", userSchema);

export default userModel;