export interface SearchResult {
    type: "data" | "section" | "area" | "rootType";
    text: string;
    fieldType: "pertanyaan" | "jawaban" | "keterangan" | "file" | "area" | "type" | "penjelasan";
    hierarchy: {
        type: string;
        typeKode: string;
        area?: string;
        areaKode?: string;
        section?: string;
        sectionKode?: string;
    };
    rawText: string;
    elementId: string;
    areaId?: string;
    sectionId?: string;
    questionId?: string;
    fileId?: string;
}
