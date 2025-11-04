import { NextResponse } from "next/server";

export async function GET() {
    const googleSvc = process.env.GOOGLE_SVC;

    if (!googleSvc) {
        return NextResponse.json({
            error: "GOOGLE_SVC not found in environment variables"
        });
    }

    try {
        // Decode base64
        const decoded = Buffer.from(googleSvc, "base64").toString("utf-8");

        // Parse JSON
        const parsed = JSON.parse(decoded);

        return NextResponse.json({
            success: true,
            raw: googleSvc.substring(0, 50) + "...", // Show first 50 chars for security
            parsed
        });
    } catch (error) {
        return NextResponse.json({
            error: "Failed to parse GOOGLE_SVC",
            details: error instanceof Error ? error.message : String(error)
        });
    }
}

