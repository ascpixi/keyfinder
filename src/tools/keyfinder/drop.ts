import { analyze } from "./analysis.ts";
import { UnreadableFileError } from "./notes.ts";
import { readNotes } from "./read-notes.ts";
import { hideAnalysis, showAnalysis } from "./results.ts";

export function listenForScores(): void {
    const target = document.querySelector<HTMLElement>("[data-drop-target]")!;
    const input = document.querySelector<HTMLInputElement>("[data-file-input]")!;
    let depth = 0;

    document.addEventListener("dragenter", event => {
        event.preventDefault();
        depth++;
        target.toggleAttribute("data-dragover", true);
    });

    document.addEventListener("dragleave", () => {
        depth--;

        if (depth === 0) {
            target.removeAttribute("data-dragover");
        }
    });

    document.addEventListener("dragover", event => event.preventDefault());

    document.addEventListener("drop", event => {
        event.preventDefault();
        depth = 0;
        target.removeAttribute("data-dragover");

        const file = event.dataTransfer?.files[0];

        if (file) {
            void openScore(file);
        }
    });

    input.addEventListener("change", () => {
        const file = input.files?.[0];

        if (file) {
            void openScore(file);
        }

        input.value = "";
    });
}

async function openScore(file: File): Promise<void> {
    const status = document.querySelector<HTMLElement>("[data-status]")!;

    try {
        const notes = readNotes(new Uint8Array(await file.arrayBuffer()));
        const unit = notes.length === 1 ? "note" : "notes";

        status.textContent = `${file.name} · ${notes.length} ${unit}`;
        showAnalysis(analyze(notes), notes);
    } catch (error) {
        status.textContent = `${file.name}: ${failureMessage(error)}`;
        hideAnalysis();
    }
}

// If the file is truncated, the readers run past the end of their DataView, which throws a
// RangeError.
function failureMessage(error: unknown): string {
    if (error instanceof UnreadableFileError)
        return error.message;

    if (error instanceof RangeError)
        return "This file looks damaged.";

    throw error;
}
