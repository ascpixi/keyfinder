import type { Analysis, Passage, Section } from "./analysis.ts";
import { chordChanges, type Chord } from "./chords.ts";
import type { KeyFit } from "./keys.ts";
import { startOfBar, type Note } from "./notes.ts";
import { PianoRoll, type Highlight, type Marker } from "./piano-roll.ts";

interface Description {
    headline: string;
    summary?: string;
    groups: Group[];
}

interface Group {
    title?: string;
    rows: HTMLLIElement[];
}

const QUALITY_NAMES: Record<string, string> = {
    "": "major",
    m: "minor",
};

const highlights = new WeakMap<Element, Highlight>();
let pianoRoll: PianoRoll | undefined;

export function showAnalysis(analysis: Analysis, notes: Note[]): void {
    const results = document.querySelector<HTMLElement>("[data-results]")!;
    const { headline, summary, groups } = describe(analysis);

    results.querySelector("[data-headline]")!.textContent = headline;
    results.querySelector("[data-summary]")!.textContent = summary ?? "";
    results.querySelector("[data-groups]")!.replaceChildren(...groups.map(renderGroup));

    results.hidden = false;
    roll(results).show(notes, markersFor(analysis, notes));
}

export function hideAnalysis(): void {
    document.querySelector<HTMLElement>("[data-results]")!.hidden = true;
}

function roll(results: HTMLElement): PianoRoll {
    if (pianoRoll)
        return pianoRoll;

    const created = new PianoRoll(results.querySelector<HTMLElement>("[data-piano-roll]")!);
    const groups = results.querySelector<HTMLElement>("[data-groups]")!;

    groups.addEventListener("pointerover", event => {
        const row = (event.target as Element).closest(".rank-row");
        created.highlight(row ? highlights.get(row) : undefined);
    });
    groups.addEventListener("pointerleave", () => created.highlight(undefined));

    pianoRoll = created;

    return created;
}

function markersFor(analysis: Analysis, notes: Note[]): Marker[] {
    if (analysis.verdict === "key-change") {
        return analysis.sections.slice(1).map(section => ({
            start: startOfBar(section.firstBar),
            label: pretty(section.keys[0].name),
        }));
    }

    return chordChanges(notes).map(chord => ({
        start: chord.start,
        end: chord.end,
        label: pretty(chord.name),
        tones: chord.tones,
    }));
}

function describe(analysis: Analysis): Description {
    switch (analysis.verdict) {
        case "in-key":
            return {
                headline: pretty(analysis.keys[0].name),
                groups: [{ rows: analysis.keys.map((key, index) => keyRow(key, index)) }],
            };

        case "key-change": {
            const changes = analysis.sections.length - 1;
            const times = changes === 1 ? "once" : `${changes} times`;

            return {
                headline: "Key change",
                summary: `The key changes ${times} along the way, so each section gets its own list of keys.`,
                groups: analysis.sections.map(sectionGroup),
            };
        }

        case "borrowed": {
            const [key] = analysis.keys;
            const name = pretty(key.name);
            const outsiders = list(key.outsiders.map(note => `the ${pretty(note)}`));
            const bars = barList(analysis.passages);

            return {
                headline: name,
                summary: `Everything fits ${name} apart from ${outsiders} in ${bars}, borrowed from outside the key.`,
                groups: [{ rows: analysis.keys.map((fit, index) => keyRow(fit, index)) }],
            };
        }

        case "parallel": {
            const quality = QUALITY_NAMES[analysis.quality] ?? analysis.quality;

            return {
                headline: "Parallel harmony",
                summary: `The same ${quality} chord keeps moving to new roots without settling into one key, so each chord is listed with the scales that work over it.`,
                groups: [{ rows: analysis.chords.map(chordRow) }],
            };
        }

        case "chords":
            return {
                headline: "Chord by chord",
                summary: "These chords wander outside any single key, so each one is listed with the scales that work over it.",
                groups: [{ rows: analysis.chords.map(chordRow) }],
            };

        case "no-key":
            return {
                headline: "Not in key",
                summary: "These notes don't settle into a key, a key change or a chord pattern, but the keys below come closest.",
                groups: [{ rows: analysis.closest.map((key, index) => keyRow(key, index)) }],
            };
    }
}

function sectionGroup(section: Section): Group {
    const span = {
        start: startOfBar(section.firstBar),
        end: startOfBar(section.lastBar + 1),
    };

    return {
        title: `Bars ${section.firstBar}-${section.lastBar}`,
        rows: section.keys.map((key, index) => keyRow(key, index, span)),
    };
}

function renderGroup(group: Group): DocumentFragment {
    const fragment = cloneTemplate("result-group");
    fragment.querySelector("[data-group-title]")!.textContent = group.title ?? "";
    fragment.querySelector("ol")!.replaceChildren(...group.rows);

    return fragment;
}

function keyRow(
    key: KeyFit,
    index: number,
    span?: { start: number; end: number },
): HTMLLIElement {
    const name = pretty(key.name);
    const notes = key.outsiders.length > 0
        ? `outside: ${key.outsiders.map(pretty).join(" ")}`
        : key.scale.map(pretty).join(" ");

    const row = fillRow("key-row", index, name, `${key.camelot} · ${notes}`);
    const fit = Math.max(key.fit, 0);
    const meter = row.querySelector<HTMLElement>(".meter")!;

    meter.style.setProperty("--value", String(fit));
    meter.setAttribute("aria-valuenow", String(Math.round(fit * 100)));
    meter.setAttribute("aria-label", `${name} fit`);
    highlights.set(row, { pitchClasses: key.pitchClasses, ...span });

    return row;
}

function chordRow(chord: Chord, index: number): HTMLLIElement {
    const scaleNames = chord.scales.map(scale => pretty(scale.name)).join(" · ");
    const row = fillRow("chord-row", index, pretty(chord.name), scaleNames);

    row.querySelector(".rank-row__aside")!.textContent = `bar ${chord.bar}`;
    highlights.set(row, {
        pitchClasses: chord.scales[0].pitchClasses,
        start: chord.start,
        end: chord.end,
    });

    return row;
}

function fillRow(
    templateId: string,
    index: number,
    name: string,
    detail: string,
): HTMLLIElement {
    const row = cloneTemplate(templateId).querySelector("li")!;
    row.querySelector(".rank-row__rank")!.textContent = String(index + 1);
    row.querySelector(".rank-row__name")!.textContent = name;
    row.querySelector(".rank-row__detail")!.textContent = detail;

    return row;
}

function cloneTemplate(id: string): DocumentFragment {
    const template = document.getElementById(id) as HTMLTemplateElement;

    return template.content.cloneNode(true) as DocumentFragment;
}

function barList(passages: Passage[]): string {
    const ranges = passages.map(({ firstBar, lastBar }) =>
        firstBar === lastBar ? `${firstBar}` : `${firstBar}-${lastBar}`,
    );

    const isSingleBar = passages.length === 1 && passages[0].firstBar === passages[0].lastBar;

    return `${isSingleBar ? "bar" : "bars"} ${list(ranges)}`;
}

function list(items: string[]): string {
    if (items.length < 2)
        return items.join("");

    return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function pretty(name: string): string {
    return name.replace(/([A-G])(#+|b+)/g, (_, letter: string, accidentals: string) =>
        letter + accidentals.replaceAll("#", "♯").replaceAll("b", "♭"),
    );
}
