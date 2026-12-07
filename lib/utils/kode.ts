export function generateKode(
    formSlug: string,
    areaKode: number,
    sectionKode: string,
    questionKode: string,
): string {
    return `${formSlug.toUpperCase()}.${areaKode}.${sectionKode}.${questionKode}`;
}

/**
 * Sanitises a folder name for Drive: drops illegal characters, collapses spaces to hyphens.
 */
export function sanitizeFolderName(name: string): string {
    return name
        .replace(/[\/\\:*?"<>|]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "")
        .trim();
}

/**
 * Builds the Drive folder path: `{Form}/{Year}/{areaKode. Area}/{sectionKode. Section}/{questionKode. Question}`
 */
export function generateFolderPath(
    formName: string,
    year: number,
    areaKode: number,
    areaName: string,
    sectionKode: string,
    sectionName: string,
    questionKode: string,
    questionText: string,
): string {
    const sanitizedForm = sanitizeFolderName(formName);
    const sanitizedArea = sanitizeFolderName(areaName);
    const sanitizedSection = sanitizeFolderName(sectionName);
    let sanitizedQuestion = sanitizeFolderName(questionText);
    if (sanitizedQuestion.length > 50) sanitizedQuestion = sanitizedQuestion.substring(0, 50);

    const formFolder = sanitizedForm;
    const yearFolder = year.toString();
    const areaFolder = `${areaKode}. ${sanitizedArea}`;
    const sectionFolder = `${areaKode}.${sectionKode}. ${sanitizedSection}`;
    const questionFolder = `${areaKode}.${sectionKode}.${questionKode}. ${sanitizedQuestion}`;

    return `${formFolder}/${yearFolder}/${areaFolder}/${sectionFolder}/${questionFolder}`;
}

export function removeKodeFromFilename(filename: string): string {
    const kodePattern = /^([A-Z0-9_-]+)\.\d+\.([a-z]+|i+)(\d+)?\.?[a-z]+\.?\s*/i;
    return (filename.replace(kodePattern, "").trim() || filename);
}

export function generateFilenameWithKode(
    cleanFilename: string,
    formSlug: string,
    areaKode: number,
    sectionKode: string,
    questionKode: string,
): string {
    const cleaned = removeKodeFromFilename(cleanFilename);
    const kode = generateKode(formSlug, areaKode, sectionKode, questionKode);
    return `${kode} ${cleaned}`;
}
