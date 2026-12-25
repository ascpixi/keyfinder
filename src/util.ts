export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(value, max));
}

export function sum(values: number[]): number {
    return values.reduce((total, value) => total + value, 0);
}
