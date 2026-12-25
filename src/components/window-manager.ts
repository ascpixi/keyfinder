import { clamp } from "../util.ts";

const WINDOW = "[data-window]";
const HANDLE = "[data-window-handle]";
const CLOSE = "[data-window-close]";
const ACTIVE = "data-active";
const CENTERED = "data-window-centered";

const REACHABLE_EDGE = 48;

interface Point {
    x: number;
    y: number;
}

let topLayer = 0;

export function manageWindows(): void {
    stackInDocumentOrder();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("click", onCloseClick);
    window.addEventListener("resize", () => allWindows().forEach(arrange));

    const resizeObserver = new ResizeObserver(entries => {
        entries.forEach(entry => arrange(entry.target as HTMLElement));
    });
    allWindows().forEach(win => resizeObserver.observe(win));

    new MutationObserver(onVisibilityChange).observe(document.body, {
        subtree: true,
        attributeFilter: ["hidden"],
        attributeOldValue: true,
    });
}

export function bringToFront(win: HTMLElement): void {
    if (win.hidden)
        return;

    if (Number(win.style.zIndex) !== topLayer) {
        topLayer += 1;
        win.style.zIndex = String(topLayer);
    }

    for (const other of allWindows()) {
        other.toggleAttribute(ACTIVE, other === win);
    }
}

function allWindows(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>(WINDOW)];
}

function activateFrontmost(): void {
    const front = allWindows()
        .filter(win => !win.hidden)
        .sort((a, b) => Number(b.style.zIndex) - Number(a.style.zIndex))[0];

    if (front) {
        bringToFront(front);
    }
}

function stackInDocumentOrder(): void {
    for (const win of allWindows()) {
        topLayer += 1;
        win.style.zIndex = String(topLayer);
        arrange(win);
    }

    activateFrontmost();
}

function onVisibilityChange(records: MutationRecord[]): void {
    for (const record of records) {
        const win = record.target as HTMLElement;

        if (!win.matches(WINDOW))
            continue;

        if (win.hidden) {
            win.removeAttribute(ACTIVE);
            activateFrontmost();
        } else if (record.oldValue !== null) {
            arrange(win);
            bringToFront(win);
        }
    }
}

function onCloseClick(event: MouseEvent): void {
    const close = (event.target as Element).closest(CLOSE);
    const win = close?.closest<HTMLElement>(WINDOW);

    if (win) {
        win.hidden = true;
    }
}

function onPointerDown(event: PointerEvent): void {
    const target = event.target as Element;
    const win = target.closest<HTMLElement>(WINDOW);

    if (!win)
        return;

    bringToFront(win);

    const handle = target.closest<HTMLElement>(HANDLE);
    const draggable = handle && !target.closest(CLOSE) && event.button === 0 && isFloating(win);

    if (draggable) {
        drag(win, handle, event);
    }
}

function drag(win: HTMLElement, handle: HTMLElement, start: PointerEvent): void {
    start.preventDefault();
    handle.setPointerCapture(start.pointerId);
    win.removeAttribute(CENTERED);
    document.documentElement.toggleAttribute("data-dragging-window", true);

    const scale = pixelScale();
    const origin = position(win);

    function move(event: PointerEvent) {
        moveTo(win, {
            x: origin.x + (event.clientX - start.clientX) / scale,
            y: origin.y + (event.clientY - start.clientY) / scale,
        });
    }

    function stop() {
        document.documentElement.toggleAttribute("data-dragging-window", false);
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", stop);
        handle.removeEventListener("pointercancel", stop);
    }

    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
}

function arrange(win: HTMLElement): void {
    settle(win);
    keepInView(win);
}

// We keep a centered window centered as its content grows or the desktop resizes, until the
// user drags it somewhere else.
function settle(win: HTMLElement): void {
    if (win.hidden || !isFloating(win) || !win.hasAttribute(CENTERED))
        return;

    const desktop = win.offsetParent as HTMLElement;
    place(win, {
        x: (desktop.clientWidth - win.offsetWidth) / 2,
        y: Math.max(0, (desktop.clientHeight - win.offsetHeight) / 2),
    });
}

function keepInView(win: HTMLElement): void {
    if (win.hidden || !isFloating(win))
        return;

    const desktop = win.offsetParent as HTMLElement;
    const { x, y } = position(win);
    place(win, {
        x: clamp(x, 0, desktop.clientWidth - win.offsetWidth),
        y: clamp(y, 0, desktop.clientHeight - win.offsetHeight),
    });
}

function moveTo(win: HTMLElement, point: Point): void {
    const desktop = win.offsetParent as HTMLElement;

    place(win, {
        x: clamp(point.x, REACHABLE_EDGE - win.offsetWidth, desktop.clientWidth - REACHABLE_EDGE),
        y: clamp(point.y, 0, desktop.clientHeight - REACHABLE_EDGE),
    });
}

function place(win: HTMLElement, { x, y }: Point): void {
    win.style.setProperty("--x", `${Math.round(x)}px`);
    win.style.setProperty("--y", `${Math.round(y)}px`);
}

function position(win: HTMLElement): Point {
    return {
        x: parseFloat(win.style.getPropertyValue("--x")) || 0,
        y: parseFloat(win.style.getPropertyValue("--y")) || 0,
    };
}

function isFloating(win: HTMLElement): boolean {
    return getComputedStyle(win).position === "absolute";
}

// We scale the desktop to snap CSS pixels to device pixels, but pointer coordinates aren't
// affected by that.
function pixelScale(): number {
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--pixel-scale")) || 1;
}
