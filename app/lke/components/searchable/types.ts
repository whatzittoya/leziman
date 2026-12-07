export interface SearchResult {
    type: "data" | "section" | "area" | "rootType";
    text: string;
    fieldType: "pertanyaan" | "value" | "file" | "area" | "form" | "penjelasan";
    hierarchy: {
        form?: string;
        formSlug?: string;
        area?: string;
        areaKode?: string;
        section?: string;
        sectionKode?: string;
    };
    rawText: string;
    elementId: string;
    formId?: string | null;
    areaId?: string;
    sectionId?: string;
    questionId?: string;
    fileId?: string;
}
