import { Schema, models, model, type Types } from "mongoose";

export type RoleName = "OWNER" | "EDITOR" | "VIEWER";

export type MemberLean = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  role: RoleName;
  createdAt?: Date;
};

export type DocumentLean = {
  _id: Types.ObjectId;
  title: string;
  content: string;
  revision: number;
  lamportClock: number;
  members: MemberLean[];
  createdAt: Date;
  updatedAt: Date;
};

const UserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

const MemberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: {
      type: String,
      enum: ["OWNER", "EDITOR", "VIEWER"],
      required: true,
      default: "VIEWER",
    },
  },
  { _id: true, timestamps: { createdAt: true, updatedAt: false } }
);

const DocumentSchema = new Schema(
  {
    title: { type: String, default: "Untitled document" },
    content: { type: String, default: "" },
    revision: { type: Number, default: 0 },
    lamportClock: { type: Number, default: 0 },
    members: { type: [MemberSchema], default: [] },
  },
  { timestamps: true }
);

DocumentSchema.index({ "members.userId": 1 });
DocumentSchema.index({ updatedAt: -1 });

const VersionSchema = new Schema(
  {
    documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true, index: true },
    label: { type: String },
    title: { type: String, required: true },
    content: { type: String, required: true },
    revision: { type: Number, required: true },
    createdById: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const SyncOpSchema = new Schema(
  {
    _id: { type: String, required: true },
    documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    clientId: { type: String, required: true },
    lamport: { type: Number, required: true },
    baseRevision: { type: Number, required: true },
    opType: { type: String, enum: ["SET_TITLE", "SET_CONTENT"], required: true },
    payload: {
      title: String,
      content: String,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

SyncOpSchema.index({ documentId: 1, lamport: 1 });

export const User = models.User || model("User", UserSchema);
export const Document =
  models.Document || model("Document", DocumentSchema);
export const DocumentVersion =
  models.DocumentVersion || model("DocumentVersion", VersionSchema);
export const SyncOperation =
  models.SyncOperation || model("SyncOperation", SyncOpSchema);

export type { Types };
