export const AUTHOR = {
  name: "Manish Chouhan",
  github: "https://github.com/manishdevtech96-lab",
  linkedin: "https://www.linkedin.com/in/manish-chouhan-5545933a9/",
  repo: "https://github.com/manishdevtech96-lab/CollabDocs-houseofedtech",
} as const;

export const LIMITS = {
  maxBodyBytes: 256 * 1024,
  maxOpsPerSync: 50,
  maxTitleLength: 500,
  maxContentLength: 200_000,
  maxLabelLength: 120,
  maxEmailLength: 254,
  maxNameLength: 100,
  maxPasswordLength: 128,
  minPasswordLength: 8,
} as const;

export const ROLES = ["OWNER", "EDITOR", "VIEWER"] as const;
export type RoleName = (typeof ROLES)[number];

export const CAN_PUSH_ROLES: RoleName[] = ["OWNER", "EDITOR"];
