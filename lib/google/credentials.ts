"use server"

export async function getCredential() {
  const googleSvc = process.env.GOOGLE_SVC;

  if (!googleSvc) {
    throw new Error("GOOGLE_SVC environment variable not found");
  }

  try {
    // Decode base64
    const decoded = Buffer.from(googleSvc, "base64").toString("utf-8");

    // Parse JSON
    const credentials = JSON.parse(decoded);

    return credentials;
  } catch (error) {
    throw new Error(`Failed to parse GOOGLE_SVC: ${error instanceof Error ? error.message : String(error)}`);
  }
}
