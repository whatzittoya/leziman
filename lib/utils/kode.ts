export function generateKode(
    type: "pemenuhan" | "reform",
    areaKode: number,
    sectionKode: string,
    questionKode: string
): string {
    const typePrefix = type === "pemenuhan" ? "I" : "II";
    return `${typePrefix}.${areaKode}.${sectionKode}.${questionKode}`;
}

export function getTypeFromKode(kode: string): "pemenuhan" | "reform" {
    return kode.startsWith("I") ? "pemenuhan" : "reform";
}

/**
 * Sanitizes a folder name by removing or replacing problematic characters
 * Removes: / \ : * ? " < > |
 * Replaces spaces with hyphens
 * Trims and collapses multiple spaces/hyphens
 */
export function sanitizeFolderName(name: string): string {
    return name
        .replace(/[\/\\:*?"<>|]/g, '') // Remove problematic characters
        .replace(/\s+/g, '-') // Replace spaces with hyphens
        .replace(/-+/g, '-') // Collapse multiple hyphens
        .replace(/^-+|-+$/g, '') // Remove leading/trailing hyphens
        .trim();
}

/**
 * Generates folder path following the hierarchy:
 * {year} / I. {type} / I.2. {Area} / I.2.ii. {section} / I.2.ii.a. {question}
 * 
 * @param year - Year number (e.g., 2025)
 * @param type - "pemenuhan" or "reform"
 * @param areaKode - Area code (e.g., 1, 2)
 * @param areaName - Area name
 * @param sectionKode - Section code (e.g., "i", "ii")
 * @param sectionName - Section name
 * @param questionKode - Question code (e.g., "a", "b")
 * @param questionText - Question text (will be truncated to 50 chars)
 */
export function generateFolderPath(
    year: number,
    type: "pemenuhan" | "reform",
    areaKode: number,
    areaName: string,
    sectionKode: string,
    sectionName: string,
    questionKode: string,
    questionText: string
): string {
    const typePrefix = type === "pemenuhan" ? "I" : "II";
    const typeName = type === "pemenuhan" ? "PEMENUHAN" : "REFORM";

    // Sanitize all names
    const sanitizedYear = year.toString();
    const sanitizedType = sanitizeFolderName(typeName);
    const sanitizedArea = sanitizeFolderName(areaName);
    const sanitizedSection = sanitizeFolderName(sectionName);

    // Question text limited to 50 characters and sanitized
    let sanitizedQuestion = sanitizeFolderName(questionText);
    if (sanitizedQuestion.length > 50) {
        sanitizedQuestion = sanitizedQuestion.substring(0, 50);
    }

    // Build hierarchy: {year} / I. {type} / I.2. {Area} / I.2.ii. {section} / I.2.ii.a. {question}
    const yearFolder = sanitizedYear;
    const typeFolder = `${typePrefix}. ${sanitizedType}`;
    const areaFolder = `${typePrefix}.${areaKode}. ${sanitizedArea}`;
    const sectionFolder = `${typePrefix}.${areaKode}.${sectionKode}. ${sanitizedSection}`;
    const questionFolder = `${typePrefix}.${areaKode}.${sectionKode}.${questionKode}. ${sanitizedQuestion}`;

    return `${yearFolder}/${typeFolder}/${areaFolder}/${sectionFolder}/${questionFolder}`;
}

/**
 * Removes kode patterns from the beginning of a filename
 * Handles patterns like "I.1.i.a ", "II.2.ii.b ", "I.1.i.a. ", etc.
 * 
 * @param filename - Filename that may contain kode prefix
 * @returns Filename with kode removed
 */
export function removeKodeFromFilename(filename: string): string {
    // Pattern matches: I. or II. followed by numbers, dots, letters/roman numerals, and optional spaces/dots
    // Examples: "I.1.i.a ", "II.2.ii.b ", "I.1.i.a. ", "II.2.ii.b. "
    const kodePattern = /^(I|II)\.\d+\.([a-z]+|i+)(\d+)?\.?[a-z]+\.?\s*/i;
    
    // Remove the kode pattern from the beginning
    let cleaned = filename.replace(kodePattern, '');
    
    // Also handle cases with spaces before the rest of filename
    cleaned = cleaned.trim();
    
    return cleaned || filename; // Return original if nothing left after cleaning
}

/**
 * Generates a filename with kode prefix
 * 
 * @param cleanFilename - Filename without kode (will be cleaned if it contains kode)
 * @param type - "pemenuhan" or "reform"
 * @param areaKode - Area code (e.g., 1, 2)
 * @param sectionKode - Section code (e.g., "i", "ii")
 * @param questionKode - Question code (e.g., "a", "b")
 * @returns Filename with kode prefix
 */
export function generateFilenameWithKode(
    cleanFilename: string,
    type: "pemenuhan" | "reform",
    areaKode: number,
    sectionKode: string,
    questionKode: string
): string {
    // First remove any existing kode
    const cleaned = removeKodeFromFilename(cleanFilename);
    
    // Generate new kode
    const kode = generateKode(type, areaKode, sectionKode, questionKode);
    
    // Combine kode with cleaned filename
    return `${kode} ${cleaned}`;
}

