// All hackathon system parameters.
export const CONFIG = {
  quotaBytes: 15 * 1024 * 1024, // 15 MB per tenant
  shareMinutes: 10,
  versionsKept: 3,
  types: {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  } as Record<string, string>,
  bucket: "vault",
  // Vercel limits request bodies, so bigger files upload straight to storage
  maxDirectPostBytes: 4 * 1024 * 1024,
};
