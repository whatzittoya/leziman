import { mutation } from "./_generated/server";
import { v } from "convex/values";

// Parse multi-line CSV rows properly handling quoted fields with newlines
function parseCSVRows(data: string[]): string[][] {
    const rows: string[][] = [];

    // Join all lines first to handle multi-line fields properly
    const fullText = data.join("\n");
    const fields: string[] = [];
    let currentField = "";
    let insideQuotes = false;
    let i = 0;

    while (i < fullText.length) {
        const char = fullText[i];
        const nextChar = i + 1 < fullText.length ? fullText[i + 1] : null;

        if (char === '"') {
            if (insideQuotes) {
                // We're inside quotes - check if this is an escaped quote
                if (nextChar === '"') {
                    // Escaped quote (double quote) - add one quote to field
                    currentField += '"';
                    i += 2; // Skip both quotes
                    continue;
                } else {
                    // This is the closing quote
                    insideQuotes = false;
                    i++;
                    continue;
                }
            } else {
                // This is an opening quote
                insideQuotes = true;
                i++;
                continue;
            }
        }

        if (insideQuotes) {
            // Inside quotes - add character to field (including newlines)
            currentField += char;
            i++;
        } else {
            // Outside quotes
            if (char === ';') {
                // Field separator
                fields.push(currentField);
                currentField = "";
                i++;
            } else if (char === '\n' || char === '\r') {
                // Row separator (outside quotes)
                // Add the current field if we have one
                if (currentField !== "" || fields.length > 0) {
                    fields.push(currentField);
                    currentField = "";
                }

                // If we have enough fields, save the row
                if (fields.length >= 14) {
                    // Trim all fields
                    const trimmedFields = fields.slice(0, 14).map(f => f.trim());
                    rows.push(trimmedFields);
                } else if (fields.length > 0) {
                    // Row doesn't have enough columns, might be incomplete
                    // This could happen if we're mid-row, so we'll skip it
                }

                // Reset for next row
                fields.splice(0, fields.length);

                // Skip \r\n combination
                if (char === '\r' && nextChar === '\n') {
                    i += 2;
                } else {
                    i++;
                }
            } else {
                // Regular character
                currentField += char;
                i++;
            }
        }
    }

    // Handle last field and row
    if (currentField !== "" || fields.length > 0) {
        fields.push(currentField);
        if (fields.length >= 14) {
            const trimmedFields = fields.slice(0, 14).map(f => f.trim());
            rows.push(trimmedFields);
        }
    }

    return rows;
}

// Import jawaban and keterangan from CSV
export const importJawabanCSV = mutation({
    args: {
        data: v.array(v.string()),
        userId: v.id("users"),
    },
    handler: async (ctx, { data, userId }) => {
        // Parse CSV rows properly handling multi-line fields
        const parsedRows = parseCSVRows(data);

        // First row is headers, skip it
        const rows = parsedRows.slice(1);

        let updated = 0;
        let created = 0;
        let skipped = 0;
        const errors: string[] = [];

        for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
            const row = rows[rowIndex];

            // Skip empty rows
            if (!row || row.length === 0 || row.every(field => !field.trim())) {
                continue;
            }

            // Row is already parsed into parts
            const parts = row;
            if (parts.length < 14) {
                skipped++;
                errors.push(`Row ${rowIndex + 2}: Not enough columns (expected 14, got ${parts.length})`);
                continue;
            }

            const [
                tahun,
                kode_type,
                _type,
                kode_area,
                _area,
                kode_section,
                _section,
                _bobot,
                kode_pertanyaan,
                _pertanyaan,
                _keterangan_pertanyaan,
                _pilihan_pertanyaan,
                jawaban,
                keterangan,
            ] = parts;

            // Trim all values
            const tahunTrimmed = tahun?.trim() || "";
            const kode_typeTrimmed = kode_type?.trim() || "";
            const kode_areaTrimmed = kode_area?.trim() || "";
            const kode_sectionTrimmed = kode_section?.trim() || "";
            const kode_pertanyaanTrimmed = kode_pertanyaan?.trim() || "";

            if (!tahunTrimmed || !kode_typeTrimmed || !kode_areaTrimmed || !kode_sectionTrimmed || !kode_pertanyaanTrimmed) {
                skipped++;
                errors.push(`Row ${rowIndex + 2}: Missing required fields`);
                continue;
            }

            const year = parseInt(tahunTrimmed);
            if (isNaN(year)) {
                skipped++;
                errors.push(`Row ${rowIndex + 2}: Invalid year: ${tahunTrimmed}`);
                continue;
            }

            const typeMap: Record<string, "pemenuhan" | "reform"> = {
                "I": "pemenuhan",
                "II": "reform",
            };
            const questionType = typeMap[kode_typeTrimmed];

            if (!questionType) {
                errors.push(`Row ${rowIndex + 2}: Invalid type code: ${kode_typeTrimmed}`);
                skipped++;
                continue;
            }

            const areaKode = parseInt(kode_areaTrimmed);
            if (isNaN(areaKode)) {
                skipped++;
                errors.push(`Row ${rowIndex + 2}: Invalid area kode: ${kode_areaTrimmed}`);
                continue;
            }

            // Normalize kode values: trim and lowercase
            const sectionKode = kode_sectionTrimmed.toLowerCase().trim();
            const questionKode = kode_pertanyaanTrimmed.toLowerCase().trim();

            // Find area by type and kode
            const areas = await ctx.db
                .query("areas")
                .withIndex("by_type", (q) => q.eq("type", questionType))
                .collect();

            const areaRecord = areas.find(
                (a) => a.kode === areaKode && a.type === questionType
            );

            if (!areaRecord) {
                const availableAreas = areas.map(a => `kode=${a.kode}`).join(", ");
                errors.push(
                    `Row ${rowIndex + 2}: Area not found - type=${questionType}, kode=${areaKode}. Available: ${availableAreas}`
                );
                skipped++;
                continue;
            }

            // Find section by area and kode (normalize both for comparison)
            const sections = await ctx.db
                .query("sections")
                .withIndex("by_area", (q) => q.eq("areaId", areaRecord._id))
                .collect();

            let sectionRecord = sections.find(
                (s) => s.kode.trim().toLowerCase() === sectionKode
            );

            // Create section if it doesn't exist
            if (!sectionRecord) {
                const sectionName = _section?.trim() || "";
                const sectionBobot = parseFloat(_bobot?.trim() || "0") || 0;

                const sectionId = await ctx.db.insert("sections", {
                    areaId: areaRecord._id,
                    name: sectionName || `Section ${sectionKode}`,
                    score: sectionBobot,
                    kode: sectionKode,
                });

                const createdSection = await ctx.db.get(sectionId);

                if (!createdSection) {
                    errors.push(
                        `Row ${rowIndex + 2}: Failed to create section - area=${areaRecord.name}, kode="${sectionKode}"`
                    );
                    skipped++;
                    continue;
                }

                sectionRecord = createdSection;
            }

            // Find question by section and kode (normalize both for comparison)
            const questions = await ctx.db
                .query("questions")
                .withIndex("by_section", (q) => q.eq("sectionId", sectionRecord._id))
                .collect();

            let questionRecord = questions.find(
                (q) => q.kode.trim().toLowerCase() === questionKode
            );

            // Create question if it doesn't exist
            if (!questionRecord) {
                const pertanyaan = _pertanyaan?.trim() || "";
                const penjelasan = _keterangan_pertanyaan?.trim() || "";
                const pilihanJawaban = _pilihan_pertanyaan?.trim() || "";

                const questionId = await ctx.db.insert("questions", {
                    sectionId: sectionRecord._id,
                    pertanyaan: pertanyaan || `Question ${questionKode}`,
                    penjelasan: penjelasan,
                    kode: questionKode,
                    pilihan_jawaban: pilihanJawaban,
                });

                const createdQuestion = await ctx.db.get(questionId);

                if (!createdQuestion) {
                    errors.push(
                        `Row ${rowIndex + 2}: Failed to create question - section=${sectionRecord.name}, kode="${questionKode}"`
                    );
                    skipped++;
                    continue;
                }

                questionRecord = createdQuestion;
            }

            // Check if submission already exists
            const existing = await ctx.db
                .query("submissions")
                .withIndex("by_question_year", (q) =>
                    q.eq("questionId", questionRecord._id).eq("year", year)
                )
                .filter((q) => q.eq(q.field("userId"), userId))
                .first();

            const jawabanValue = jawaban?.trim() || "";
            const keteranganValue = keterangan?.trim() || "";

            if (existing) {
                await ctx.db.patch(existing._id, {
                    jawaban: jawabanValue,
                    keterangan: keteranganValue,
                    updatedAt: Date.now(),
                });
                updated++;
            } else {
                await ctx.db.insert("submissions", {
                    userId,
                    questionId: questionRecord._id,
                    year,
                    jawaban: jawabanValue,
                    keterangan: keteranganValue,
                    updatedAt: Date.now(),
                });
                created++;
            }
        }

        return {
            updated,
            created,
            skipped,
            totalRows: rows.length,
            errors: errors.slice(0, 50), // Limit errors to first 50 for better debugging
        };
    },
});

